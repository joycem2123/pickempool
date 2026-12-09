import { teamForms, userStats, type LeagueWeek, type Slate } from '@pickpool/engine';
import { useMemo } from 'react';

import { api, useLoad } from './api';
import type { League, WeekData } from './model';

const toLeagueWeek = (w: WeekData): LeagueWeek => ({
  week: w.week,
  games: w.games,
  lines: w.lines,
  picks: w.picks,
  memberIds: w.members.map((m) => m.id),
  tiebreak: w.tiebreak ?? undefined,
});

/**
 * Everything the Home and Picks screens need for one league: this week, the season so
 * far, your stats and each team's form.
 */
export function useSeason(league: League | undefined) {
  const me = useLoad(() => api.me(), []);
  const week = useLoad(() => (league ? api.week(league.id) : Promise.resolve(null)), [league?.id]);
  const past = useLoad(() => (league ? api.seasonWeeks(league.id) : Promise.resolve([] as WeekData[])), [league?.id]);

  const slates: Slate[] = useMemo(() => [...(past.data ?? []), ...(week.data ? [week.data] : [])], [past.data, week.data]);
  const stats = useMemo(() => {
    if (!me.data || !league || !past.data) return null;
    const weeks = [...past.data, ...(week.data ? [week.data] : [])].map(toLeagueWeek);
    return userStats(me.data.id, weeks, league.rules);
  }, [me.data, league, past.data, week.data]);
  const forms = useMemo(() => teamForms(slates), [slates]);

  return {
    me: me.data ?? null,
    week: week.data ?? null,
    past: past.data ?? [],
    slates,
    stats,
    forms,
    loading: week.loading || past.loading || me.loading,
    reloadWeek: week.reload,
  };
}
