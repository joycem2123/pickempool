import { teamForms, userStats, type LeagueWeek, type Slate } from '@pickpool/engine';
import { useMemo } from 'react';

import { api, useLoad } from './api';
import { autoPicksOf, type League, type WeekData } from './model';

const toLeagueWeek = (w: WeekData): LeagueWeek => ({
  week: w.week,
  games: w.games,
  lines: w.lines,
  picks: w.picks,
  memberIds: w.members.map((m) => m.id),
  tiebreak: w.tiebreak ?? undefined,
  autoPicks: autoPicksOf(w),
});

/**
 * Everything the Home and Picks screens need for one league: this week, the season so
 * far, your stats and each team's form.
 */
export function useSeason(league: League | undefined, weekNo?: number) {
  const me = useLoad(() => api.me(), [], 'me');
  const fresh = useLoad(() => (league ? api.week(league.id, weekNo) : Promise.resolve(null)), [league?.id, weekNo], 'week');
  const past = useLoad(() => (league ? api.seasonWeeks(league.id) : Promise.resolve([] as WeekData[])), [league?.id], 'seasonWeeks');
  // Switching weeks: show the copy already loaded with the season straight away, then the
  // fresh one when it arrives. Never show the previous week while the new one loads.
  const want = weekNo ?? fresh.data?.week;
  const shown =
    fresh.data && fresh.data.week === want
      ? fresh.data
      : weekNo != null
        ? (past.data?.find((w) => w.week === weekNo) ?? null)
        : (fresh.data ?? null);
  const week = { data: shown, loading: fresh.loading || (weekNo != null && shown == null), reload: fresh.reload };

  // The current week may also be in `past` once it has kicked off; keep one copy of each.
  const slates: Slate[] = useMemo(
    () => [...(past.data ?? []).filter((w) => w.week !== week.data?.week), ...(week.data ? [week.data] : [])],
    [past.data, week.data],
  );
  const stats = useMemo(() => {
    if (!me.data || !league || !past.data) return null;
    // Only weeks since the league started count toward your record; earlier ones feed team form.
    const weeks = [...past.data.filter((w) => w.week !== week.data?.week), ...(week.data ? [week.data] : [])]
      .filter((w) => w.week >= league.startWeek)
      .map(toLeagueWeek);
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
