import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface AppState {
  /** League the Picks / Standings / League tabs show. */
  leagueId: string | null;
  setLeague: (id: string) => void;
  /** Team code; its colours theme the app. Null = Laces Out's own colours. */
  favoriteTeam: string | null;
  setFavoriteTeam: (code: string | null) => void;
  /** Light (default), dark, or follow the phone's setting */
  appearance: 'light' | 'dark' | 'system';
  setAppearance: (a: 'light' | 'dark' | 'system') => void;
}

export const useApp = create<AppState>()(
  persist(
    (set) => ({
      leagueId: null,
      setLeague: (leagueId) => set({ leagueId }),
      favoriteTeam: null,
      setFavoriteTeam: (favoriteTeam) => set({ favoriteTeam }),
      appearance: 'light',
      setAppearance: (appearance) => set({ appearance }),
    }),
    { name: 'pickpool-app', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
