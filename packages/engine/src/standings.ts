import { coverFor, gradePick } from './grade.ts';
import { isEarlyGame } from './week.ts';
import type { AutoPick, Cover, Game, GradedPick, LeagueRules, LockedLine, Pick, SeasonTiebreaker, WeeklyTiebreaker } from './types.ts';

export interface WeekInput {
  memberIds: string[];
  games: Game[];
  lines: LockedLine[];
  picks: Pick[];
  rules: LeagueRules;
  /** The game whose total points decide weekly ties, and each member's guess. */
  tiebreak?: { gameId: string; guesses: Record<string, number> };
  /** Each member's own autopick choice; members without one fall back to the league rule. */
  autoPicks?: Record<string, AutoPick>;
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
  /** Games filled in by autopick because the member didn't submit picks. */
  autoPicks: number;
  /** Distance from the tiebreak total (null until that game is final or the member gave no guess). */
  tiebreakDistance: number | null;
  /** Whether the member's pick on the tiebreaker game won (null until it's graded). */
  tiebreakPickWon: boolean | null;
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

/** A sort key: larger is better. Rows equal on every key share a rank. */
type Key<T> = (r: T) => number;

/** Sort by the keys in order (each larger = better) and assign ranks, with ties sharing a rank ("T2"). */
export function rankBy<T>(rows: T[], keys: Key<T>[]): (T & { rank: number; rankLabel: string })[] {
  const cmp = (a: T, b: T) => {
    for (const k of keys) {
      const d = k(b) - k(a);
      if (d) return d;
    }
    return 0;
  };
  const sorted = [...rows].sort(cmp);
  return sorted.map((r) => {
    const first = sorted.findIndex((x) => cmp(x, r) === 0);
    const tied = sorted.filter((x) => cmp(x, r) === 0).length > 1;
    return { ...r, rank: first + 1, rankLabel: `${tied ? 'T' : ''}${first + 1}` };
  });
}

/** Sort by points, then tiebreak distance (smaller wins, none = last), and assign ranks with ties. */
export function rankRows<T extends { points: number; tiebreakDistance: number | null }>(
  rows: T[],
  useTiebreak: boolean,
): (T & { rank: number; rankLabel: string })[] {
  return rankBy(rows, [(r) => r.points, (r) => (useTiebreak ? -(r.tiebreakDistance ?? Infinity) : 0)]);
}

const WEEKLY_KEYS: Record<WeeklyTiebreaker, Key<Omit<StandingRow, 'rank' | 'rankLabel'>>> = {
  tiebreak_total: (r) => -(r.tiebreakDistance ?? Infinity),
  wins: (r) => r.wins,
  tiebreak_pick: (r) => (r.tiebreakPickWon ? 1 : 0),
  fewest_autopicks: (r) => -r.autoPicks,
};

/** Weekly standings for one league and week. Pass `assume` for what-if scenarios. */
export function weeklyStandings(input: WeekInput): StandingRow[] {
  const { memberIds, games, lines, picks, rules, tiebreak, autoPicks = {}, assume = {} } = input;
  const lineById = new Map(lines.map((l) => [l.gameId, l]));
  const covers = new Map(
    games.map((g) => [g.id, assume[g.id] ?? coverFor(g, lineById.get(g.id), rules)] as const),
  );
  const tbGame = tiebreak && games.find((g) => g.id === tiebreak.gameId);
  const actualTotal =
    tbGame && tbGame.status === 'final' && tbGame.homeScore != null && tbGame.awayScore != null
      ? tbGame.homeScore + tbGame.awayScore
      : null;

  // Work these out once per week, not once per member.
  // Thursday/Saturday autopicks still count as picks but not toward the autopick count.
  const early = new Set(games.filter((g) => isEarlyGame(g, games)).map((g) => g.id));
  const pickBy = new Map(picks.map((p) => [`${p.userId}|${p.gameId}`, p]));

  const rows = memberIds.map((userId) => {
    const choice = autoPicks[userId];
    const memberRules = choice ? { ...rules, missedPick: choice } : rules;
    const graded = games.map((g) =>
      gradePick(g, lineById.get(g.id), pickBy.get(`${userId}|${g.id}`), memberRules, covers.get(g.id) ?? null, true, userId),
    );
    const count = (r: GradedPick['result']) => graded.filter((p) => p.result === r).length;
    const tbPick = tbGame ? graded.find((p) => p.gameId === tbGame.id) : undefined;
    return {
      userId,
      wins: count('win'),
      losses: count('loss'),
      pushes: count('push'),
      pending: count('pending'),
      points: graded.reduce((t, p) => t + p.points, 0),
      // Counted once the game is under way (before that the member can still submit), and
      // only for Sunday-onward games.
      autoPicks: graded.filter((p, i) => p.autoPicked && !early.has(p.gameId) && games[i]!.status !== 'scheduled').length,
      tiebreakDistance: tiebreakDistance(tiebreak?.guesses[userId], actualTotal, rules.tiebreaker),
      tiebreakPickWon: tbPick && tbPick.result !== 'pending' ? tbPick.result === 'win' : null,
      picks: graded,
    };
  });
  const order = (rules.weeklyTiebreakers ?? ['tiebreak_total']).filter((t) => t !== 'tiebreak_total' || actualTotal !== null);
  return rankBy(rows, [(r) => r.points, ...order.map((t) => WEEKLY_KEYS[t])]);
}

export interface SeasonRow {
  userId: string;
  rank: number;
  rankLabel: string;
  wins: number;
  losses: number;
  pushes: number;
  /** Season points after weighting and dropped weeks. */
  points: number;
  weeksWon: number;
  autoPicks: number;
  /** Weeks dropped from the total (drop-worst-week), lowest first. */
  dropped: number[];
  /** Points behind the leader. */
  back: number;
}

export interface SeasonWeek {
  week: number;
  rows: StandingRow[];
}

const SEASON_KEYS: Record<SeasonTiebreaker, Key<Omit<SeasonRow, 'rank' | 'rankLabel' | 'back'>>> = {
  weeks_won: (r) => r.weeksWon,
  wins: (r) => r.wins,
  fewest_autopicks: (r) => -r.autoPicks,
};

/**
 * Season standings from each week's standings. A week's winner is every member ranked 1
 * once the week is final (ties after the tiebreakers share the week). Weighted weeks
 * multiply that week's points; drop-worst removes each member's lowest final weeks.
 * Accepts plain week arrays (numbered 1, 2, …) or `{ week, rows }`.
 */
export function seasonStandings(
  weeks: (StandingRow[] | SeasonWeek)[],
  rules: { weekWeights?: Record<string, number>; dropWorst?: number; seasonTiebreakers?: SeasonTiebreaker[] } = {},
): SeasonRow[] {
  const list: SeasonWeek[] = weeks.map((w, i) => (Array.isArray(w) ? { week: i + 1, rows: w } : w));
  const weights = rules.weekWeights ?? {};
  const totals = new Map<string, Omit<SeasonRow, 'rank' | 'rankLabel' | 'back'> & { byWeek: { week: number; points: number; final: boolean }[] }>();
  for (const { week, rows } of list) {
    const weight = weights[String(week)] ?? 1;
    for (const r of rows) {
      const t =
        totals.get(r.userId) ??
        { userId: r.userId, wins: 0, losses: 0, pushes: 0, points: 0, weeksWon: 0, autoPicks: 0, dropped: [], byWeek: [] };
      t.wins += r.wins;
      t.losses += r.losses;
      t.pushes += r.pushes;
      t.autoPicks += r.autoPicks;
      t.byWeek.push({ week, points: r.points * weight, final: r.pending === 0 });
      if (r.rank === 1 && r.pending === 0) t.weeksWon += 1;
      totals.set(r.userId, t);
    }
  }
  const drop = Math.max(0, rules.dropWorst ?? 0);
  for (const t of totals.values()) {
    const finals = t.byWeek.filter((w) => w.final);
    // Only drop once a member has more final weeks than the number dropped.
    const dropped = finals.length > drop ? [...finals].sort((a, b) => a.points - b.points || a.week - b.week).slice(0, drop) : [];
    t.dropped = dropped.map((d) => d.week);
    t.points = t.byWeek.filter((w) => !t.dropped.includes(w.week)).reduce((n, w) => n + w.points, 0);
  }
  const order: SeasonTiebreaker[] = rules.seasonTiebreakers ?? ['weeks_won'];
  const ranked = rankBy(
    [...totals.values()].map(({ byWeek: _b, ...r }) => r),
    [(r) => r.points, ...order.map((t) => SEASON_KEYS[t])],
  );
  const leader = ranked[0]?.points ?? 0;
  return ranked.map((r) => ({ ...r, back: leader - r.points }));
}
