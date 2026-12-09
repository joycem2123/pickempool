import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  type Game,
  type LeagueRules,
  type LockedLine,
  type Pick,
  coverFor,
  formatSpread,
  gradePick,
  isPickLocked,
  leagueSpread,
  lineLockTime,
  seasonStandings,
  selectLockedLine,
  weeklyStandings,
  whatIf,
} from '../src/index.ts';

const line = (gameId: string, homeSpread: number, extra: Partial<LockedLine> = {}): LockedLine => ({
  gameId,
  homeSpread,
  source: 'williamhill_us',
  capturedAt: '2026-12-08T17:00:00Z',
  ...extra,
});
const final = (id: string, home: number, away: number): Game => ({
  id,
  homeTeam: 'H',
  awayTeam: 'A',
  kickoff: '2026-12-13T18:00:00Z',
  status: 'final',
  homeScore: home,
  awayScore: away,
});
const rules = (r: Partial<LeagueRules> = {}): LeagueRules => ({ ...DEFAULT_RULES, ...r });
const pushRules = rules({ noPush: false });

describe('leagueSpread (no-push half point)', () => {
  it('leaves half-point lines alone', () => {
    expect(leagueSpread(line('g', -3.5), rules())).toBe(-3.5);
    expect(leagueSpread(line('g', 6.5), rules())).toBe(6.5);
  });
  it('gives the underdog the half point by default', () => {
    expect(leagueSpread(line('g', -3), rules())).toBe(-3.5); // home favored by 3 → away +3.5
    expect(leagueSpread(line('g', 3), rules())).toBe(3.5); // home dog +3 → +3.5
    expect(leagueSpread(line('g', -7), rules())).toBe(-7.5);
  });
  it('can give the favorite the half point instead', () => {
    expect(leagueSpread(line('g', -3), rules({ halfPointTo: 'favorite' }))).toBe(-2.5);
    expect(leagueSpread(line('g', 3), rules({ halfPointTo: 'favorite' }))).toBe(2.5);
  });
  it('turns a pick\'em into ±0.5 using the moneyline favorite', () => {
    expect(leagueSpread(line('g', 0, { moneylineFavorite: 'home' }), rules())).toBe(-0.5);
    expect(leagueSpread(line('g', 0, { moneylineFavorite: 'away' }), rules())).toBe(0.5);
    expect(leagueSpread(line('g', 0, { moneylineFavorite: 'away' }), rules({ halfPointTo: 'favorite' }))).toBe(-0.5);
  });
  it('keeps whole numbers when pushes are allowed', () => {
    expect(leagueSpread(line('g', -3), pushRules)).toBe(-3);
  });
  it('formats spreads', () => {
    expect([formatSpread(-3.5), formatSpread(3), formatSpread(0)]).toEqual(['-3.5', '+3', 'PK']);
  });
});

describe('grading', () => {
  it('a 3-point home win on -3 is a push normally, but never in a no-push league', () => {
    const g = final('g', 24, 21);
    const l = line('g', -3);
    expect(coverFor(g, l, pushRules)).toBe('push');
    expect(coverFor(g, l, rules())).toBe('away'); // -3.5: home didn't cover
    expect(coverFor(g, l, rules({ halfPointTo: 'favorite' }))).toBe('home'); // -2.5: home covered
  });
  it('no-push leagues never produce a push on any whole-number line', () => {
    for (let spread = -14; spread <= 14; spread++) {
      for (let margin = -20; margin <= 20; margin++) {
        const g = final('g', 20 + Math.max(margin, 0), 20 + Math.max(-margin, 0));
        expect(coverFor(g, line('g', spread, { moneylineFavorite: 'home' }), rules())).not.toBe('push');
      }
    }
  });
  it('scores wins, losses and pushes', () => {
    const g = final('g', 24, 21);
    const l = line('g', -3);
    const p = (side: 'home' | 'away'): Pick => ({ userId: 'u', gameId: 'g', side });
    expect(gradePick(g, l, p('away'), rules())).toMatchObject({ result: 'win', points: 1 });
    expect(gradePick(g, l, p('home'), rules())).toMatchObject({ result: 'loss', points: 0 });
    expect(gradePick(g, l, p('home'), pushRules)).toMatchObject({ result: 'push', points: 0.5 });
  });
  it('straight-up ignores the spread', () => {
    const g = final('g', 24, 21);
    expect(gradePick(g, line('g', -7), { userId: 'u', gameId: 'g', side: 'home' }, rules({ mode: 'su' }))).toMatchObject({ result: 'win' });
  });
  it('handles missed picks per league setting', () => {
    const g = final('g', 30, 20);
    const l = line('g', -3);
    expect(gradePick(g, l, undefined, rules())).toMatchObject({ result: 'loss', side: null });
    expect(gradePick(g, l, undefined, rules({ missedPick: 'favorite' }))).toMatchObject({ result: 'win', side: 'home', autoPicked: true });
  });
  it('is pending until final', () => {
    const g: Game = { ...final('g', 7, 0), status: 'live' };
    expect(gradePick(g, line('g', -3), { userId: 'u', gameId: 'g', side: 'home' }, rules()).result).toBe('pending');
  });
});

describe('standings', () => {
  const games = [final('g1', 27, 20), final('g2', 17, 24), final('g3', 21, 20)];
  const lines = [line('g1', -3), line('g2', 2.5), line('g3', -1)];
  // League lines (no-push): g1 -3.5 home covers (+7); g2 +2.5 away covers; g3 -1.5 away covers.
  const picks: Pick[] = [
    { userId: 'a', gameId: 'g1', side: 'home' },
    { userId: 'a', gameId: 'g2', side: 'away' },
    { userId: 'a', gameId: 'g3', side: 'home' },
    { userId: 'b', gameId: 'g1', side: 'home' },
    { userId: 'b', gameId: 'g2', side: 'away' },
    { userId: 'b', gameId: 'g3', side: 'away' },
    { userId: 'c', gameId: 'g1', side: 'away' },
    { userId: 'c', gameId: 'g2', side: 'away' },
    { userId: 'c', gameId: 'g3', side: 'away' },
  ];
  const week = weeklyStandings({ memberIds: ['a', 'b', 'c'], games, lines, picks, rules: rules() });

  it('ranks by points', () => {
    expect(week.map((r) => [r.userId, r.points, r.rankLabel])).toEqual([
      ['b', 3, '1'],
      ['a', 2, 'T2'],
      ['c', 2, 'T2'],
    ]);
  });

  it('breaks ties with the closest total', () => {
    const tied = weeklyStandings({
      memberIds: ['a', 'c'],
      games,
      lines,
      picks,
      rules: rules(),
      tiebreak: { gameId: 'g3', guesses: { a: 44, c: 40 } }, // actual 41
    });
    expect(tied.map((r) => [r.userId, r.rankLabel])).toEqual([
      ['c', '1'],
      ['a', '2'],
    ]);
  });

  it('builds season standings with weeks won and points back', () => {
    const season = seasonStandings([week, week]);
    expect(season[0]).toMatchObject({ userId: 'b', points: 6, weeksWon: 2, back: 0 });
    expect(season[1]).toMatchObject({ points: 4, back: 2 });
  });
});

describe('what-if', () => {
  const games: Game[] = [
    final('g1', 20, 10),
    { id: 'g2', homeTeam: 'H', awayTeam: 'A', kickoff: '2026-12-14T01:20:00Z', status: 'scheduled' },
    { id: 'g3', homeTeam: 'H', awayTeam: 'A', kickoff: '2026-12-15T01:15:00Z', status: 'scheduled' },
  ];
  const lines = [line('g1', -3), line('g2', 3), line('g3', 4.5)];
  const picks: Pick[] = [
    { userId: 'me', gameId: 'g1', side: 'away' },
    { userId: 'me', gameId: 'g2', side: 'home' },
    { userId: 'me', gameId: 'g3', side: 'home' },
    { userId: 'rival', gameId: 'g1', side: 'home' },
    { userId: 'rival', gameId: 'g2', side: 'away' },
    { userId: 'rival', gameId: 'g3', side: 'away' },
  ];
  const input = { memberIds: ['me', 'rival'], games, lines, picks, rules: rules() };

  it('counts the outcomes where each member finishes first', () => {
    const r = whatIf(input, {});
    expect(r.outcomes).toBe(4);
    // rival is up 1-0 after g1; me finishes first only if both remaining games go my way
    expect(r.firstPlaceOutcomes).toEqual({ me: 1, rival: 3 });
  });

  it('applies a scenario to the standings', () => {
    const r = whatIf(input, { g2: 'home', g3: 'home' });
    expect(r.outcomes).toBe(1);
    expect(r.standings.map((s) => [s.userId, s.points, s.rankLabel])).toEqual([
      ['me', 2, '1'],
      ['rival', 1, '2'],
    ]);
  });
});

describe('locks', () => {
  it('locks lines the Tuesday at noon ET before a Thursday opener (standard time)', () => {
    // Thu Dec 10 2026 8:15 PM ET = Fri 01:15 UTC
    expect(lineLockTime(new Date('2026-12-11T01:15:00Z')).toISOString()).toBe('2026-12-08T17:00:00.000Z');
  });
  it('uses daylight time in September', () => {
    // Thu Sep 10 2026 8:20 PM EDT
    expect(lineLockTime(new Date('2026-09-11T00:20:00Z')).toISOString()).toBe('2026-09-08T16:00:00.000Z');
  });
  it('locks a pick at kickoff, or at the first game of the week', () => {
    const thu: Game = { id: 't', homeTeam: 'H', awayTeam: 'A', kickoff: '2026-12-11T01:15:00Z', status: 'scheduled' };
    const sun: Game = { ...thu, id: 's', kickoff: '2026-12-13T18:00:00Z' };
    const fri = new Date('2026-12-12T12:00:00Z');
    expect(isPickLocked(sun, [thu, sun], { pickLock: 'kickoff' }, fri)).toBe(false);
    expect(isPickLocked(sun, [thu, sun], { pickLock: 'first-game' }, fri)).toBe(true);
  });
});

describe('The Odds API line selection', () => {
  const event = {
    id: 'evt1',
    commence_time: '2026-12-13T18:00:00Z',
    home_team: 'Jacksonville Jaguars',
    away_team: 'New York Jets',
    bookmakers: [
      {
        key: 'draftkings',
        title: 'DraftKings',
        last_update: '',
        markets: [{ key: 'spreads', outcomes: [{ name: 'Jacksonville Jaguars', price: 1.91, point: -2.5 }, { name: 'New York Jets', price: 1.91, point: 2.5 }] }],
      },
      {
        key: 'williamhill_us',
        title: 'Caesars',
        last_update: '',
        markets: [
          { key: 'spreads', outcomes: [{ name: 'Jacksonville Jaguars', price: 1.91, point: -3 }, { name: 'New York Jets', price: 1.91, point: 3 }] },
          { key: 'h2h', outcomes: [{ name: 'Jacksonville Jaguars', price: -155 }, { name: 'New York Jets', price: 130 }] },
          { key: 'totals', outcomes: [{ name: 'Over', price: -110, point: 41.5 }, { name: 'Under', price: -110, point: 41.5 }] },
        ],
      },
    ],
  };
  const at = new Date('2026-12-08T17:00:00Z');
  it('prefers Caesars', () => {
    expect(selectLockedLine(event, at)).toMatchObject({
      homeSpread: -3,
      source: 'williamhill_us',
      moneylineFavorite: 'home',
      total: 41.5,
      homeMoneyline: -155,
      awayMoneyline: 130,
    });
  });
  it('falls back to DraftKings when Caesars has no line', () => {
    const noCaesars = { ...event, bookmakers: event.bookmakers.filter((b) => b.key !== 'williamhill_us') };
    expect(selectLockedLine(noCaesars, at)).toMatchObject({ homeSpread: -2.5, source: 'draftkings' });
  });
  it('returns null when no book has posted', () => {
    expect(selectLockedLine({ ...event, bookmakers: [] }, at)).toBeNull();
  });
});

describe('schedule and scores helpers', () => {
  it('numbers weeks Tuesday to Monday, Eastern time', async () => {
    const { nflWeekFor } = await import('../src/index.ts');
    const w1 = '2026-09-08';
    expect(nflWeekFor(new Date('2026-09-11T00:20:00Z'), w1)).toBe(1); // Thu opener
    expect(nflWeekFor(new Date('2026-09-15T00:15:00Z'), w1)).toBe(1); // Monday night (still Monday ET)
    expect(nflWeekFor(new Date('2026-09-17T00:15:00Z'), w1)).toBe(2); // next Thursday
    expect(nflWeekFor(new Date('2026-12-11T01:15:00Z'), w1)).toBe(14);
  });
  it('reads live and final scores', async () => {
    const { gameUpdateFromScore } = await import('../src/index.ts');
    const base = { id: 'e', commence_time: '2026-12-13T18:00:00Z', home_team: 'H', away_team: 'A' };
    const now = new Date('2026-12-13T19:00:00Z');
    expect(gameUpdateFromScore({ ...base, completed: false, scores: null }, new Date('2026-12-13T12:00:00Z'))).toMatchObject({ status: 'scheduled' });
    expect(gameUpdateFromScore({ ...base, completed: false, scores: [{ name: 'H', score: '7' }, { name: 'A', score: '3' }] }, now)).toEqual({ id: 'e', status: 'live', homeScore: 7, awayScore: 3 });
    expect(gameUpdateFromScore({ ...base, completed: true, scores: [{ name: 'H', score: '24' }, { name: 'A', score: '21' }] }, now)).toMatchObject({ status: 'final', homeScore: 24 });
  });
});
