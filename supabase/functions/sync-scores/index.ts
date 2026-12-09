// Every minute: if any game is in progress (or just finished), pull scores and save them.
// Outside game windows it returns without calling The Odds API, so it costs nothing.
// Saved changes reach every phone through Supabase Realtime.
import { gameUpdateFromScore } from '../_shared/engine/index.ts';
import { fetchScores } from '../_shared/oddsApi.ts';
import { admin, json, requireCronSecret } from '../_shared/supabase.ts';

Deno.serve(async (req) => {
  const denied = requireCronSecret(req);
  if (denied) return denied;

  const db = admin();
  const now = new Date();
  const { data: active, error } = await db
    .from('games')
    .select('id')
    .neq('status', 'final')
    .lte('kickoff', now.toISOString())
    .gt('kickoff', new Date(now.getTime() - 8 * 3600000).toISOString());
  if (error) return json({ error: error.message }, 500);
  if (!active?.length) return json({ updated: 0, reason: 'no games in progress' });

  const { data: events, remaining } = await fetchScores();
  const wanted = new Set(active.map((g) => g.id));
  let updated = 0;
  for (const e of events) {
    if (!wanted.has(e.id)) continue;
    const u = gameUpdateFromScore(e, now);
    const { error: upErr } = await db
      .from('games')
      .update({ status: u.status, home_score: u.homeScore ?? null, away_score: u.awayScore ?? null, updated_at: now.toISOString() })
      .eq('id', u.id);
    if (!upErr) updated++;
  }
  return json({ updated, creditsRemaining: remaining });
});
