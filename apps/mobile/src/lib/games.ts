import { leagueSpread, spreadFor, type Game, type LeagueRules, type LockedLine, type Side } from '@pickpool/engine';

/** For a game in progress: is your side covering (ATS) or winning (straight-up), and by how much. */
export function liveStatus(
  game: Game,
  side: Side,
  line: LockedLine | undefined,
  rules: LeagueRules,
): { state: 'ahead' | 'behind' | 'even'; by: number } | null {
  if (game.homeScore == null || game.awayScore == null) return null;
  const mine = side === 'home' ? game.homeScore : game.awayScore;
  const theirs = side === 'home' ? game.awayScore : game.homeScore;
  const spread = rules.mode === 'ats' && line ? spreadFor(side, leagueSpread(line, rules)) : 0;
  const m = mine - theirs + spread;
  return { state: m > 0 ? 'ahead' : m < 0 ? 'behind' : 'even', by: Math.abs(m) };
}

export const BOOKS: Record<string, string> = { williamhill_us: 'Caesars', draftkings: 'DraftKings', fanduel: 'FanDuel' };
