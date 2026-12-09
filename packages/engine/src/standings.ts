import { coverFor, gradePick } from './grade.ts';
import type { Cover, Game, GradedPick, LeagueRules, LockedLine, Pick } from './types.ts';

export interface WeekInput {
  memberIds: string[];
  games: Game[];
  lines: LockedLine[];
  picks: Pick[];
  rules: LeagueRules;
  /** The game whose total points decide weekly ties, and each member's guess. */
  tiebreak?: { gameId: string; guesses: Record<string, number> };
  /** What-if: results to assume for games that aren't final yet. */
  assume?: Record<string, Cover>;
}

export interface StandingRow {
  userId: string;
  rank: number;
  /** "1", "T4" */
  rankLabel: string;
  wins: number;
  losses: number;
  pushes: number;
  pending: number;
  points: number;
  /** Distance from the tiebreak total (null until that game is final or the member gave no guess). */
  tiebreakDistance: number | null;
  picks: GradedPick[];
}

function tiebreakDistance(
  guess: number | undefined,
  actual: number | null,
  rule: LeagueRules['tiebreaker'],
): number | null {
  if (guess == null || actual == null) return null;
  if (rule === 'closest-without-going-over' && guess > actual) return null;
  return Math.abs(actual - guess);
}

/** Sort by points, then tiebreak distance (smaller wins, none = last), and assign ranks with ties. */
export function rankRows<T extends { points: number; tiebreakDistance: number | null }>(
  rows: T[],
  useTiebreak: boolean,
): (T & { rank: number; rankLabel: string })[] {
  const key = (r: T) => [r.points, useTiebreak ? (r.tiebreakDistance ?? Infinity) : 0] as const;
  const sorted = [...rows].sort((a, b) => {
    const [pa, ta] = key(a);
    const [pb, tb] = key(b);
    return pb - pa || ta - tb;
  });
  const same = (a: T, b: T) => {
    const [pa, ta] = key(a);
    const [pb, tb] = key(b);
    return pa === pb && ta === tb;
  };
  return sorted.map((r) => {
    const first = sorted.findIndex((x) => same(x, r));
    const tied = sorted.filter((x) => same(x, r)).length > 1;
    return { ...r, rank: first + 1, rankLabel: `${tied ? 'T' : ''}${first + 1}` };
  });
}

/** Weekly standings for one league and week. Pass `assume` for what-if scenarios. */
export function weeklyStandings(input: WeekInput): StandingRow[] {
  const { memberIds, games, lines, picks, rules, tiebreak, assume = {} } = input;
  const lineById = new Map(lines.map((l) => [l.gameId, l]));
  const covers = new Map(
    games.map((g) => [g.id, assume[g.id] ?? coverFor(g, lineById.get(g.id), rules)] as const),
  );
  const tbGame = tiebreak && games.find((g) => g.id === tiebreak.gameId);
  const actualTotal =
    tbGame && tbGame.status === 'final' && tbGame.homeScore != null && tbGame.awayScore != null
      ? tbGame.homeScore + tbGame.awayScore
      : null;

  const rows = memberIds.map((userId) => {
    const graded = games.map((g) =>
      gradePick(
        g,
        lineById.get(g.id),
        picks.find((p) => p.userId === userId && p.gameId === g.id),
        rules,
        covers.get(g.id) ?? null,
      ),
    );
    const count = (r: GradedPick['result']) => graded.filter((p) => p.result === r).length;
    return {
      userId,
      wins: count('win'),
      losses: count('loss'),
      pushes: count('push'),
      pending: count('pending'),
      points: graded.reduce((t, p) => t + p.points, 0),
      tiebreakDistance: tiebreakDistance(tiebreak?.guesses[userId], actualTotal, rules.tiebreaker),
      picks: graded,
    };
  });
  return rankRows(rows, actualTotal !== null);
}

export interface SeasonRow {
  userId: string;
  rank: number;
  rankLabel: string;
  wins: number;
  losses: number;
  pushes: number;
  points: number;
  weeksWon: number;
  /** Points behind the leader. */
  back: number;
}

/**
 * Season standings from each completed week's standings. A week's winner is every member
 * ranked 1 (ties after the tiebreaker share the week). Season ties break on weeks won.
 */
export function seasonStandings(weeks: StandingRow[][]): SeasonRow[] {
  const totals = new Map<string, Omit<SeasonRow, 'rank' | 'rankLabel' | 'back'>>();
  for (const week of weeks) {
    for (const r of week) {
      const t = totals.get(r.userId) ?? { userId: r.userId, wins: 0, losses: 0, pushes: 0, points: 0, weeksWon: 0 };
      t.wins += r.wins;
      t.losses += r.losses;
      t.pushes += r.pushes;
      t.points += r.points;
      if (r.rank === 1 && r.pending === 0) t.weeksWon += 1;
      totals.set(r.userId, t);
    }
  }
  const rows = [...totals.values()].map((t) => ({ ...t, tiebreakDistance: -t.weeksWon }));
  const ranked = rankRows(rows, true);
  const leader = ranked[0]?.points ?? 0;
  return ranked.map(({ tiebreakDistance: _t, ...r }) => ({ ...r, back: leader - r.points }));
}
