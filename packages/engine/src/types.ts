/** Which team a pick, a cover or a favorite refers to. */
export type Side = 'home' | 'away';

/** Against the spread, or straight-up (just pick the winner). */
export type PickMode = 'ats' | 'su';

export type GameStatus = 'scheduled' | 'live' | 'final';

export interface Game {
  id: string;
  homeTeam: string;
  awayTeam: string;
  /** ISO 8601 kickoff time. Picks for this game lock at kickoff (or at the week's first kickoff). */
  kickoff: string;
  status: GameStatus;
  homeScore?: number;
  awayScore?: number;
}

/**
 * The line captured at the Tuesday lock, exactly as the sportsbook posted it.
 * Shared by every league; each league derives its own playing line with `leagueSpread`.
 */
export interface LockedLine {
  gameId: string;
  /** Home team's spread. Negative = home favored (-3 means home gives 3). 0 = pick'em. */
  homeSpread: number;
  /** Moneyline favorite, used to break a pick'em (0) line in no-push leagues. */
  moneylineFavorite?: Side;
  /** Bookmaker key the line came from, e.g. "draftkings". */
  source: string;
  /** Over/under total points at the lock, from the same book (for projected scores). */
  total?: number;
  /** American moneyline prices at the lock (for win probability). */
  homeMoneyline?: number;
  awayMoneyline?: number;
  capturedAt: string;
}

export interface LeagueRules {
  mode: PickMode;
  /** No-push league: whole-number spreads get a half point so every game is a win or a loss. */
  noPush: boolean;
  /** Which side receives the half point in a no-push league. */
  halfPointTo: 'underdog' | 'favorite';
  pointsPerWin: number;
  /** Points for a push (ATS, only possible when noPush is off). */
  pushPoints: number;
  /** Points for a tied game in a straight-up league. */
  tiePoints: number;
  /**
   * When picks lock: each game at its kickoff; Thursday/Saturday games at kickoff and the
   * rest at Sunday's first kickoff; or every game at the week's first kickoff.
   */
  pickLock: 'kickoff' | 'sunday' | 'first-game';
  /**
   * Autopick for a member who didn't submit picks: 'loss' = off (a missed game is a loss).
   * Every missed game, Thursday included, follows the member's own autopick choice.
   */
  missedPick: 'loss' | AutoPick;
  /** Weekly tiebreaker game (always the week's last game, Monday night): closest total. */
  tiebreaker: 'closest' | 'closest-without-going-over';
  /** Straight-up leagues: show the spread on the picksheet, for information only. */
  showSpreads: boolean;
  /** Ordered tiebreakers after points for the weekly leaderboard. */
  weeklyTiebreakers: WeeklyTiebreaker[];
  /** Ordered tiebreakers after points for the season leaderboard. */
  seasonTiebreakers: SeasonTiebreaker[];
  /** Weighted scoring: week number → point multiplier (missing weeks count 1x). Empty = off. */
  weekWeights: Record<string, number>;
  /** Drop each member's lowest-scoring week(s) from the season total. 0 = off. */
  dropWorst: number;
}

/** What a member is auto-picked on a game they missed (each member chooses when joining). */
export type AutoPick = 'favorite' | 'underdog' | 'home' | 'away' | 'random';

/** Weekly ties: total points on the tiebreaker game, wins, the tiebreaker game's pick, fewest auto picks. */
export type WeeklyTiebreaker = 'tiebreak_total' | 'wins' | 'tiebreak_pick' | 'fewest_autopicks';
/** Season ties: weeks won, wins, fewest auto picks. */
export type SeasonTiebreaker = 'weeks_won' | 'wins' | 'fewest_autopicks';

export const DEFAULT_RULES: LeagueRules = {
  mode: 'ats',
  noPush: true,
  halfPointTo: 'underdog',
  pointsPerWin: 1,
  pushPoints: 0.5,
  tiePoints: 0.5,
  pickLock: 'kickoff',
  missedPick: 'loss',
  tiebreaker: 'closest',
  showSpreads: true,
  weeklyTiebreakers: ['tiebreak_total', 'fewest_autopicks'],
  seasonTiebreakers: ['weeks_won', 'wins'],
  weekWeights: {},
  dropWorst: 0,
};

export interface Pick {
  userId: string;
  gameId: string;
  side: Side;
}

/** Which side won the game for scoring purposes (covered, or won straight-up), or a push/tie. */
export type Cover = Side | 'push';

export type PickResult = 'win' | 'loss' | 'push' | 'pending';

export interface GradedPick {
  gameId: string;
  /** The side that counts: the member's pick, or the auto-pick when they missed it. */
  side: Side | null;
  autoPicked: boolean;
  result: PickResult;
  points: number;
}
