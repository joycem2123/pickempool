// Daily: pull upcoming NFL games from The Odds API (free, no quota) and file them into weeks.
import { lineLockTime, nflWeekFor } from '../_shared/engine/index.ts';
import { fetchEvents } from '../_shared/oddsApi.ts';
import { admin, json, requireCronSecret } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  const denied = requireCronSecret(req);
  if (denied) return denied;

  const season = Number(Deno.env.get('SEASON'));
  const week1Tuesday = Deno.env.get('SEASON_WEEK1_TUESDAY')!; // e.g. 2026-09-08
  const db = admin();
  const { data: events } = await fetchEvents();

  const games = events.map((e) => ({
    id: e.id,
    season,
    week: nflWeekFor(new Date(e.commence_time), week1Tuesday),
    home_team: e.home_team,
    away_team: e.away_team,
    kickoff: e.commence_time,
  }));

  // A week's first kickoff only ever moves earlier: games already played aren't in the feed.
  const { data: existing } = await db.from('weeks').select('week, first_kickoff').eq('season', season);
  const first = new Map<number, number>((existing ?? []).map((w) => [w.week, Date.parse(w.first_kickoff)]));
  for (const g of games) {
    const t = Date.parse(g.kickoff);
    if (!first.has(g.week) || t < first.get(g.week)!) first.set(g.week, t);
  }
  const weeks = [...first].map(([week, t]) => ({
    season,
    week,
    first_kickoff: new Date(t).toISOString(),
    lines_lock_at: lineLockTime(new Date(t)).toISOString(),
  }));

  const w = await db.from('weeks').upsert(weeks, { onConflict: 'season,week', ignoreDuplicates: false });
  if (w.error) return json({ error: w.error.message }, 500);
  // Kickoff times can move (flexed games); status and scores are left to sync-scores.
  const g = await db.from('games').upsert(games, { onConflict: 'id' });
  if (g.error) return json({ error: g.error.message }, 500);

  return json({ games: games.length, weeks: weeks.length });
});
