// Sample data so the app runs before Supabase is connected. Nothing here is real.
import { DEFAULT_RULES, lineLockTime, type Game, type LockedLine, type Pick } from '@pickpool/engine';

import type { Api, DuesRow, Invite, League, Me, Member, WeekData } from './model';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const t0 = Date.now();
const at = (ms: number) => new Date(t0 + ms).toISOString();
// This week's lines locked at the most recent Tuesday noon ET, as in the real app.
const lockedAt = lineLockTime(new Date(t0)).getTime() - t0;

const me: Me = { id: 'me', name: 'Jordan' };
const members: Member[] = [
  { id: 'dana', name: 'Dana R.', role: 'commissioner' },
  { id: 'priya', name: 'Priya K.', role: 'co_commissioner' },
  { id: 'marcus', name: 'Marcus T.', role: 'member' },
  { id: 'me', name: 'Jordan', role: 'member' },
  { id: 'luis', name: 'Luis M.', role: 'member' },
  { id: 'kelly', name: 'Kelly O.', role: 'member' },
];

const leagues: League[] = [
  {
    id: 'office',
    name: 'Office Sunday Pool',
    inviteCode: 'SUNPL7',
    season: 2026,
    myRole: 'commissioner', // demo: you run this one, so the commissioner centre is visible
    rules: { ...DEFAULT_RULES },
    memberCount: members.length,
    feeStatus: 'paid',
    duesAmountCents: 2000,
  },
  {
    id: 'family',
    name: "Family Pick'em",
    inviteCode: 'FAMPKM',
    season: 2026,
    myRole: 'member',
    rules: { ...DEFAULT_RULES, mode: 'su' },
    memberCount: 8,
    feeStatus: 'paid',
    duesAmountCents: null,
  },
];

// [away, home, home spread as Caesars posted it, kickoff offset, final score home-away or null]
const slate: [string, string, number, number, [number, number] | null][] = [
  ['Los Angeles Rams', 'Seattle Seahawks', -2.5, -3 * DAY, [24, 20]],
  ['Cleveland Browns', 'Chicago Bears', -6.5, -1 * DAY, [27, 17]],
  ['Baltimore Ravens', 'Cincinnati Bengals', 2.5, -1 * DAY, [20, 23]],
  ['New York Jets', 'Jacksonville Jaguars', -3, -1 * DAY, [23, 20]],
  ['Green Bay Packers', 'Denver Broncos', -1.5, -1 * HOUR, null],
  ['Kansas City Chiefs', 'Los Angeles Chargers', 3, 2 * HOUR, null],
  ['Tennessee Titans', 'Indianapolis Colts', -4, 1 * DAY, null],
  ['Philadelphia Eagles', 'Washington Commanders', 4.5, 1 * DAY + 4 * HOUR, null],
];

const games: Game[] = slate.map(([away, home, , off, score], i) => ({
  id: `g${i + 1}`,
  awayTeam: away,
  homeTeam: home,
  kickoff: at(off),
  status: score ? 'final' : off < 0 ? 'live' : 'scheduled',
  homeScore: score ? score[0] : off < 0 ? 10 : undefined,
  awayScore: score ? score[1] : off < 0 ? 7 : undefined,
}));
const lines: LockedLine[] = slate.map(([, , spread], i) => ({
  gameId: `g${i + 1}`,
  homeSpread: spread,
  moneylineFavorite: spread <= 0 ? 'home' : 'away',
  source: 'williamhill_us',
  capturedAt: at(-5 * DAY),
}));

// Everyone's picks; others' are only shown once a game has kicked off (as row-level security does).
const allPicks: Pick[] = [];
const sides = ['home', 'away'] as const;
members.forEach((m, mi) =>
  games.forEach((g, gi) => {
    if (m.id === 'me' && gi >= 5) return; // you still have games to pick
    allPicks.push({ userId: m.id, gameId: g.id, side: sides[(mi * 3 + gi * (mi + 1)) % 2] });
  }),
);
const guesses: Record<string, number> = { dana: 41, priya: 47, marcus: 44, me: 45, luis: 38, kelly: 50 };

const dues: Record<string, { paid: boolean; note: string | null }> = {
  dana: { paid: true, note: 'Commissioner' },
  priya: { paid: true, note: 'Venmo · Aug 21' },
  marcus: { paid: true, note: 'Cash · Aug 24' },
  me: { paid: false, note: null },
  luis: { paid: true, note: 'Zelle · Sep 2' },
  kelly: { paid: false, note: null },
};
const invites: Invite[] = [
  { id: 'i1', email: 'mike.h@example.com', firstName: 'Mike', status: 'opened', sentAt: at(-6 * DAY) },
  { id: 'i2', email: 'tara.s@example.com', firstName: null, status: 'sent', sentAt: at(-6 * DAY) },
  { id: 'i3', email: 'ben.k@example.com', firstName: null, status: 'signed_up', sentAt: at(-6 * DAY) },
  { id: 'i4', email: 'old.addr@example.com', firstName: null, status: 'bounced', sentAt: at(-6 * DAY) },
];

const wait = () => new Promise((r) => setTimeout(r, 120));

/** A finished earlier week, generated so season standings have something to add up. */
function pastWeek(week: number): WeekData {
  const g = games.map((x, i) => ({
    ...x,
    id: `w${week}-${x.id}`,
    status: 'final' as const,
    homeScore: 17 + ((week * 7 + i * 5) % 17),
    awayScore: 14 + ((week * 5 + i * 3) % 19),
  }));
  return {
    season: 2026,
    week,
    linesLockAt: at(lockedAt - (15 - week) * 7 * DAY),
    linesLockedAt: at(lockedAt - (15 - week) * 7 * DAY),
    games: g,
    lines: lines.map((l) => ({ ...l, gameId: `w${week}-${l.gameId}` })),
    picks: members.flatMap((m, mi) => g.map((x, gi) => ({ userId: m.id, gameId: x.id, side: sides[(mi + gi * week) % 2] }))),
    members,
    tiebreak: null,
  };
}

export const demoApi: Api = {
  demo: true,
  async me() {
    return me;
  },
  async signUp() {},
  async signIn() {},
  async signOut() {},
  async leagues() {
    await wait();
    return leagues;
  },
  async week(leagueId) {
    await wait();
    const league = leagues.find((l) => l.id === leagueId) ?? leagues[0]!;
    const now = Date.now();
    const visible = allPicks.filter((p) => p.userId === me.id || Date.parse(games.find((g) => g.id === p.gameId)!.kickoff) <= now);
    return {
      season: league.season,
      week: 15,
      linesLockAt: at(lockedAt),
      linesLockedAt: at(lockedAt),
      games,
      lines,
      picks: visible,
      members,
      tiebreak: { gameId: 'g8', guesses },
    };
  },
  async seasonWeeks() {
    await wait();
    return Array.from({ length: 14 }, (_, i) => pastWeek(i + 1));
  },
  async savePick(_leagueId, gameId, side) {
    const i = allPicks.findIndex((p) => p.userId === me.id && p.gameId === gameId);
    if (i >= 0) allPicks[i] = { ...allPicks[i]!, side };
    else allPicks.push({ userId: me.id, gameId, side });
  },
  async saveTiebreak(_l, _s, _w, total) {
    guesses.me = total;
  },
  async createLeague(input) {
    const l: League = {
      id: `l${leagues.length + 1}`,
      name: input.name,
      inviteCode: Math.random().toString(36).slice(2, 8).toUpperCase(),
      season: 2026,
      myRole: 'commissioner',
      rules: input.rules,
      memberCount: 1,
      feeStatus: 'unpaid',
      duesAmountCents: null,
    };
    leagues.push(l);
    return l;
  },
  async joinLeague() {
    return 'office';
  },
  async updateRules(leagueId, rules) {
    const l = leagues.find((x) => x.id === leagueId);
    if (l) l.rules = { ...l.rules, ...rules };
  },
  async dues() {
    await wait();
    return members.map<DuesRow>((m) => ({ userId: m.id, name: m.name, ...dues[m.id]! }));
  },
  async setDues(_l, userId, paid, note) {
    dues[userId] = { paid, note: paid ? note ?? 'Marked today' : null };
  },
  async invites() {
    await wait();
    return invites;
  },
  async addInvites(_l, rows) {
    rows.forEach((r, i) =>
      invites.unshift({ id: `n${Date.now()}${i}`, email: r.email, firstName: r.firstName ?? null, status: 'queued', sentAt: null }),
    );
    return rows.length;
  },
  async sendInvites() {
    let n = 0;
    invites.forEach((i) => {
      if (i.status === 'queued') {
        i.status = 'sent';
        i.sentAt = new Date().toISOString();
        n++;
      }
    });
    return n;
  },
};
