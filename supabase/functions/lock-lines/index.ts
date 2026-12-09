// Hourly: once a week's Tuesday 12:00 PM ET lock time has passed, capture the DraftKings line
// (or the backup book's) for every game in it. A locked line is never changed afterwards.
// Calls The Odds API only when some game still needs a line, so most runs cost nothing.
import { selectLockedLine } from '../_shared/engine/index.ts';
import { fetchOdds } from '../_shared/oddsApi.ts';
import { admin, json, requireCronSecret } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  const denied = requireCronSecret(req);
  if (denied) return denied;

  const db = admin();
  const now = new Date();
  const { data: weeks, error } = await db
    .from('weeks')
    .select('season, week, lines_locked_at')
    .lte('lines_lock_at', now.toISOString())
    .gt('first_kickoff', new Date(now.getTime() - 8 * 86400000).toISOString());
  if (error) return json({ error: error.message }, 500);
  if (!weeks?.length) return json({ locked: 0, reason: 'no week is due' });

  // Games in those weeks that haven't kicked off and have no locked line yet.
  const needing: { id: string }[] = [];
  for (const w of weeks) {
    const { data } = await db
      .from('games')
      .select('id, locked_lines(game_id)')
      .eq('season', w.season)
      .eq('week', w.week)
      .gt('kickoff', now.toISOString());
    for (const g of data ?? []) if (!g.locked_lines) needing.push({ id: g.id });
  }
  if (!needing.length) return json({ locked: 0, reason: 'all lines already locked' });

  const { data: events, remaining } = await fetchOdds();
  const byId = new Map(events.map((e) => [e.id, e]));
  const rows = [];
  const missing: string[] = [];
  for (const g of needing) {
    const event = byId.get(g.id);
    const line = event && selectLockedLine(event, now);
    if (!line) {
      missing.push(g.id);
      continue;
    }
    rows.push({
      game_id: line.gameId,
      home_spread: line.homeSpread,
      moneyline_favorite: line.moneylineFavorite ?? null,
      source: line.source,
      captured_at: line.capturedAt,
      total: line.total ?? null,
      home_moneyline: line.homeMoneyline ?? null,
      away_moneyline: line.awayMoneyline ?? null,
    });
  }
  if (rows.length) {
    const ins = await db.from('locked_lines').upsert(rows, { onConflict: 'game_id', ignoreDuplicates: true });
    if (ins.error) return json({ error: ins.error.message }, 500);
  }
  for (const w of weeks.filter((w) => !w.lines_locked_at)) {
    await db.from('weeks').update({ lines_locked_at: now.toISOString() }).eq('season', w.season).eq('week', w.week);
  }
  // Games with no line from any book are retried next hour (and stay unpickable ATS until then).
  return json({ locked: rows.length, missing, creditsRemaining: remaining });
});
