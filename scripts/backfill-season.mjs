#!/usr/bin/env node
// Load a season's finished games and DraftKings closing lines from ESPN's public scoreboard
// for weeks the app wasn't running yet, so team records, ATS form and trends are complete
// from week 1. Weeks that already have games are skipped, so it is safe to re-run.
//
// ESPN refuses requests from Supabase's servers, so this runs from a computer instead and
// writes through the Supabase Management API (needs a personal access token).
//
//   SUPABASE_ACCESS_TOKEN=sbp_... node scripts/backfill-season.mjs <project-ref> [season]
//   add --dry-run to print the SQL instead of running it
import { lineLockTime } from '../packages/engine/src/week.ts';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard';
const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/nfl/events';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const dryRun = process.argv.includes('--dry-run');
const [ref, seasonArg] = args;
if (!ref) {
  console.error('Usage: node scripts/backfill-season.mjs <project-ref> [season] [--dry-run]');
  process.exit(1);
}
const season = Number(seasonArg ?? new Date().getFullYear() - (new Date().getMonth() < 2 ? 1 : 0));

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.json();
}

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.SUPABASE_ACCESS_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${await res.text()}`);
  return res.json();
}

const lit = (v) => (v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);

/** DraftKings' line for one game (ESPN's default provider), else whichever book ESPN has. */
async function closingLine(id) {
  const { items = [] } = await getJson(`${CORE}/${id}/competitions/${id}/odds`);
  const o = items.find((i) => i.provider?.name === 'DraftKings') ?? items[0];
  if (!o || typeof o.spread !== 'number') return null;
  const home = o.homeTeamOdds?.moneyLine ?? null;
  const away = o.awayTeamOdds?.moneyLine ?? null;
  const favorite =
    home != null && away != null ? (home < away ? 'home' : 'away') : o.homeTeamOdds?.favorite ? 'home' : o.awayTeamOdds?.favorite ? 'away' : null;
  return {
    home_spread: o.spread,
    total: o.overUnder ?? null,
    home_moneyline: home,
    away_moneyline: away,
    moneyline_favorite: favorite,
    source: (o.provider?.name ?? 'draftkings').toLowerCase().replace(/[^a-z]/g, ''),
  };
}

const existing = dryRun ? [] : await sql(`select distinct week from games where season = ${season}`);
const have = new Set(existing.map((r) => r.week));
const statements = [];
const loaded = [];

for (let week = 1; week <= 18; week++) {
  if (have.has(week)) {
    console.log(`week ${week}: already has games, skipped`);
    continue;
  }
  const { events = [] } = await getJson(`${SITE}?dates=${season}&seasontype=2&week=${week}`);
  if (!events.length) continue;
  if (events.some((e) => e.competitions[0]?.status.type.name !== 'STATUS_FINAL')) {
    console.log(`week ${week}: not finished, stopping`);
    break;
  }
  const games = events.map((e) => {
    const c = e.competitions[0];
    const side = (s) => c.competitors.find((t) => t.homeAway === s);
    return {
      id: `espn-${e.id}`,
      home_team: side('home').team.displayName,
      away_team: side('away').team.displayName,
      kickoff: new Date(e.date).toISOString(),
      home_score: Number(side('home').score),
      away_score: Number(side('away').score),
      espnId: e.id,
    };
  });
  const lines = await Promise.all(games.map((g) => closingLine(g.espnId)));
  const first = new Date(Math.min(...games.map((g) => Date.parse(g.kickoff))));
  const lockAt = lineLockTime(first).toISOString();

  statements.push(
    `insert into weeks (season, week, first_kickoff, lines_lock_at, lines_locked_at) values (${season}, ${week}, ${lit(first.toISOString())}, ${lit(lockAt)}, ${lit(lockAt)}) on conflict (season, week) do nothing;`,
    `insert into games (id, season, week, home_team, away_team, kickoff, status, home_score, away_score) values ${games
      .map((g) => `(${lit(g.id)}, ${season}, ${week}, ${lit(g.home_team)}, ${lit(g.away_team)}, ${lit(g.kickoff)}, 'final', ${g.home_score}, ${g.away_score})`)
      .join(', ')} on conflict (id) do nothing;`,
  );
  const withLines = games.flatMap((g, i) => (lines[i] ? [[g, lines[i]]] : []));
  if (withLines.length)
    statements.push(
      `insert into locked_lines (game_id, home_spread, moneyline_favorite, source, captured_at, total, home_moneyline, away_moneyline) values ${withLines
        .map(([g, l]) => `(${lit(g.id)}, ${l.home_spread}, ${lit(l.moneyline_favorite)}, ${lit(l.source)}, ${lit(lockAt)}, ${lit(l.total)}, ${lit(l.home_moneyline)}, ${lit(l.away_moneyline)})`)
        .join(', ')} on conflict (game_id) do nothing;`,
    );
  loaded.push(week);
  console.log(`week ${week}: ${games.length} games, ${withLines.length} lines`);
}

if (!statements.length) {
  console.log('Nothing to load.');
} else if (dryRun) {
  console.log(statements.join('\n'));
} else {
  await sql(`begin; ${statements.join('\n')} commit;`);
  console.log(`Loaded weeks ${loaded.join(', ')} of ${season}.`);
}
