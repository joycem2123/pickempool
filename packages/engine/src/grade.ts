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

/** The side a member is given when they miss a pick, or null if a miss counts as a loss. */
export function autoPickSide(line: LockedLine | undefined, rules: LeagueRules): Side | null {
  if (rules.missedPick === 'home') return 'home';
  if (rules.missedPick === 'away') return 'away';
  if (rules.missedPick === 'favorite') return line ? favoriteSide(line) : 'home';
  if (rules.missedPick === 'underdog') return line ? (favoriteSide(line) === 'home' ? 'away' : 'home') : 'away';
  return null;
}

/**
 * Grade one member's pick on one game. `cover` lets callers (what-if) supply a result
 * for a game that isn't final; otherwise it is computed from the score. `canAutoPick` is
 * false for early (Thursday/Saturday) games, which are never auto-picked.
 */
export function gradePick(
  game: Game,
  line: LockedLine | undefined,
  pick: Pick | undefined,
  rules: LeagueRules,
  cover: Cover | null = coverFor(game, line, rules),
  canAutoPick = true,
): GradedPick {
  const auto = pick || !canAutoPick ? null : autoPickSide(line, rules);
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
