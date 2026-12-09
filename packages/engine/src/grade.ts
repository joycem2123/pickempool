import { favoriteSide, leagueSpread } from './lines.ts';
import type { Cover, Game, GradedPick, LeagueRules, LockedLine, Pick, Side } from './types.ts';

/**
 * Who covered (ATS) or won (straight-up) a final game, or 'push'. Null while not final,
 * or when an ATS league has no locked line for the game.
 */
export function coverFor(game: Game, line: LockedLine | undefined, rules: LeagueRules): Cover | null {
  if (game.status !== 'final' || game.homeScore == null || game.awayScore == null) return null;
  const margin = game.homeScore - game.awayScore;
  if (rules.mode === 'su') return margin > 0 ? 'home' : margin < 0 ? 'away' : 'push';
  if (!line) return null;
  const adjusted = margin + leagueSpread(line, rules);
  return adjusted > 0 ? 'home' : adjusted < 0 ? 'away' : 'push';
}

/**
 * A fixed coin flip for one member on one game: the same answer on every device and every
 * time, so the whole league sees the same random autopick.
 */
export function coinFlip(seed: string, gameId: string): Side {
  let h = 2166136261;
  for (const ch of `${seed}|${gameId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0) % 2 ? 'home' : 'away';
}

/** The side a member is given when they miss a pick, or null if a miss counts as a loss. */
export function autoPickSide(line: LockedLine | undefined, rules: LeagueRules, seed = '', gameId = ''): Side | null {
  if (rules.missedPick === 'random') return coinFlip(seed, gameId || line?.gameId || '');
  if (rules.missedPick === 'home') return 'home';
  if (rules.missedPick === 'away') return 'away';
  if (rules.missedPick === 'favorite') return line ? favoriteSide(line) : 'home';
  if (rules.missedPick === 'underdog') return line ? (favoriteSide(line) === 'home' ? 'away' : 'home') : 'away';
  return null;
}

/**
 * Grade one member's pick on one game. `cover` lets callers (what-if) supply a result
 * for a game that isn't final; otherwise it is computed from the score. Any missed game,
 * Thursday included, follows the member's autopick (`canAutoPick` false turns that off).
 * `seed` (the member's id) makes a random autopick the same for everyone.
 */
export function gradePick(
  game: Game,
  line: LockedLine | undefined,
  pick: Pick | undefined,
  rules: LeagueRules,
  cover: Cover | null = coverFor(game, line, rules),
  canAutoPick = true,
  seed = '',
): GradedPick {
  const auto = pick || !canAutoPick ? null : autoPickSide(line, rules, seed, game.id);
  const side = pick?.side ?? auto;
  const base = { gameId: game.id, side, autoPicked: !pick && side !== null };
  if (cover === null) return { ...base, result: 'pending', points: 0 };
  if (side === null) return { ...base, result: 'loss', points: 0 };
  if (cover === 'push') {
    return { ...base, result: 'push', points: rules.mode === 'su' ? rules.tiePoints : rules.pushPoints };
  }
  return side === cover
    ? { ...base, result: 'win', points: rules.pointsPerWin }
    : { ...base, result: 'loss', points: 0 };
}
