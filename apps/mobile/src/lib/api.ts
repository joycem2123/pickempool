import { useCallback, useEffect, useState } from 'react';

import { startDemoClock } from './clock';
import { demoApi } from './demoApi';
import type { Api } from './model';
import { makeSupabaseApi } from './supabaseApi';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Supabase when its keys are set (.env.local), otherwise built-in sample data. */
export const api: Api = url && key ? makeSupabaseApi(url, key) : demoApi;

// Demo: set the clock to Sunday afternoon before any screen reads it.
if (api.demo) startDemoClock();

/**
 * Load something from the API, with loading / error state and a reload function.
 * `deps` are the values the load depends on; it runs again when one changes.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [version, setVersion] = useState(0);
  const depKey = JSON.stringify(deps);

  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setState({ data, loading: false }),
      (e: Error) => live && setState((s) => ({ ...s, error: e.message, loading: false })),
    );
    return () => {
      live = false;
    };
    // `load` is a new closure each render; depKey and version say when to run it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depKey, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
