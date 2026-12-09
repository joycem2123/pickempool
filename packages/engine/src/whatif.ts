import type { Cover, Side } from './types.ts';
import { weeklyStandings, type StandingRow, type WeekInput } from './standings.ts';

/** Games still to be decided: not final and with no assumed result. */
export function openGameIds(input: WeekInput): string[] {
  const assume = input.assume ?? {};
  return input.games.filter((g) => g.status !== 'final' && !(g.id in assume)).map((g) => g.id);
}

export interface WhatIfSummary {
  /** Standings with the chosen results applied (other open games stay pending). */
  standings: StandingRow[];
  /** Number of ways the remaining open games can go (2^n). */
  outcomes: number;
  /** For each member, in how many of those outcomes they finish ranked 1 on points (alone or tied). */
  firstPlaceOutcomes: Record<string, number>;
}

const MAX_OPEN_GAMES = 16;

/**
 * Apply a what-if scenario and count, across every way the remaining games could go,
 * how often each member ends up in first. Ties for first count for everyone tied, since the
 * tiebreaker game may itself be undecided. Pushes are not enumerated (no-push leagues can't
 * have them; elsewhere they are rare enough to leave out of the count).
 */
export function whatIf(input: WeekInput, scenario: Record<string, Side>): WhatIfSummary {
  const assume: Record<string, Cover> = { ...(input.assume ?? {}), ...scenario };
  const base = { ...input, assume };
  const open = openGameIds(base);
  if (open.length > MAX_OPEN_GAMES) throw new Error(`Too many open games to enumerate (${open.length})`);

  const firstPlaceOutcomes: Record<string, number> = Object.fromEntries(input.memberIds.map((id) => [id, 0]));
  const total = 2 ** open.length;
  for (let mask = 0; mask < total; mask++) {
    const extra: Record<string, Cover> = {};
    open.forEach((id, bit) => {
      extra[id] = mask & (1 << bit) ? 'home' : 'away';
    });
    const rows = weeklyStandings({ ...base, assume: { ...assume, ...extra }, tiebreak: undefined });
    const best = Math.max(...rows.map((r) => r.points));
    for (const r of rows) if (r.points === best) firstPlaceOutcomes[r.userId]! += 1;
  }
  return { standings: weeklyStandings(base), outcomes: total, firstPlaceOutcomes };
}
