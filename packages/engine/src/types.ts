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
  /** Bookmaker key the line came from, e.g. "williamhill_us" (Caesars). */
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
  /** Picks lock at each game's kickoff, or all at the week's first kickoff. */
  pickLock: 'kickoff' | 'first-game';
  /** What happens when a member doesn't pick a game before it locks. */
  missedPick: 'loss' | 'favorite' | 'home';
  /** Weekly tiebreaker on the total points of one game (usually Monday night). */
  tiebreaker: 'closest' | 'closest-without-going-over';
}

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
