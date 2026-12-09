import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Side } from '@pickpool/engine';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface AppState {
  /** League the Picks / Standings / League tabs show. */
  leagueId: string | null;
  setLeague: (id: string) => void;
  /** Picks made offline or not yet confirmed by the server, per league and game. */
  pending: Record<string, Record<string, Side>>;
  queuePick: (leagueId: string, gameId: string, side: Side) => void;
  clearPick: (leagueId: string, gameId: string) => void;
  /** Team code; its colours theme the app. Null = PickPool's own colours. */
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
      pending: {},
      favoriteTeam: null,
      setFavoriteTeam: (favoriteTeam) => set({ favoriteTeam }),
      appearance: 'light',
      setAppearance: (appearance) => set({ appearance }),
      queuePick: (leagueId, gameId, side) =>
        set((s) => ({ pending: { ...s.pending, [leagueId]: { ...s.pending[leagueId], [gameId]: side } } })),
      clearPick: (leagueId, gameId) =>
        set((s) => {
          const rest = { ...s.pending[leagueId] };
          delete rest[gameId];
          return { pending: { ...s.pending, [leagueId]: rest } };
        }),
    }),
    { name: 'pickpool-app', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
