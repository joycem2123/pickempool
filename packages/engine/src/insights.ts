// Insights built only from data the app already stores: final scores, the locked
// Locked lines (spread, total, moneylines) and the league's own picks.
import { gradePick } from './grade.ts';
import { favoriteSide, formatSpread, leagueSpread, spreadFor } from './lines.ts';
import { rankRows, weeklyStandings, type WeekInput } from './standings.ts';
import { isDivisional, teamCode, teamInfo } from './teams.ts';
import { bookName } from './week.ts';
import type { Game, LeagueRules, LockedLine, Pick, Side } from './types.ts';

export type Mark = 'W' | 'L' | 'T';

/** A finished (or in-progress) week: its games and the lines locked for it. */
export interface Slate {
  week: number;
  games: Game[];
  lines: LockedLine[];
}

export interface Record2 {
  w: number;
  l: number;
}

export interface TeamForm {
  team: string;
  games: number;
  /** Straight-up record */
  su: Record2 & { t: number };
  /** Against the locked line (as posted, so a push is possible) */
  ats: Record2 & { p: number };
  homeAts: Record2;
  awayAts: Record2;
  favAts: Record2;
  dogAts: Record2;
  /** Oldest → newest */
  results: Mark[];
  atsResults: Mark[];
  pointsFor: number;
  pointsAgainst: number;
  /** Current straight-up streak, e.g. { mark: 'W', n: 4 } */
  streak: { mark: Mark; n: number } | null;
  lastKickoff: string | null;
  /** Opponents met this season, newest last, with the score from this team's side. */
  meetings: { opponent: string; week: number; for: number; against: number }[];
}

const emptyForm = (team: string): TeamForm => ({
  team,
  games: 0,
  su: { w: 0, l: 0, t: 0 },
  ats: { w: 0, l: 0, p: 0 },
  homeAts: { w: 0, l: 0 },
  awayAts: { w: 0, l: 0 },
  favAts: { w: 0, l: 0 },
  dogAts: { w: 0, l: 0 },
  results: [],
  atsResults: [],
  pointsFor: 0,
  pointsAgainst: 0,
  streak: null,
  lastKickoff: null,
  meetings: [],
});

const bump = (r: Record2, won: boolean) => (won ? r.w++ : r.l++);

/** Season form for every team, from final games before `before` (all final games if omitted). */
export function teamForms(slates: Slate[], before?: string): Record<string, TeamForm> {
  const forms: Record<string, TeamForm> = {};
  const all = slates
    .flatMap((s) => s.games.map((g) => ({ g, week: s.week, line: s.lines.find((l) => l.gameId === g.id) })))
    .filter(({ g }) => g.status === 'final' && g.homeScore != null && g.awayScore != null)
    .filter(({ g }) => !before || g.kickoff < before)
    .sort((a, b) => a.g.kickoff.localeCompare(b.g.kickoff));

  for (const { g, week, line } of all) {
    for (const side of ['home', 'away'] as const) {
      const team = side === 'home' ? g.homeTeam : g.awayTeam;
      const opp = side === 'home' ? g.awayTeam : g.homeTeam;
      const f = (forms[team] ??= emptyForm(team));
      const pf = (side === 'home' ? g.homeScore : g.awayScore)!;
      const pa = (side === 'home' ? g.awayScore : g.homeScore)!;
      f.games++;
      f.pointsFor += pf;
      f.pointsAgainst += pa;
      f.lastKickoff = g.kickoff;
      f.meetings.push({ opponent: opp, week, for: pf, against: pa });
      const mark: Mark = pf > pa ? 'W' : pf < pa ? 'L' : 'T';
      if (mark === 'W') f.su.w++;
      else if (mark === 'L') f.su.l++;
      else f.su.t++;
      f.results.push(mark);
      f.streak = f.streak && f.streak.mark === mark ? { mark, n: f.streak.n + 1 } : { mark, n: 1 };

      if (line) {
        const adj = pf - pa + spreadFor(side, line.homeSpread);
        const am: Mark = adj > 0 ? 'W' : adj < 0 ? 'L' : 'T';
        f.atsResults.push(am);
        if (am === 'T') {
          f.ats.p++;
          continue;
        }
        const won = am === 'W';
        bump(f.ats, won);
        bump(side === 'home' ? f.homeAts : f.awayAts, won);
        if (line.homeSpread !== 0) bump(favoriteSide(line) === side ? f.favAts : f.dogAts, won);
      }
    }
  }
  return forms;
}

// ---------------------------------------------------------------- odds maths

/** Implied probability of an American price (vig included). */
export function impliedProbability(american: number): number {
  return american < 0 ? -american / (-american + 100) : 100 / (american + 100);
}

function normalCdf(x: number): number {
  // Abramowitz–Stegun 7.1.26
  const t = 1 / (1 + 0.3275911 * Math.abs(x) / Math.SQRT2);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** NFL final margins have a standard deviation of roughly 13.5 points around the spread. */
const MARGIN_SD = 13.5;

/**
 * Win probability for each side: from the moneylines with the bookmaker's margin removed,
 * or from the spread when there are no moneylines.
 */
export function winProbability(line: LockedLine): { home: number; away: number } {
  if (line.homeMoneyline != null && line.awayMoneyline != null) {
    const h = impliedProbability(line.homeMoneyline);
    const a = impliedProbability(line.awayMoneyline);
    return { home: h / (h + a), away: a / (h + a) };
  }
  const home = normalCdf(-line.homeSpread / MARGIN_SD);
  return { home, away: 1 - home };
}

/** Score the market expects, from the total and the spread. */
export function projectedScore(line: LockedLine): { home: number; away: number } | null {
  if (line.total == null) return null;
  return { home: (line.total - line.homeSpread) / 2, away: (line.total + line.homeSpread) / 2 };
}

// ---------------------------------------------------------------- game insight

export type FactTone = 'hot' | 'cold' | 'info';

export interface Fact {
  tone: FactTone;
  text: string;
  /** Which team the fact is about, if one. */
  side?: Side;
  /** Higher = more notable. Used to order facts and pick the headline. */
  weight: number;
}

export interface GameInsight {
  gameId: string;
  winProb: { home: number; away: number } | null;
  projected: { home: number; away: number } | null;
  total: number | null;
  home: TeamForm;
  away: TeamForm;
  tags: string[];
  facts: Fact[];
  headline: string;
  /** How the league picked, once picks are visible (after kickoff). */
  split: { home: number; away: number } | null;
}

const rec = (r: Record2) => `${r.w}-${r.l}`;
const pct = (r: Record2) => (r.w + r.l ? r.w / (r.w + r.l) : 0.5);
const nick = (team: string) => teamInfo(team).nickname;

function etParts(iso: string) {
  const d = new Date(iso);
  const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hour12: false });
  const parts = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return { weekday: parts.weekday as string, hour: Number(parts.hour) % 24 };
}

const DAY = 86400000;

/**
 * Everything worth knowing about one game before picking it.
 * `slates` is the season so far; only games that kicked off before this one count.
 */
export function gameInsight(
  game: Game,
  line: LockedLine | undefined,
  slates: Slate[],
  rules: { mode: LeagueRules['mode']; noPush: boolean; halfPointTo: LeagueRules['halfPointTo'] },
  leaguePicks: Pick[] = [],
): GameInsight {
  const forms = teamForms(slates, game.kickoff);
  const home = forms[game.homeTeam] ?? emptyForm(game.homeTeam);
  const away = forms[game.awayTeam] ?? emptyForm(game.awayTeam);
  const facts: Fact[] = [];
  const tags: string[] = [];
  const teamOf = (side: Side) => (side === 'home' ? home : away);
  const playSpread = line && rules.mode === 'ats' ? leagueSpread(line, rules) : null;
  const fav = line ? favoriteSide(line) : null;

  // Tags
  const { weekday, hour } = etParts(game.kickoff);
  if (isDivisional(game.homeTeam, game.awayTeam)) tags.push('Division');
  if (weekday === 'Mon' || weekday === 'Thu' || (weekday === 'Sun' && hour >= 20)) tags.push('Primetime');
  if (line && Math.abs(line.homeSpread) >= 7) tags.push('Big spread');
  if (line && Math.abs(line.homeSpread) <= 1.5) tags.push('Coin flip');

  for (const side of ['away', 'home'] as const) {
    const f = teamOf(side);
    const name = nick(side === 'home' ? game.homeTeam : game.awayTeam);
    const atsN = f.ats.w + f.ats.l;

    if (atsN >= 6) {
      const diff = f.ats.w - f.ats.l;
      if (diff >= 3) facts.push({ tone: 'hot', side, weight: 2 + diff / 2, text: `${name} are ${rec(f.ats)} against the spread this season` });
      if (diff <= -3) facts.push({ tone: 'cold', side, weight: 2 - diff / 2, text: `${name} are ${rec(f.ats)} against the spread this season` });
    }
    const venue = side === 'home' ? f.homeAts : f.awayAts;
    if (venue.w + venue.l >= 4 && (pct(venue) >= 0.75 || pct(venue) <= 0.25)) {
      facts.push({
        tone: pct(venue) >= 0.75 ? 'hot' : 'cold',
        side,
        weight: 3 + Math.abs(venue.w - venue.l) / 2,
        text: `${name} are ${rec(venue)} ATS ${side === 'home' ? 'at home' : 'on the road'}`,
      });
    }
    if (fav && line && line.homeSpread !== 0) {
      const role = fav === side ? f.favAts : f.dogAts;
      if (role.w + role.l >= 4 && (pct(role) >= 0.75 || pct(role) <= 0.25)) {
        facts.push({
          tone: pct(role) >= 0.75 ? 'hot' : 'cold',
          side,
          weight: 3.5 + Math.abs(role.w - role.l) / 2,
          text: `${name} are ${rec(role)} ATS as ${fav === side ? 'a favorite' : 'an underdog'}`,
        });
      }
    }
    if (f.streak && f.streak.n >= 3 && f.streak.mark !== 'T') {
      const won = f.streak.mark === 'W';
      facts.push({ tone: won ? 'hot' : 'cold', side, weight: 1.5 + f.streak.n / 2, text: `${name} have ${won ? 'won' : 'lost'} ${f.streak.n} straight` });
    }
    const last5 = f.atsResults.slice(-5).filter((m) => m !== 'T');
    const covers = last5.filter((m) => m === 'W').length;
    if (last5.length === 5 && (covers >= 4 || covers <= 1)) {
      facts.push({ tone: covers >= 4 ? 'hot' : 'cold', side, weight: 2.5, text: `${name} have covered ${covers} of their last 5` });
    }
    if (f.games >= 4) {
      const diff = (f.pointsFor - f.pointsAgainst) / f.games;
      if (Math.abs(diff) >= 7) {
        facts.push({
          tone: diff > 0 ? 'hot' : 'cold',
          side,
          weight: 1 + Math.abs(diff) / 7,
          text: `${name} ${diff > 0 ? 'outscore' : 'are outscored by'} opponents by ${Math.abs(diff).toFixed(1)} a game`,
        });
      }
    }
    if (f.lastKickoff) {
      const rest = (Date.parse(game.kickoff) - Date.parse(f.lastKickoff)) / DAY;
      if (rest <= 5) {
        facts.push({ tone: 'cold', side, weight: 2, text: `${name} are on a short week` });
        if (!tags.includes('Short week')) tags.push('Short week');
      } else if (rest >= 12) {
        facts.push({ tone: 'hot', side, weight: 2, text: `${name} are coming off a bye` });
        if (!tags.includes('Off bye')) tags.push('Off bye');
      }
    }
  }

  const earlier = home.meetings.filter((m) => m.opponent === game.awayTeam);
  const last = earlier[earlier.length - 1];
  if (last) {
    tags.push('Rematch');
    const homeWon = last.for > last.against;
    const winner = homeWon ? game.homeTeam : game.awayTeam;
    const [a, b] = homeWon ? [last.for, last.against] : [last.against, last.for];
    facts.push({ tone: 'info', side: homeWon ? 'home' : 'away', weight: 3, text: `${nick(winner)} won the first meeting ${a}-${b} in week ${last.week}` });
  }

  facts.sort((a, b) => b.weight - a.weight);

  const winProb = line ? winProbability(line) : null;
  const projected = line ? projectedScore(line) : null;

  let headline: string;
  if (facts[0]) headline = facts[0].text;
  else if (line && fav && line.homeSpread !== 0) {
    const favTeam = fav === 'home' ? game.homeTeam : game.awayTeam;
    headline = `${bookName(line.source)} has ${nick(favTeam)} favored by ${Math.abs(line.homeSpread)}`;
  } else if (line) headline = `${bookName(line.source)} sees this one as a pick'em`;
  else headline = 'Line posts at the Tuesday lock';

  if (playSpread != null && line && playSpread !== line.homeSpread) {
    facts.push({
      tone: 'info',
      weight: 0,
      text: `No pushes: ${teamCode(game.homeTeam)} ${formatSpread(line.homeSpread)} plays as ${formatSpread(playSpread)}`,
    });
  }

  const onGame = leaguePicks.filter((p) => p.gameId === game.id);
  const split = onGame.length
    ? { home: onGame.filter((p) => p.side === 'home').length / onGame.length, away: onGame.filter((p) => p.side === 'away').length / onGame.length }
    : null;

  return { gameId: game.id, winProb, projected, total: line?.total ?? null, home, away, tags, facts, headline, split };
}

// ---------------------------------------------------------------- your stats

export interface LeagueWeek extends Slate {
  memberIds: string[];
  picks: Pick[];
  tiebreak?: WeekInput['tiebreak'];
  autoPicks?: WeekInput['autoPicks'];
}

export interface Badge {
  id: 'perfect-week' | 'week-winner' | 'hot-streak' | 'underdog-hunter' | 'contrarian' | 'iron-man' | 'sharp';
  label: string;
  detail: string;
}

export interface UserStats {
  graded: number;
  wins: number;
  losses: number;
  pushes: number;
  points: number;
  winPct: number;
  /** League average win percentage over the same games. */
  leagueWinPct: number;
  streak: { mark: 'W' | 'L'; n: number } | null;
  /** Newest last */
  recent: ('W' | 'L' | 'P')[];
  favorite: Record2;
  underdog: Record2;
  home: Record2;
  away: Record2;
  /** Picks against most of the league */
  contrarian: Record2;
  bestTeam: (Record2 & { team: string }) | null;
  worstTeam: (Record2 & { team: string }) | null;
  weekly: { week: number; points: number; leagueAvg: number; best: number; rank: number; won: boolean }[];
  weeksWon: number;
  perfectWeeks: number;
  /** Longest run of finished weeks in the top 3 */
  top3Run: number;
  /** Season rank after each week (1 = first) */
  rankHistory: number[];
  rank: number | null;
  rankLabel: string | null;
  /** Positive = moved up since last week */
  rankChange: number;
  pointsBack: number;
  badges: Badge[];
}

const ratio = (r: Record2) => (r.w + r.l ? r.w / (r.w + r.l) : 0);

/** Your season in numbers, from every finished week in the league. */
export function userStats(userId: string, weeks: LeagueWeek[], rules: LeagueRules): UserStats {
  const s: UserStats = {
    graded: 0,
    wins: 0,
    losses: 0,
    pushes: 0,
    points: 0,
    winPct: 0,
    leagueWinPct: 0,
    streak: null,
    recent: [],
    favorite: { w: 0, l: 0 },
    underdog: { w: 0, l: 0 },
    home: { w: 0, l: 0 },
    away: { w: 0, l: 0 },
    contrarian: { w: 0, l: 0 },
    bestTeam: null,
    worstTeam: null,
    weekly: [],
    weeksWon: 0,
    perfectWeeks: 0,
    top3Run: 0,
    rankHistory: [],
    rank: null,
    rankLabel: null,
    rankChange: 0,
    pointsBack: 0,
    badges: [],
  };
  const byTeam: Record<string, Record2> = {};
  const totals: Record<string, number> = {};
  let leagueW = 0;
  let leagueL = 0;
  let missed = 0;
  const ordered = [...weeks].sort((a, b) => a.week - b.week);

  let run = 0;
  for (const wk of ordered) {
    const rows = weeklyStandings({ memberIds: wk.memberIds, games: wk.games, lines: wk.lines, picks: wk.picks, rules, tiebreak: wk.tiebreak, autoPicks: wk.autoPicks });
    const mine = rows.find((r) => r.userId === userId);
    const finals = wk.games.filter((g) => g.status === 'final');
    if (!mine || !finals.length) continue;

    for (const r of rows) {
      leagueW += r.wins;
      leagueL += r.losses;
      totals[r.userId] = (totals[r.userId] ?? 0) + r.points;
    }
    const avg = rows.reduce((n, r) => n + r.points, 0) / rows.length;
    const best = Math.max(...rows.map((r) => r.points));
    const allFinal = finals.length === wk.games.length;
    const won = allFinal && mine.rank === 1;
    s.weekly.push({ week: wk.week, points: mine.points, leagueAvg: avg, best, rank: mine.rank, won });
    if (won) s.weeksWon++;
    if (allFinal && mine.losses === 0 && mine.wins > 0) s.perfectWeeks++;
    if (allFinal) {
      run = mine.rank <= 3 ? run + 1 : 0;
      s.top3Run = Math.max(s.top3Run, run);
    }

    // Season rank after this week
    const season = rankRows(
      Object.entries(totals).map(([id, points]) => ({ userId: id, points, tiebreakDistance: null })),
      false,
    );
    const me = season.find((r) => r.userId === userId);
    if (me) {
      s.rankHistory.push(me.rank);
      s.rank = me.rank;
      s.rankLabel = me.rankLabel;
    }

    for (const g of [...finals].sort((a, b) => a.kickoff.localeCompare(b.kickoff))) {
      const line = wk.lines.find((l) => l.gameId === g.id);
      const pick = wk.picks.find((p) => p.userId === userId && p.gameId === g.id);
      if (!pick) {
        missed++;
        continue;
      }
      const res = gradePick(g, line, pick, rules);
      if (res.result === 'pending') continue;
      s.graded++;
      s.points += res.points;
      if (res.result === 'push') {
        s.pushes++;
        s.recent.push('P');
        continue;
      }
      const win = res.result === 'win';
      if (win) s.wins++;
      else s.losses++;
      s.recent.push(win ? 'W' : 'L');
      const mark = win ? 'W' : 'L';
      s.streak = s.streak && s.streak.mark === mark ? { mark, n: s.streak.n + 1 } : { mark, n: 1 };
      bump(pick.side === 'home' ? s.home : s.away, win);
      if (line && line.homeSpread !== 0) bump(favoriteSide(line) === pick.side ? s.favorite : s.underdog, win);
      const team = pick.side === 'home' ? g.homeTeam : g.awayTeam;
      bump((byTeam[team] ??= { w: 0, l: 0 }), win);
      const others = wk.picks.filter((p) => p.gameId === g.id && p.userId !== userId);
      const same = others.filter((p) => p.side === pick.side).length;
      if (others.length >= 2 && same < others.length / 2) bump(s.contrarian, win);
    }
  }

  s.recent = s.recent.slice(-10);
  s.winPct = ratio({ w: s.wins, l: s.losses });
  s.leagueWinPct = ratio({ w: leagueW, l: leagueL });

  const teams = Object.entries(byTeam)
    .filter(([, r]) => r.w + r.l >= 3)
    .map(([team, r]) => ({ team, ...r }));
  const score = (r: Record2) => r.w - r.l;
  teams.sort((a, b) => score(b) - score(a) || b.w - a.w);
  s.bestTeam = teams[0] && score(teams[0]) > 0 ? teams[0] : null;
  const worst = teams[teams.length - 1];
  s.worstTeam = worst && score(worst) < 0 ? worst : null;

  const h = s.rankHistory;
  if (h.length >= 2) s.rankChange = h[h.length - 2]! - h[h.length - 1]!;
  const leader = Math.max(0, ...Object.values(totals));
  s.pointsBack = leader - (totals[userId] ?? 0);

  // Badges
  if (s.perfectWeeks) s.badges.push({ id: 'perfect-week', label: 'Perfect week', detail: `${s.perfectWeeks} week${s.perfectWeeks > 1 ? 's' : ''} without a loss` });
  if (s.weeksWon) s.badges.push({ id: 'week-winner', label: 'Week winner', detail: `Won ${s.weeksWon} week${s.weeksWon > 1 ? 's' : ''}` });
  if (s.top3Run >= 2) s.badges.push({ id: 'hot-streak', label: 'On fire', detail: `Top 3 for ${s.top3Run} weeks in a row` });
  if (s.underdog.w + s.underdog.l >= 10 && ratio(s.underdog) >= 0.58)
    s.badges.push({ id: 'underdog-hunter', label: 'Underdog hunter', detail: `${rec(s.underdog)} with dogs` });
  if (s.contrarian.w + s.contrarian.l >= 10 && ratio(s.contrarian) >= 0.55)
    s.badges.push({ id: 'contrarian', label: 'Contrarian', detail: `${rec(s.contrarian)} fading the league` });
  if (s.graded >= 40 && s.winPct >= 0.57) s.badges.push({ id: 'sharp', label: 'Sharp', detail: `${Math.round(s.winPct * 1000) / 10}% winners` });
  if (ordered.length >= 4 && missed === 0) s.badges.push({ id: 'iron-man', label: 'Iron man', detail: 'Never missed a pick' });
  return s;
}
