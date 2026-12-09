// Database rows (snake_case, as Supabase returns them) to engine types.
// Shared by the app and the Edge Functions so both read the data the same way.
import { DEFAULT_RULES, type Game, type LeagueRules, type LockedLine } from './types.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export const rulesFromRow = (r: Row): LeagueRules => ({
  mode: r.mode,
  noPush: r.no_push,
  halfPointTo: r.half_point_to,
  pointsPerWin: Number(r.points_per_win),
  pushPoints: Number(r.push_points),
  tiePoints: Number(r.tie_points),
  pickLock: r.pick_lock,
  missedPick: r.missed_pick,
  tiebreaker: r.tiebreaker,
  showSpreads: r.show_spreads ?? true,
  weeklyTiebreakers: r.weekly_tiebreakers ?? DEFAULT_RULES.weeklyTiebreakers,
  seasonTiebreakers: r.season_tiebreakers ?? DEFAULT_RULES.seasonTiebreakers,
  weekWeights: r.week_weights ?? {},
  dropWorst: r.drop_worst ?? 0,
});

export const gameFromRow = (g: Row): Game => ({
  id: g.id,
  homeTeam: g.home_team,
  awayTeam: g.away_team,
  kickoff: g.kickoff,
  status: g.status,
  homeScore: g.home_score ?? undefined,
  awayScore: g.away_score ?? undefined,
});

export const lineFromRow = (l: Row): LockedLine => ({
  gameId: l.game_id,
  homeSpread: Number(l.home_spread),
  moneylineFavorite: l.moneyline_favorite ?? undefined,
  source: l.source,
  capturedAt: l.captured_at,
  total: l.total == null ? undefined : Number(l.total),
  homeMoneyline: l.home_moneyline ?? undefined,
  awayMoneyline: l.away_moneyline ?? undefined,
});
