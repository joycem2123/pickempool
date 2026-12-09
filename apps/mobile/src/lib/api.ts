import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useReducer } from 'react';

import { startDemoClock } from './clock';
import { demoApi } from './demoApi';
import type { Api } from './model';
import { makeSupabaseApi } from './supabaseApi';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Supabase when its keys are set (.env.local), otherwise built-in sample data. */
const base: Api = url && key ? makeSupabaseApi(url, key) : demoApi;

// Demo: set the clock to Sunday afternoon before any screen reads it.
if (base.demo) startDemoClock();

// ---------------------------------------------------------------- cache
//
// Every screen shows what it last loaded straight away (kept in memory and on the device),
// then refreshes in the background. Screens asking for the same thing share one request.

interface Entry {
  data?: unknown;
  error?: string;
  inflight?: Promise<unknown>;
  loader?: () => Promise<unknown>;
  subs: Set<() => void>;
}
const cache = new Map<string, Entry>();
const STORE = 'pp-cache:';
const MAX_STORED = 1_500_000;

function entry(k: string): Entry {
  let e = cache.get(k);
  if (!e) cache.set(k, (e = { subs: new Set() }));
  return e;
}

function fetchKey(k: string, force = false): Promise<unknown> {
  const e = entry(k);
  if (!e.loader) return Promise.resolve(e.data);
  // A forced refresh (after a change) waits for any older request, then asks again.
  if (e.inflight && !force) return e.inflight;
  const run = (e.inflight ?? Promise.resolve())
    .catch(() => {})
    .then(() => e.loader!())
    .then(
      (data) => {
        e.data = data;
        e.error = undefined;
        const json = JSON.stringify(data ?? null);
        if (json.length < MAX_STORED) AsyncStorage.setItem(STORE + k, json).catch(() => {});
        return data;
      },
      (err: Error) => {
        e.error = err.message;
        throw err;
      },
    )
    .finally(() => {
      if (e.inflight === run) e.inflight = undefined;
      e.subs.forEach((f) => f());
    });
  e.inflight = run;
  return run;
}

/** Refresh everything on screen, e.g. after saving a change. */
export function refreshAll() {
  for (const [k, e] of cache) if (e.subs.size) fetchKey(k, true).catch(() => {});
}

/** Forget everything (signing in or out). */
export function clearCache() {
  cache.forEach((e) => {
    e.data = undefined;
    e.error = undefined;
  });
  AsyncStorage.getAllKeys()
    .then((keys) => AsyncStorage.multiRemove(keys.filter((x) => x.startsWith(STORE))))
    .catch(() => {});
}

// Fill the memory cache from the device so a cold start shows the last data at once.
AsyncStorage.getAllKeys()
  .then((keys) => AsyncStorage.multiGet(keys.filter((x) => x.startsWith(STORE))))
  .then((pairs) => {
    for (const [k, v] of pairs) {
      const e = entry(k.slice(STORE.length));
      if (e.data === undefined && v != null) {
        try {
          e.data = JSON.parse(v);
          e.subs.forEach((f) => f());
        } catch {}
      }
    }
  })
  .catch(() => {});

// Reads are cached; anything that changes data refreshes what's on screen afterwards.
const READS = new Set(['me', 'leagues', 'weeks', 'week', 'seasonWeeks', 'joinRequests', 'searchPeople', 'following', 'personLeagues', 'person', 'dues', 'invites', 'usernameAvailable', 'story', 'pendingUserInvites', 'myUserInvites']);
const AUTH = new Set(['signIn', 'signUp', 'signOut']);
export const api: Api = new Proxy(base, {
  get(target, prop, receiver) {
    const v = Reflect.get(target, prop, receiver);
    if (typeof v !== 'function' || READS.has(String(prop))) return v;
    return async (...args: unknown[]) => {
      if (AUTH.has(String(prop))) clearCache();
      const out = await v.apply(target, args);
      if (AUTH.has(String(prop))) clearCache();
      refreshAll();
      return out;
    };
  },
});

/**
 * Load something from the API, with loading / error state and a reload function.
 * `deps` are the values the load depends on; `name` (with deps) is its cache key.
 * Cached data shows at once and is refreshed in the background.
 */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[], name: string) {
  const k = `${name}:${JSON.stringify(deps)}`;
  const [, bump] = useReducer((x: number) => x + 1, 0);

  useEffect(() => {
    const e = entry(k);
    e.loader = load;
  });
  useEffect(() => {
    const e = entry(k);
    e.loader = load;
    e.subs.add(bump);
    fetchKey(k).catch(() => {});
    return () => {
      e.subs.delete(bump);
    };
    // `load` is a new closure each render; the key says when to run it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);

  const reload = useCallback(() => {
    fetchKey(k, true).catch(() => {});
  }, [k]);
  const e = cache.get(k);
  return { data: e?.data as T | undefined, error: e?.error, loading: e?.data === undefined && !e?.error, reload };
}
