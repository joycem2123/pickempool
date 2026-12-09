import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  type Game,
  type LeagueRules,
  type LockedLine,
  type Pick,
  isPickLocked,
  isPickPublic,
  revealTime,
  sundayReveal,
  seasonStandings,
  tiebreakGame,
  weeklyStandings,
} from '../src/index.ts';

const rules = (r: Partial<LeagueRules> = {}): LeagueRules => ({ ...DEFAULT_RULES, ...r });
const line = (gameId: string, homeSpread: number): LockedLine => ({ gameId, homeSpread, source: 'draftkings', capturedAt: '' });
// Thu Dec 10 8:15 PM ET, Sun Dec 13 1:00 PM and 4:25 PM ET, Mon Dec 14 8:15 PM ET
const g = (id: string, kickoff: string, home: number, away: number): Game => ({
  id, homeTeam: 'H', awayTeam: 'A', kickoff, status: 'final', homeScore: home, awayScore: away,
});
const thu = g('thu', '2026-12-11T01:15:00Z', 20, 10); // home covers -3.5
const sun1 = g('sun1', '2026-12-13T18:00:00Z', 20, 10);
const sun2 = g('sun2', '2026-12-13T21:25:00Z', 10, 20); // away covers
const mon = g('mon', '2026-12-15T01:15:00Z', 24, 20); // total 44, home covers -3.5
const games = [thu, sun1, sun2, mon];
const lines = games.map((x) => line(x.id, -3));

describe('pick deadline', () => {
  const sched = (x: Game): Game => ({ ...x, status: 'scheduled' });
  const week = games.map(sched);
  const fri = new Date('2026-12-12T12:00:00Z');
  const sunAfternoon = new Date('2026-12-13T19:00:00Z');
  it('Sunday deadline: Thursday locks at its kickoff, everything else at the first Sunday kickoff', () => {
    expect(isPickLocked(week[0]!, week, { pickLock: 'sunday' }, new Date('2026-12-11T02:00:00Z'))).toBe(true);
    expect(isPickLocked(week[2]!, week, { pickLock: 'sunday' }, fri)).toBe(false);
    expect(isPickLocked(week[2]!, week, { pickLock: 'sunday' }, sunAfternoon)).toBe(true);
    expect(isPickLocked(week[3]!, week, { pickLock: 'sunday' }, sunAfternoon)).toBe(true);
    expect(isPickLocked(week[3]!, week, { pickLock: 'kickoff' }, new Date('2026-12-13T17:30:00Z'))).toBe(false);
  });
  it('every Sunday and Monday pick goes public, and locks, at 1:00 PM ET Sunday', () => {
    const noon = new Date('2026-12-13T17:00:00Z');
    const onePm = new Date('2026-12-13T18:00:00Z');
    expect(new Date(revealTime(week[3]!, week)).toISOString()).toBe('2026-12-13T18:00:00.000Z');
    expect(isPickPublic(week[0]!, week, new Date('2026-12-11T01:15:00Z'))).toBe(true);
    expect(isPickPublic(week[3]!, week, noon)).toBe(false);
    expect(isPickPublic(week[3]!, week, onePm)).toBe(true);
    expect(isPickLocked(week[3]!, week, { pickLock: 'kickoff' }, onePm)).toBe(true);
    expect(sundayReveal(week)).toBe(onePm.getTime());
    // A London morning game shows at its own kickoff.
    const london = { ...week[1]!, id: 'ldn', kickoff: '2026-12-13T14:30:00Z' };
    expect(revealTime(london, [...week, london])).toBe(Date.parse(london.kickoff));
  });
  it('the tiebreaker game is the last game of the week (Monday night)', () => {
    expect(tiebreakGame(games)?.id).toBe('mon');
  });
});

describe('autopick', () => {
  it('fills in every missed game, Thursday included', () => {
    const [row] = weeklyStandings({ memberIds: ['u'], games, lines, picks: [], rules: rules({ missedPick: 'home' }) });
    expect(row!.picks.find((p) => p.gameId === 'thu')).toMatchObject({ autoPicked: true, result: 'win' });
    expect(row!.autoPicks).toBe(3); // the Thursday autopick doesn't count toward the autopick count
    expect(row!.wins).toBe(3); // thu, sun1 and mon: home covered
  });
  it("uses each member's own choice: home and away mirror each other", () => {
    const rows = weeklyStandings({ memberIds: ['h', 'a'], games, lines, picks: [], rules: rules(), autoPicks: { h: 'home', a: 'away' } });
    const h = rows.find((r) => r.userId === 'h')!;
    const a = rows.find((r) => r.userId === 'a')!;
    expect(h.autoPicks).toBe(3);
    expect(a.autoPicks).toBe(3);
    // Every game goes to one of them (no pushes), Thursday included.
    expect(h.wins + a.wins).toBe(4);
    expect(h.picks.find((p) => p.gameId === 'thu')).toMatchObject({ autoPicked: true, result: 'win' });
  });
  it('favorite and underdog take opposite sides', () => {
    const rows = weeklyStandings({ memberIds: ['f', 'd'], games, lines, picks: [], rules: rules(), autoPicks: { f: 'favorite', d: 'underdog' } });
    const f = rows.find((r) => r.userId === 'f')!;
    const d = rows.find((r) => r.userId === 'd')!;
    for (const p of f.picks.filter((x) => x.autoPicked)) {
      expect(d.picks.find((x) => x.gameId === p.gameId)!.side).not.toBe(p.side);
    }
  });
  it('random: a fixed coin flip per player and game, the same every time', () => {
    const run = () => weeklyStandings({ memberIds: ['r1', 'r2', 'r3'], games, lines, picks: [], rules: rules(), autoPicks: { r1: 'random', r2: 'random', r3: 'random' } });
    const sides = (rows: ReturnType<typeof run>) => rows.map((r) => r.picks.map((p) => p.side).join()).sort();
    expect(sides(run())).toEqual(sides(run()));
    expect(run().every((r) => r.picks.every((p) => p.autoPicked && (p.side === 'home' || p.side === 'away')))).toBe(true);
  });
  it('random is flipped separately for each player', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `player-${i}`);
    const rows = weeklyStandings({ memberIds: ids, games, lines, picks: [], rules: rules(), autoPicks: Object.fromEntries(ids.map((id) => [id, 'random' as const])) });
    for (const g of games) {
      const sides = new Set(rows.map((r) => r.picks.find((p) => p.gameId === g.id)!.side));
      expect(sides.size).toBe(2); // some players got home, others away
    }
  });
  it('autopick off: every missed game is a loss', () => {
    const [row] = weeklyStandings({ memberIds: ['u'], games, lines, picks: [], rules: rules() });
    expect(row).toMatchObject({ autoPicks: 0, losses: 4, points: 0 });
  });
});

describe('weekly tiebreakers', () => {
  // a and b both go 3-1; a's 3 wins include two autopicks.
  const picks: Pick[] = [
    { userId: 'a', gameId: 'thu', side: 'home' },
    { userId: 'b', gameId: 'thu', side: 'home' },
    { userId: 'b', gameId: 'sun1', side: 'home' },
    { userId: 'b', gameId: 'sun2', side: 'home' },
    { userId: 'b', gameId: 'mon', side: 'home' },
  ];
  const base = { memberIds: ['a', 'b'], games, lines, picks, rules: rules({ missedPick: 'home' }) };
  it('fewest auto picks breaks a tie in points', () => {
    const rows = weeklyStandings({ ...base, rules: rules({ missedPick: 'home', weeklyTiebreakers: ['fewest_autopicks'] }) });
    expect(rows.map((r) => [r.userId, r.points, r.autoPicks, r.rankLabel])).toEqual([
      ['b', 3, 0, '1'],
      ['a', 3, 3, '2'],
    ]);
  });
  it('tiebreaker total comes first when it is first in the list', () => {
    const rows = weeklyStandings({
      ...base,
      tiebreak: { gameId: 'mon', guesses: { a: 44, b: 30 } },
      rules: rules({ missedPick: 'home', weeklyTiebreakers: ['tiebreak_total', 'fewest_autopicks'] }),
    });
    expect(rows.map((r) => [r.userId, r.rankLabel])).toEqual([
      ['a', '1'],
      ['b', '2'],
    ]);
  });
});

describe('season scoring', () => {
  const row = (userId: string, points: number, rank = 1) => ({
    userId, rank, rankLabel: String(rank), wins: points, losses: 0, pushes: 0, pending: 0, points,
    autoPicks: 0, tiebreakDistance: null, tiebreakPickWon: null, picks: [],
  });
  const weeks = [
    { week: 1, rows: [row('a', 10, 1), row('b', 5, 2)] },
    { week: 2, rows: [row('a', 2, 2), row('b', 8, 1)] },
  ];
  it('weighted weeks multiply that week’s points', () => {
    const s = seasonStandings(weeks, { weekWeights: { '2': 2 } });
    expect(s.map((r) => [r.userId, r.points])).toEqual([
      ['b', 21],
      ['a', 14],
    ]);
  });
  it('drop worst week removes each member’s lowest week', () => {
    const s = seasonStandings(weeks, { dropWorst: 1 });
    expect(s.map((r) => [r.userId, r.points, r.dropped])).toEqual([
      ['a', 10, [2]],
      ['b', 8, [1]],
    ]);
  });
});
