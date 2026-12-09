import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RULES,
  gameInsight,
  impliedProbability,
  projectedScore,
  teamForms,
  teamInfo,
  userStats,
  winProbability,
  type Game,
  type LeagueWeek,
  type LockedLine,
  type Pick,
} from '../src/index.ts';

const line = (gameId: string, homeSpread: number, extra: Partial<LockedLine> = {}): LockedLine => ({
  gameId,
  homeSpread,
  source: 'draftkings',
  capturedAt: '2026-09-01T16:00:00Z',
  ...extra,
});

const final = (id: string, away: string, home: string, kickoff: string, awayScore: number, homeScore: number): Game => ({
  id,
  awayTeam: away,
  homeTeam: home,
  kickoff,
  status: 'final',
  awayScore,
  homeScore,
});

describe('odds maths', () => {
  it('converts American prices to probabilities', () => {
    expect(impliedProbability(-150)).toBeCloseTo(0.6);
    expect(impliedProbability(150)).toBeCloseTo(0.4);
  });

  it('removes the bookmaker margin from moneylines', () => {
    const p = winProbability(line('g', -3, { homeMoneyline: -160, awayMoneyline: 135 }));
    expect(p.home + p.away).toBeCloseTo(1);
    expect(p.home).toBeGreaterThan(0.58);
    expect(p.home).toBeLessThan(0.6);
  });

  it('falls back to the spread when there are no moneylines', () => {
    expect(winProbability(line('g', 0)).home).toBeCloseTo(0.5);
    expect(winProbability(line('g', -7)).home).toBeGreaterThan(0.69);
    expect(winProbability(line('g', 7)).home).toBeLessThan(0.31);
  });

  it('projects the score from the total and spread', () => {
    expect(projectedScore(line('g', -3, { total: 47 }))).toEqual({ home: 25, away: 22 });
    expect(projectedScore(line('g', -3))).toBeNull();
  });
});

describe('team form', () => {
  const games = [
    final('a', 'Buffalo Bills', 'Miami Dolphins', '2026-09-13T17:00:00Z', 27, 20), // BUF +2.5 road win, covers
    final('b', 'Kansas City Chiefs', 'Buffalo Bills', '2026-09-20T17:00:00Z', 24, 21), // BUF -3 home loss
    final('c', 'Buffalo Bills', 'New York Jets', '2026-09-27T17:00:00Z', 17, 20), // BUF +3 road, loses by 3: push
  ];
  const lines = [line('a', -2.5), line('b', -3), line('c', -3)];

  it('counts straight-up and ATS records, pushes and splits', () => {
    const f = teamForms([{ week: 1, games, lines }])['Buffalo Bills']!;
    expect(f.su).toEqual({ w: 1, l: 2, t: 0 });
    expect(f.ats).toEqual({ w: 1, l: 1, p: 1 });
    expect(f.awayAts).toEqual({ w: 1, l: 0 });
    expect(f.homeAts).toEqual({ w: 0, l: 1 });
    expect(f.dogAts).toEqual({ w: 1, l: 0 });
    expect(f.favAts).toEqual({ w: 0, l: 1 });
    expect(f.results).toEqual(['W', 'L', 'L']);
    expect(f.streak).toEqual({ mark: 'L', n: 2 });
  });

  it('ignores games at or after the cutoff', () => {
    const f = teamForms([{ week: 1, games, lines }], '2026-09-20T17:00:00Z')['Buffalo Bills']!;
    expect(f.games).toBe(1);
  });
});

describe('game insight', () => {
  it('flags rematches, divisional games, the half point and the league split', () => {
    const earlier = final('w1', 'New York Jets', 'Buffalo Bills', '2026-09-13T17:00:00Z', 13, 30);
    const g: Game = { id: 'w9', awayTeam: 'Buffalo Bills', homeTeam: 'New York Jets', kickoff: '2026-11-08T18:00:00Z', status: 'scheduled' };
    const picks: Pick[] = [
      { userId: 'a', gameId: 'w9', side: 'away' },
      { userId: 'b', gameId: 'w9', side: 'away' },
      { userId: 'c', gameId: 'w9', side: 'home' },
      { userId: 'd', gameId: 'w9', side: 'away' },
    ];
    const ins = gameInsight(g, line('w9', 3, { total: 44 }), [{ week: 1, games: [earlier], lines: [line('w1', -6.5)] }], DEFAULT_RULES, picks);
    expect(ins.tags).toContain('Division');
    expect(ins.tags).toContain('Rematch');
    expect(ins.facts.some((f) => f.text === 'Bills won the first meeting 30-13 in week 1')).toBe(true);
    expect(ins.facts.some((f) => f.text.startsWith('No pushes: NYJ +3 plays as +3.5'))).toBe(true);
    expect(ins.split).toEqual({ home: 0.25, away: 0.75 });
    expect(ins.projected).toEqual({ home: 20.5, away: 23.5 });
  });

  it('spots a hot team against the spread', () => {
    const games: Game[] = [];
    const lines: LockedLine[] = [];
    for (let i = 0; i < 7; i++) {
      const id = `k${i}`;
      games.push(final(id, 'Denver Broncos', 'Kansas City Chiefs', `2026-09-${String(10 + i).padStart(2, '0')}T17:00:00Z`, 10, 30));
      lines.push(line(id, -3));
    }
    const g: Game = { id: 'x', awayTeam: 'Kansas City Chiefs', homeTeam: 'Las Vegas Raiders', kickoff: '2026-10-01T17:00:00Z', status: 'scheduled' };
    const ins = gameInsight(g, line('x', 6), [{ week: 1, games, lines }], DEFAULT_RULES);
    expect(ins.headline).toMatch(/Chiefs/);
    expect(ins.facts.some((f) => f.text === 'Chiefs are 7-0 against the spread this season' && f.tone === 'hot')).toBe(true);
  });

  it('has a sensible headline with no history', () => {
    const g: Game = { id: 'x', awayTeam: 'Dallas Cowboys', homeTeam: 'Detroit Lions', kickoff: '2026-09-10T17:00:00Z', status: 'scheduled' };
    expect(gameInsight(g, line('x', -4.5), [], DEFAULT_RULES).headline).toBe('DraftKings has Lions favored by 4.5');
    expect(gameInsight(g, undefined, [], DEFAULT_RULES).headline).toBe('Line posts at the Tuesday lock');
  });
});

describe('your stats', () => {
  // Two weeks, two games each, three players.
  const wk = (week: number, scores: [number, number][], picks: Record<string, ('home' | 'away')[]>): LeagueWeek => {
    const games = scores.map(([a, h], i) => final(`w${week}g${i}`, 'Dallas Cowboys', 'Detroit Lions', `2026-09-${10 + week * 7 + i}T17:00:00Z`, a, h));
    return {
      week,
      games,
      lines: games.map((g) => line(g.id, -3.5)),
      memberIds: Object.keys(picks),
      picks: Object.entries(picks).flatMap(([userId, sides]) => sides.map((side, i) => ({ userId, gameId: games[i]!.id, side }))),
    };
  };
  // Home covers -3.5 in game 0 both weeks; away covers game 1 both weeks.
  const weeks = [
    wk(1, [[10, 24], [20, 21]], { me: ['home', 'away'], a: ['home', 'home'], b: ['away', 'home'] }),
    wk(2, [[3, 17], [24, 20]], { me: ['home', 'home'], a: ['home', 'away'], b: ['away', 'away'] }),
  ];

  it('adds up record, streak, splits and rank', () => {
    const s = userStats('me', weeks, DEFAULT_RULES);
    expect([s.wins, s.losses]).toEqual([3, 1]);
    expect(s.recent).toEqual(['W', 'W', 'W', 'L']);
    expect(s.streak).toEqual({ mark: 'L', n: 1 });
    expect(s.favorite).toEqual({ w: 2, l: 1 });
    expect(s.underdog).toEqual({ w: 1, l: 0 });
    expect(s.weekly.map((w) => w.points)).toEqual([2, 1]);
    expect(s.weeksWon).toBe(1);
    expect(s.perfectWeeks).toBe(1);
    expect(s.rankHistory).toEqual([1, 1]);
    expect(s.rankLabel).toBe('T1');
    expect(s.badges.map((b) => b.id)).toContain('perfect-week');
  });

  it('is on fire after two straight top-3 weeks', () => {
    expect(userStats('me', weeks, DEFAULT_RULES).top3Run).toBe(2);
    expect(userStats('me', weeks, DEFAULT_RULES).badges.map((b) => b.id)).toContain('hot-streak');
    expect(userStats('me', [weeks[0]!], DEFAULT_RULES).badges.map((b) => b.id)).not.toContain('hot-streak');
  });

  it('counts contrarian picks against most of the league', () => {
    // Week 1 game 1: I took away while both others took home → a contrarian win
    const s = userStats('me', [weeks[0]!], DEFAULT_RULES);
    expect(s.contrarian).toEqual({ w: 1, l: 0 });
  });
});

describe('teams', () => {
  it('knows every team by name or code', () => {
    expect(teamInfo('Kansas City Chiefs')).toMatchObject({ code: 'KC', nickname: 'Chiefs', division: 'West' });
    expect(teamInfo('PIT').nickname).toBe('Steelers');
  });
});
