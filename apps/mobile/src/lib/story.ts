import {
  lastFinalWeek,
  seasonStoryFacts,
  templateSeasonStory,
  templateWeekStory,
  weekStoryFacts,
  type LeagueRules,
  type StoryInput,
} from '@pickpool/engine';

import { autoPicksOf, type LeagueStory, type WeekData } from './model';

/** The engine's story input from the app's week data. */
export function storyInput(weeks: WeekData[], rules: LeagueRules): StoryInput {
  const names: Record<string, string> = {};
  for (const w of weeks) for (const m of w.members) names[m.id] = m.name;
  return {
    rules,
    names,
    weeks: weeks.map((w) => ({
      week: w.week,
      games: w.games,
      lines: w.lines,
      picks: w.picks,
      memberIds: w.members.map((m) => m.id),
      tiebreak: w.tiebreak ?? undefined,
      autoPicks: autoPicksOf(w),
    })),
  };
}

/** The plain built-in recap, worked out on the device (instant, no network). */
export function localStory(weeks: WeekData[], rules: LeagueRules, kind: 'week' | 'season', week?: number): LeagueStory | null {
  const input = storyInput(weeks, rules);
  if (kind === 'week') {
    const f = week == null ? null : weekStoryFacts(input, week);
    return f ? { ...templateWeekStory(f), source: 'template', week: f.week } : null;
  }
  const through = lastFinalWeek(input);
  const f = through == null ? null : seasonStoryFacts(input, through);
  return f ? { ...templateSeasonStory(f), source: 'template', week: f.throughWeek } : null;
}
