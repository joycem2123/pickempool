import { useCallback, useEffect, useState } from 'react';

import { demoApi } from './demoApi';
import type { Api } from './model';
import { makeSupabaseApi } from './supabaseApi';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Supabase when its keys are set (.env.local), otherwise built-in sample data. */
export const api: Api = url && key ? makeSupabaseApi(url, key) : demoApi;

/** Load something from the API, with loading / error state and a reload function. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    run().then(
      (data) => setState({ data, loading: false }),
      (e: Error) => setState({ error: e.message, loading: false }),
    );
  }, [run]);
  useEffect(reload, [reload]);
  return { ...state, reload };
}
