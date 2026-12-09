import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RULES,
  seasonStoryFacts,
  templateSeasonStory,
  templateWeekStory,
  weekStoryFacts,
  type Game,
  type LockedLine,
  type Pick,
  type StoryInput,
  type StoryWeekInput,
} from '../src/index.ts';

const rules = { ...DEFAULT_RULES, noPush: true };
const names = { a: 'Ann', b: 'Bo', c: 'Cy', d: 'Di' };
const members = Object.keys(names);
const line = (gameId: string, homeSpread: number): LockedLine => ({ gameId, homeSpread, source: 'draftkings', capturedAt: '2026-09-01T16:00:00Z' });
const game = (id: string, kickoff: string, awayScore?: number, homeScore?: number): Game => ({
  id,
  awayTeam: 'Buffalo Bills',
  homeTeam: 'Kansas City Chiefs',
  kickoff,
  status: awayScore == null ? 'scheduled' : 'final',
  awayScore,
  homeScore,
});

/** Two games; home is -3 (plays -3.5). picks[user] = [side on g1, side on g2]. */
function week(n: number, scores: [number, number][], picks: Record<string, ['home' | 'away', 'home' | 'away']>, guesses: Record<string, number> = {}): StoryWeekInput {
  const games = scores.map(([a, h], i) => game(`w${n}g${i}`, `2026-09-${10 + n}T${17 + i}:00:00Z`, a, h));
  const all: Pick[] = Object.entries(picks).flatMap(([u, sides]) => sides.map((side, i) => ({ userId: u, gameId: `w${n}g${i}`, side })));
  return { week: n, games, lines: games.map((g) => line(g.id, -3)), picks: all, memberIds: members, tiebreak: { gameId: games[1]!.id, guesses } };
}

// Week 1: home covers g0 (24-20 → +4 > 3.5); away covers g1 (24-21 → 3 < 3.5).
const w1 = week(1, [[20, 24], [24, 21]], { a: ['home', 'away'], b: ['home', 'home'], c: ['away', 'home'], d: ['home', 'home'] }, { a: 40 });
// Week 2: away covers both.
const w2 = week(2, [[30, 10], [27, 20]], { a: ['home', 'home'], b: ['away', 'away'], c: ['away', 'away'], d: ['home', 'home'] }, { b: 47, c: 50 });

const input: StoryInput = { rules, names, weeks: [w1, w2] };

describe('week story facts', () => {
  it('finds the winner, the perfect week and the upset', () => {
    const f = weekStoryFacts(input, 1)!;
    expect(f.final).toBe(true);
    expect(f.winners.map((w) => w.name)).toEqual(['Ann']);
    expect(f.winners[0]!.record).toBe('2-0');
    expect(f.decidedBy).toBe('points');
    expect(f.perfect).toEqual(['Ann']);
    // Only Ann (1 of 4) had BUF covering g1.
    expect(f.upsets[0]).toMatchObject({ result: 'BUF', pickedRight: 25, line: 'KC -3.5', loneWolves: ['Ann'] });
  });

  it('explains a tiebreaker win and the season race', () => {
    const f = weekStoryFacts(input, 2)!;
    // Bo and Cy both 2-0; the game totalled 47 and Bo guessed 47.
    expect(f.decidedBy).toBe('tiebreaker');
    expect(f.winners.map((w) => w.name)).toEqual(['Bo']);
    expect(f.tiebreak).toMatchObject({ actualTotal: 47, winnerGuess: 47, runnerUp: 'Cy', runnerUpGuess: 50 });
    expect(f.season?.leader).toBe('Bo');
    expect(f.season?.leaderChanged).toBe(true);
    expect(f.season?.previousLeader).toBe('Ann');
  });

  it('marks a week still in play and writes a "so far" story', () => {
    const live = week(3, [[20, 24], [0, 0]], { a: ['home', 'home'], b: ['away', 'home'], c: ['home', 'away'], d: ['away', 'away'] });
    live.games[1] = { ...live.games[1]!, status: 'scheduled', awayScore: undefined, homeScore: undefined };
    const f = weekStoryFacts({ ...input, weeks: [w1, w2, live] }, 3)!;
    expect(f.final).toBe(false);
    expect(f.season).toBeNull();
    expect(templateWeekStory(f).headline).toMatch(/^Week 3 so far/);
  });

  it('waits for a graded game, and sums up a big tie', () => {
    const open = week(3, [[0, 0], [0, 0]], { a: ['home', 'home'] });
    open.games = open.games.map((g) => ({ ...g, status: 'scheduled' as const, awayScore: undefined, homeScore: undefined }));
    expect(weekStoryFacts({ ...input, weeks: [open] }, 3)).toBeNull();
    const tie = week(3, [[20, 24], [0, 0]], { a: ['home', 'home'], b: ['home', 'home'], c: ['home', 'away'], d: ['home', 'away'] });
    tie.games[1] = { ...tie.games[1]!, status: 'live' };
    expect(templateWeekStory(weekStoryFacts({ ...input, weeks: [tie] }, 3)!).headline).toBe('Week 3 so far: 4 players out front');
  });

  it('writes a plain story from the facts', () => {
    const s = templateWeekStory(weekStoryFacts(input, 2)!);
    expect(s.headline).toBe('Bo takes Week 2');
    expect(s.body).toContain('edging Cy on the tiebreaker');
    expect(s.body).toContain('Bo takes over first place');
  });
});

describe('season story facts', () => {
  it('summarises the race so far', () => {
    const f = seasonStoryFacts(input)!;
    expect(f.throughWeek).toBe(2);
    expect(f.top[0]).toMatchObject({ name: 'Bo', points: 3, weeksWon: 1 });
    expect(f.mostWeeksWon?.count).toBe(1);
    expect(f.bestWeek).toMatchObject({ week: 1, record: '2-0' });
    expect(templateSeasonStory(f).headline).toBe('Bo leads after Week 2');
  });

  it('has nothing to say before any week is final', () => {
    const open = week(1, [[0, 0], [0, 0]], { a: ['home', 'home'] });
    open.games = open.games.map((g) => ({ ...g, status: 'scheduled' as const, awayScore: undefined, homeScore: undefined }));
    expect(seasonStoryFacts({ rules, names, weeks: [open] })).toBeNull();
  });
});
