import { api, useLoad } from './api';
import type { League } from './model';
import { useApp } from '@/store/app';

/** The user's leagues and the one currently selected (the last chosen, else the first). */
export function useLeagues() {
  const leagueId = useApp((s) => s.leagueId);
  const setLeague = useApp((s) => s.setLeague);
  const leagues = useLoad(() => api.leagues(), [], 'leagues');
  const list = leagues.data ?? [];
  const current: League | undefined = list.find((l) => l.id === leagueId) ?? list[0];
  return { ...leagues, list, current, setLeague };
}
