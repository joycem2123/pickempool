import type { LeagueRules, LockedLine, Side } from './types.ts';

const isWhole = (n: number) => Number.isInteger(n);

/** The favorite according to the spread, falling back to the moneyline (then home) for a pick'em. */
export function favoriteSide(line: LockedLine): Side {
  if (line.homeSpread < 0) return 'home';
  if (line.homeSpread > 0) return 'away';
  return line.moneylineFavorite ?? 'home';
}

/**
 * The home spread a league actually plays, from the locked line.
 *
 * In a no-push league a whole-number spread moves half a point toward the side that
 * receives it, so a game can never land exactly on the number:
 *   - half point to the underdog (default): +3 → +3.5, -3 → -3.5
 *   - half point to the favorite:            +3 → +2.5, -3 → -2.5
 * A pick'em (0) becomes ±0.5, with the moneyline favorite as the favorite.
 * Half-point lines are returned unchanged.
 */
export function leagueSpread(line: LockedLine, rules: Pick<LeagueRules, 'noPush' | 'halfPointTo'>): number {
  const s = line.homeSpread;
  if (!rules.noPush || !isWhole(s)) return s;
  const fav = favoriteSide(line);
  const receiver: Side = rules.halfPointTo === 'underdog' ? (fav === 'home' ? 'away' : 'home') : fav;
  // Giving the home side half a point raises the home spread; giving it to away lowers it.
  return receiver === 'home' ? s + 0.5 : s - 0.5;
}

/** "+3.5", "-7", "PK" */
export function formatSpread(n: number): string {
  if (n === 0) return 'PK';
  return n > 0 ? `+${n}` : `${n}`;
}

/** The spread from one side's point of view. */
export function spreadFor(side: Side, homeSpread: number): number {
  return side === 'home' ? homeSpread : -homeSpread || 0;
}
