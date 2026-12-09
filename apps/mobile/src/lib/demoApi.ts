// Sample data so the app runs before Supabase is connected. Nothing here is real: the
// schedule, lines, scores and players are generated from a fixed seed, so every run of
// the demo shows the same season.
import {
  coverFor,
  DEFAULT_RULES,
  favoriteSide,
  TEAMS,
  winProbability,
  type Game,
  type LockedLine,
  type Pick,
  type Side,
} from '@pickpool/engine';

import { now, startDemoClock } from './clock';
import { localStory } from './story';
import type { Api, DuesRow, Invite, League, Me, Member, Person, WeekData } from './model';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const MIN = 60000;
const CURRENT_WEEK = 15;
const SEASON = 2026;

// ---------------------------------------------------------------- random

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
const half = (n: number) => Math.round(n * 2) / 2;

// ---------------------------------------------------------------- league

const me: Me = { id: 'me', name: 'Jordan Lee', firstName: 'Jordan', lastName: 'Lee', username: 'jordan' };
const PLAYERS: [Member, number][] = [
  [{ id: 'dana', name: 'Dana R.', role: 'commissioner' }, 0.55],
  [{ id: 'priya', name: 'Priya K.', role: 'co_commissioner' }, 0.53],
  [{ id: 'marcus', name: 'Marcus T.', role: 'member' }, 0.5],
  [{ id: 'me', name: 'Jordan', role: 'member' }, 0.56],
  [{ id: 'luis', name: 'Luis M.', role: 'member' }, 0.52],
  [{ id: 'kelly', name: 'Kelly O.', role: 'member' }, 0.49],
  [{ id: 'sam', name: 'Sam W.', role: 'member' }, 0.54],
  [{ id: 'nina', name: 'Nina P.', role: 'member' }, 0.51],
  [{ id: 'theo', name: 'Theo B.', role: 'member' }, 0.47],
  [{ id: 'gabe', name: 'Gabe L.', role: 'member' }, 0.5],
];
const members = PLAYERS.map(([m]) => m);

const leagues: League[] = [
  {
    id: 'office',
    name: 'Office Sunday Pool',
    inviteCode: 'SUNPL7',
    season: SEASON,
    myRole: 'commissioner', // demo: you run this one, so the commissioner centre is visible
    rules: { ...DEFAULT_RULES },
    memberCount: members.length,
    feeStatus: 'paid',
    duesAmountCents: 2000,
    startWeek: 1,
    endWeek: 18,
    entriesLocked: false,
    entriesCloseWeek: null,
    myName: 'Jordan',
    myAutoPick: 'favorite',
  },
  {
    id: 'family',
    name: "Family Pick'em",
    inviteCode: 'FAMPKM',
    season: SEASON,
    myRole: 'member',
    rules: { ...DEFAULT_RULES, mode: 'su' },
    memberCount: members.length,
    feeStatus: 'paid',
    duesAmountCents: null,
    startWeek: 1,
    endWeek: 18,
    entriesLocked: false,
    entriesCloseWeek: null,
    myName: 'Jordan',
    myAutoPick: 'favorite',
  },
];

// ---------------------------------------------------------------- season

/** Rough team strength in points, plus how much scoring a team brings to the total. */
const RATING: Record<string, number> = {
  KC: 6, BUF: 6, DET: 6, BAL: 5.5, PHI: 5, SF: 4, GB: 3, HOU: 2.5, LAR: 2.5, CIN: 2, MIN: 2, LAC: 2, PIT: 1.5,
  DEN: 1.5, TB: 1, SEA: 1, WAS: 1, MIA: 0, ATL: 0, DAL: 0, JAX: -1, IND: -1, CHI: -1, ARI: -1.5, NO: -2,
  NYJ: -2.5, NE: -3, LV: -3.5, TEN: -4, CLE: -4, NYG: -4.5, CAR: -5,
};
const NAME: Record<string, string> = Object.fromEntries(
  Object.values(TEAMS).map((t) => [t.code, `${t.market} ${t.nickname}`]),
);

/** Kickoff slots as offsets from the Tuesday 12:00 PM ET lock. */
const SLOTS = [
  2 * DAY + 8 * HOUR + 15 * MIN, // Thursday 8:15 PM
  ...Array<number>(9).fill(5 * DAY + 1 * HOUR), // Sunday 1:00 PM
  5 * DAY + 4 * HOUR + 5 * MIN, // Sunday 4:05 PM
  5 * DAY + 4 * HOUR + 5 * MIN,
  5 * DAY + 4 * HOUR + 25 * MIN, // Sunday 4:25 PM
  5 * DAY + 4 * HOUR + 25 * MIN,
  5 * DAY + 8 * HOUR + 20 * MIN, // Sunday night 8:20 PM
  6 * DAY + 8 * HOUR + 15 * MIN, // Monday night 8:15 PM
];

interface Built {
  lock: Date;
  weeks: Map<number, { games: Game[]; lines: LockedLine[]; picks: Pick[]; tiebreak: { gameId: string; guesses: Record<string, number> } }>;
}

let built: Built | null = null;

function american(p: number) {
  const v = Math.min(0.97, p + 0.022);
  const price = v >= 0.5 ? -(100 * v) / (1 - v) : (100 * (1 - v)) / v;
  return Math.round(price / 5) * 5;
}

function build(): Built {
  const lock = startDemoClock();
  const t = now().getTime();
  const r = rng(2026);
  const rating = { ...RATING };
  const offense: Record<string, number> = Object.fromEntries(Object.keys(RATING).map((c) => [c, Math.round(gauss(r) * 3)]));
  const weeks: Built['weeks'] = new Map();
  const met = new Set<string>();

  for (let week = 1; week <= CURRENT_WEEK; week++) {
    const weekLock = lock.getTime() - (CURRENT_WEEK - week) * 7 * DAY;
    // Form drifts week to week so teams get hot and cold.
    for (const c of Object.keys(rating)) rating[c] = rating[c]! + gauss(r) * 0.8;

    const order = Object.keys(RATING).sort(() => r() - 0.5);
    const byes = week >= 6 && week <= 13 ? 4 : 0;
    // Pair teams that haven't met yet, as a real schedule mostly does.
    const pool = order.slice(byes);
    const playing: string[] = [];
    while (pool.length) {
      const a = pool.shift()!;
      let j = pool.findIndex((b) => !met.has(`${a}-${b}`));
      if (j < 0) j = 0;
      const b = pool.splice(j, 1)[0]!;
      met.add(`${a}-${b}`).add(`${b}-${a}`);
      playing.push(a, b);
    }
    const slots = byes ? SLOTS.filter((_, i) => i !== 2 && i !== 3) : SLOTS;
    const games: Game[] = [];
    const lines: LockedLine[] = [];

    for (let i = 0; i < playing.length / 2; i++) {
      const away = playing[2 * i]!;
      const home = playing[2 * i + 1]!;
      const id = `w${week}-${away}-${home}`;
      const kickoff = weekLock + slots[i]!;
      const expected = rating[home]! - rating[away]! + 1.8;
      let spread = half(-(expected + gauss(r)));
      if (Math.abs(Math.abs(spread) - 3) <= 0.5 && r() < 0.55) spread = Math.sign(spread) * 3;
      if (Math.abs(Math.abs(spread) - 7) <= 0.5 && r() < 0.45) spread = Math.sign(spread) * 7;
      const total = half(43.5 + offense[home]! + offense[away]! + gauss(r) * 1.5);
      const p = winProbability({ gameId: id, homeSpread: spread, source: '', capturedAt: '' }).home;
      const line: LockedLine = {
        gameId: id,
        homeSpread: spread,
        moneylineFavorite: spread < 0 ? 'home' : spread > 0 ? 'away' : r() < 0.5 ? 'home' : 'away',
        source: 'draftkings',
        capturedAt: new Date(weekLock).toISOString(),
        total,
        homeMoneyline: american(p),
        awayMoneyline: american(1 - p),
      };
      lines.push(line);

      const margin = expected + gauss(r) * 13;
      const points = Math.max(17, total + gauss(r) * 10);
      let hs = Math.max(0, Math.round((points + margin) / 2));
      let as = Math.max(0, Math.round((points - margin) / 2));
      if (hs === as) {
        if (margin >= 0) hs += 3;
        else as += 3;
      }

      const minutesIn = (t - kickoff) / MIN;
      const game: Game = { id, awayTeam: NAME[away]!, homeTeam: NAME[home]!, kickoff: new Date(kickoff).toISOString(), status: 'scheduled' };
      if (minutesIn >= 195) Object.assign(game, { status: 'final', homeScore: hs, awayScore: as });
      else if (minutesIn >= 0) {
        const share = Math.min(0.85, minutesIn / 190);
        Object.assign(game, { status: 'live', homeScore: Math.round((hs * share) / 3.5) * 3 + (r() < 0.3 ? 7 : 0), awayScore: Math.round((as * share) / 3.5) * 3 });
      }
      games.push(game);
    }

    // Everyone's picks. Better players find the cover more often.
    const picks: Pick[] = [];
    const guesses: Record<string, number> = {};
    const mnf = games[games.length - 1]!;
    for (const [m, skill] of PLAYERS) {
      games.forEach((g, gi) => {
        // You still have a few of this week's later games to pick.
        if (m.id === me.id && week === CURRENT_WEEK && g.status === 'scheduled' && gi % 3 !== 0) return;
        const line = lines[gi]!;
        const cover = coverFor({ ...g, status: 'final', homeScore: g.homeScore ?? 0, awayScore: g.awayScore ?? 0 }, line, DEFAULT_RULES);
        let side: Side;
        if (g.status === 'final' && cover && cover !== 'push') side = r() < skill ? cover : cover === 'home' ? 'away' : 'home';
        else side = r() < 0.56 ? favoriteSide(line) : favoriteSide(line) === 'home' ? 'away' : 'home';
        picks.push({ userId: m.id, gameId: g.id, side });
      });
      guesses[m.id] = Math.round((lines[lines.length - 1]!.total ?? 44) + gauss(r) * 6);
    }
    weeks.set(week, { games, lines, picks, tiebreak: { gameId: mnf.id, guesses } });
  }
  return { lock, weeks };
}

const data = () => (built ??= build());

function weekData(week: number): WeekData {
  const d = data();
  const w = d.weeks.get(week)!;
  const t = now().getTime();
  // Others' picks are only visible once a game kicks off, as row-level security does live.
  const kicked = new Set(w.games.filter((g) => Date.parse(g.kickoff) <= t).map((g) => g.id));
  const lock = new Date(d.lock.getTime() - (CURRENT_WEEK - week) * 7 * DAY).toISOString();
  return {
    season: SEASON,
    week,
    linesLockAt: lock,
    linesLockedAt: lock,
    games: w.games,
    lines: w.lines,
    picks: w.picks.filter((p) => p.userId === me.id || kicked.has(p.gameId)),
    members,
    tiebreak: w.tiebreak,
  };
}

// ---------------------------------------------------------------- commissioner

const dues: Record<string, { paid: boolean; note: string | null }> = {
  dana: { paid: true, note: 'Commissioner' },
  priya: { paid: true, note: 'Venmo · Aug 21' },
  marcus: { paid: true, note: 'Cash · Aug 24' },
  me: { paid: false, note: null },
  luis: { paid: true, note: 'Zelle · Sep 2' },
  kelly: { paid: false, note: null },
  sam: { paid: true, note: 'Venmo · Aug 30' },
  nina: { paid: true, note: 'Cash · Sep 4' },
  theo: { paid: false, note: null },
  gabe: { paid: true, note: 'Zelle · Sep 6' },
};
const sent = () => new Date(now().getTime() - 6 * DAY).toISOString();
const invites: Invite[] = [
  { id: 'i1', email: 'mike.h@example.com', firstName: 'Mike', status: 'opened', sentAt: sent() },
  { id: 'i2', email: 'tara.s@example.com', firstName: null, status: 'sent', sentAt: sent() },
  { id: 'i3', email: 'ben.k@example.com', firstName: null, status: 'signed_up', sentAt: sent() },
  { id: 'i4', email: 'old.addr@example.com', firstName: null, status: 'bounced', sentAt: sent() },
];

const people: Person[] = members
  .filter((m) => m.id !== me.id)
  .map((m, i) => ({ id: m.id, name: m.name, username: m.name.split(' ')[0]!.toLowerCase(), following: i < 4 }));

const wait = () => new Promise((res) => setTimeout(res, 80));

export const demoApi: Api = {
  demo: true,
  async me() {
    return me;
  },
  async signUp() {},
  async usernameAvailable(u) {
    return u.toLowerCase() !== me.username;
  },
  async updateProfile(p) {
    Object.assign(me, { ...p, name: `${p.firstName} ${p.lastName}` });
  },
  async signIn() {},
  async signOut() {},
  async leagues() {
    await wait();
    data();
    return leagues;
  },
  async weeks() {
    const d = data();
    return [...d.weeks.entries()].map(([week, w]) => ({ week, firstKickoff: w.games[0]!.kickoff }));
  },
  async week(_leagueId, week = CURRENT_WEEK) {
    await wait();
    return weekData(week);
  },
  async seasonWeeks() {
    await wait();
    return Array.from({ length: CURRENT_WEEK - 1 }, (_, i) => weekData(i + 1));
  },
  async story(leagueId, kind, week) {
    const weeks = Array.from({ length: CURRENT_WEEK }, (_, i) => weekData(i + 1));
    const rules = leagues.find((l) => l.id === leagueId)?.rules ?? leagues[0]!.rules;
    return localStory(weeks, rules, kind, week);
  },
  async submitPicks(_l, _s, week, picks, tiebreak) {
    const w = data().weeks.get(week)!;
    for (const [gameId, side] of Object.entries(picks)) {
      const i = w.picks.findIndex((p) => p.userId === me.id && p.gameId === gameId);
      if (i >= 0) w.picks[i] = { ...w.picks[i]!, side };
      else w.picks.push({ userId: me.id, gameId, side });
    }
    if (tiebreak != null) w.tiebreak.guesses[me.id] = tiebreak;
  },
  async createLeague(input) {
    const l: League = {
      id: `l${leagues.length + 1}`,
      name: input.name,
      inviteCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
      season: SEASON,
      myRole: 'commissioner',
      rules: input.rules,
      memberCount: 1,
      feeStatus: 'unpaid',
      duesAmountCents: input.duesAmountCents,
      startWeek: 1,
      endWeek: 18,
      entriesLocked: false,
      entriesCloseWeek: null,
      myName: null,
      myAutoPick: null,
    };
    leagues.push(l);
    return l;
  },
  async joinLeague() {
    return 'office';
  },
  async setEntry(leagueId, name, autoPick) {
    const l = leagues.find((x) => x.id === leagueId);
    if (l) Object.assign(l, { myName: name.trim(), myAutoPick: autoPick });
  },
  async updateLeague(leagueId, st) {
    const l = leagues.find((x) => x.id === leagueId);
    if (l) Object.assign(l, st);
  },
  async deleteLeague(leagueId) {
    const i = leagues.findIndex((x) => x.id === leagueId);
    if (i >= 0) leagues.splice(i, 1);
  },
  async joinRequests() {
    return [{ userId: 'ava', name: 'Ava Chen', username: 'avac', createdAt: now().toISOString() }];
  },
  async decideJoinRequest() {},
  async searchPeople(q) {
    const t = q.toLowerCase();
    return people.filter((p) => p.name.toLowerCase().includes(t) || p.username?.includes(t));
  },
  async following() {
    return people.filter((p) => p.following);
  },
  async follow(userId, on) {
    const p = people.find((x) => x.id === userId);
    if (p) p.following = on;
  },
  async person(userId) {
    return people.find((p) => p.id === userId) ?? null;
  },
  async personLeagues() {
    return [{ id: 'office', name: 'Office Sunday Pool', season: SEASON, mode: 'ats', memberCount: members.length, commissioner: 'Dana R.', myStatus: 'member', open: true }];
  },
  async followLeague() {},
  async requestJoin() {},
  async dues() {
    await wait();
    return members.map<DuesRow>((m) => ({ userId: m.id, name: m.name, ...dues[m.id]! }));
  },
  async setDues(_l, userId, paid, note) {
    dues[userId] = { paid, note: paid ? (note ?? 'Marked today') : null };
  },
  async invites() {
    await wait();
    return invites;
  },
  async addInvites(_l, rows) {
    rows.forEach((row, i) =>
      invites.unshift({ id: `n${Date.now()}${i}`, email: row.email, firstName: row.firstName ?? null, status: 'queued', sentAt: null }),
    );
    return rows.length;
  },
  async inviteUsers(_leagueId, userIds) {
    return userIds.length;
  },
  async pendingUserInvites() {
    return [];
  },
  async myUserInvites() {
    return [];
  },
  async answerUserInvite() {},
  async sendInvites() {
    let n = 0;
    invites.forEach((i) => {
      if (i.status === 'queued') {
        i.status = 'sent';
        i.sentAt = now().toISOString();
        n++;
      }
    });
    return n;
  },
};
