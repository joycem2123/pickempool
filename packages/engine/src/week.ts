import type { Game, LeagueRules, LockedLine, Side } from './types.ts';

export const LOCK_TIMEZONE = 'America/New_York';
/** Lines lock Tuesday at 12:00 PM Eastern. */
export const LOCK_WEEKDAY = 2; // Tuesday (0 = Sunday)
export const LOCK_HOUR = 12;

/** UTC offset of a time zone at an instant, in minutes (e.g. -300 for EST, -240 for EDT). */
// Creating a formatter is slow; make one per time zone and reuse it.
const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function tzOffsetMinutes(at: Date, timeZone: string): number {
  const parts = formatterFor(timeZone).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** The instant a wall-clock time in a time zone happens. */
export function zonedTime(year: number, month: number, day: number, hour: number, timeZone = LOCK_TIMEZONE): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour));
  const offset = tzOffsetMinutes(guess, timeZone);
  const result = new Date(guess.getTime() - offset * 60000);
  // Re-check once in case the guess and the result straddle a DST change.
  const offset2 = tzOffsetMinutes(result, timeZone);
  return offset2 === offset ? result : new Date(guess.getTime() - offset2 * 60000);
}

/**
 * When a week's lines lock: the last Tuesday 12:00 PM ET before the week's first kickoff.
 * (For a normal Thursday opener that is two days before; a Wednesday or Tuesday game
 * moves the lock to the Tuesday before that.)
 */
export function lineLockTime(firstKickoff: Date): Date {
  const local = new Date(firstKickoff.getTime() + tzOffsetMinutes(firstKickoff, LOCK_TIMEZONE) * 60000);
  let daysBack = (local.getUTCDay() - LOCK_WEEKDAY + 7) % 7;
  for (;;) {
    const d = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - daysBack));
    const lock = zonedTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), LOCK_HOUR);
    if (lock.getTime() < firstKickoff.getTime()) return lock;
    daysBack += 7;
  }
}

/** Day of the week (0 = Sunday) of an instant, in Eastern time. */
const weekdays = new Map<string, number>();
export function easternWeekday(iso: string): number {
  let day = weekdays.get(iso);
  if (day == null) {
    const at = new Date(iso);
    day = new Date(at.getTime() + tzOffsetMinutes(at, LOCK_TIMEZONE) * 60000).getUTCDay();
    // Kickoff times repeat constantly; remember them (bounded so it can't grow forever).
    if (weekdays.size > 5000) weekdays.clear();
    weekdays.set(iso, day);
  }
  return day;
}

/**
 * The week's main slate starts at its first Sunday kickoff (ET). Games before it (Thursday,
 * Friday, Saturday) are "early": they lock at their own kickoff and are never auto-picked.
 * A week with no Sunday game has no early games.
 */
export function mainSlateStart(weekGames: Game[]): number | null {
  const sunday = weekGames.filter((g) => easternWeekday(g.kickoff) === 0).map((g) => Date.parse(g.kickoff));
  return sunday.length ? Math.min(...sunday) : null;
}

export function isEarlyGame(game: Game, weekGames: Game[]): boolean {
  const start = mainSlateStart(weekGames);
  return start != null && Date.parse(game.kickoff) < start;
}

/** The weekly tiebreaker game: the week's last kickoff (Monday night). */
export function tiebreakGame(weekGames: Game[]): Game | undefined {
  return [...weekGames].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff) || a.id.localeCompare(b.id)).at(-1);
}

/** Sunday picks reveal: 1:00 PM Eastern on the week's Sunday. */
export const REVEAL_HOUR = 13;

/**
 * When everyone's pick on a game becomes visible to the league. Thursday and Saturday games
 * show at their own kickoff; every Sunday and Monday game shows at 1:00 PM ET Sunday (or at
 * kickoff, for a morning game like London).
 */
export function revealTime(game: Game, weekGames: Game[]): number {
  const own = Date.parse(game.kickoff);
  const start = mainSlateStart(weekGames);
  if (start == null || own < start) return own;
  const at = new Date(start);
  const local = new Date(at.getTime() + tzOffsetMinutes(at, LOCK_TIMEZONE) * 60000);
  const reveal = zonedTime(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate(), REVEAL_HOUR).getTime();
  return Math.min(own, reveal);
}

/** Whether the league can see everyone's pick on a game. */
export function isPickPublic(game: Game, weekGames: Game[], now: Date): boolean {
  return game.status !== 'scheduled' || now.getTime() >= revealTime(game, weekGames);
}

/** The moment every Sunday and Monday pick is public (null when the week has no Sunday games). */
export function sundayReveal(weekGames: Game[]): number | null {
  const sunday = weekGames.find((g) => easternWeekday(g.kickoff) === 0);
  return sunday ? revealTime(sunday, weekGames) : null;
}

/**
 * When picks on a game lock under the league's pick deadline. A pick also locks once it is
 * public, so nobody can copy a pick that is already showing.
 */
export function pickLockTime(game: Game, weekGames: Game[], rules: Pick<LeagueRules, 'pickLock'>): number {
  const own = Date.parse(game.kickoff);
  let lock = own;
  if (rules.pickLock === 'first-game') lock = Math.min(...weekGames.map((g) => Date.parse(g.kickoff)));
  else if (rules.pickLock === 'sunday') {
    const start = mainSlateStart(weekGames);
    lock = start != null && own >= start ? start : own;
  }
  return Math.min(lock, revealTime(game, weekGames));
}

/** Whether a member can still change their pick on a game. */
export function isPickLocked(game: Game, weekGames: Game[], rules: Pick<LeagueRules, 'pickLock'>, now: Date): boolean {
  if (game.status !== 'scheduled') return true;
  return now.getTime() >= pickLockTime(game, weekGames, rules);
}

// ---- The Odds API (v4) ----------------------------------------------------------------

/** Bookmaker keys in order of preference: DraftKings (official), then the backups. */
export const LINE_SOURCES = ['draftkings', 'fanduel', 'betmgm'] as const;

/** Display names for the bookmaker keys a line can come from. */
export const BOOK_NAMES: Record<string, string> = { draftkings: 'DraftKings', fanduel: 'FanDuel', betmgm: 'BetMGM' };
export const bookName = (key: string | null | undefined) => (key ? (BOOK_NAMES[key] ?? key) : 'DraftKings');

interface OddsOutcome {
  name: string;
  price: number;
  point?: number;
}
interface OddsMarket {
  key: string;
  outcomes: OddsOutcome[];
}
interface OddsBookmaker {
  key: string;
  title: string;
  last_update: string;
  markets: OddsMarket[];
}
/** One event from GET /v4/sports/americanfootball_nfl/odds?markets=spreads,h2h */
export interface OddsApiEvent {
  id: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers: OddsBookmaker[];
}

/**
 * Pick the line to lock for one event: the first bookmaker in `sources` that has a spread
 * for the home team. Returns null if none has posted one yet.
 */
export function selectLockedLine(
  event: OddsApiEvent,
  capturedAt: Date,
  sources: readonly string[] = LINE_SOURCES,
): LockedLine | null {
  for (const key of sources) {
    const book = event.bookmakers.find((b) => b.key === key);
    const spreads = book?.markets.find((m) => m.key === 'spreads');
    const home = spreads?.outcomes.find((o) => o.name === event.home_team);
    if (!book || home?.point == null) continue;
    const h2h = book.markets.find((m) => m.key === 'h2h');
    let moneylineFavorite: Side | undefined;
    const hp = h2h?.outcomes.find((o) => o.name === event.home_team)?.price;
    const ap = h2h?.outcomes.find((o) => o.name === event.away_team)?.price;
    if (hp != null && ap != null && hp !== ap) moneylineFavorite = hp < ap ? 'home' : 'away';
    const total = book.markets.find((m) => m.key === 'totals')?.outcomes.find((o) => o.name === 'Over')?.point;
    return {
      gameId: event.id,
      homeSpread: home.point,
      moneylineFavorite,
      source: key,
      capturedAt: capturedAt.toISOString(),
      ...(total != null && { total }),
      ...(hp != null && ap != null && { homeMoneyline: hp, awayMoneyline: ap }),
    };
  }
  return null;
}

/**
 * NFL week number for a kickoff. Weeks run Tuesday–Monday (Eastern time), starting with
 * the Tuesday before the season opener (`week1Tuesday`, e.g. "2026-09-08").
 */
export function nflWeekFor(kickoff: Date, week1Tuesday: string): number {
  const local = new Date(kickoff.getTime() + tzOffsetMinutes(kickoff, LOCK_TIMEZONE) * 60000);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const start = Date.parse(`${week1Tuesday}T00:00:00Z`);
  return Math.floor((day - start) / (7 * 86400000)) + 1;
}

/** One event from GET /v4/sports/americanfootball_nfl/scores?daysFrom=1 */
export interface OddsApiScore {
  id: string;
  commence_time: string;
  completed: boolean;
  home_team: string;
  away_team: string;
  scores: { name: string; score: string }[] | null;
}

/** Turn a scores-endpoint event into the game fields to save. */
export function gameUpdateFromScore(e: OddsApiScore, now: Date): Pick<Game, 'id' | 'status' | 'homeScore' | 'awayScore'> {
  const score = (team: string) => {
    const s = e.scores?.find((x) => x.name === team)?.score;
    return s == null ? undefined : Number(s);
  };
  const started = Date.parse(e.commence_time) <= now.getTime();
  return {
    id: e.id,
    status: e.completed ? 'final' : started && e.scores ? 'live' : 'scheduled',
    homeScore: score(e.home_team),
    awayScore: score(e.away_team),
  };
}
