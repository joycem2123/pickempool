import type { OddsApiEvent, OddsApiScore } from './engine/index.ts';
import { LINE_SOURCES } from './engine/index.ts';

const BASE = 'https://api.the-odds-api.com/v4/sports/americanfootball_nfl';

async function get<T>(path: string, params: Record<string, string>): Promise<{ data: T; remaining: string | null }> {
  const url = new URL(`${BASE}/${path}`);
  url.search = new URLSearchParams({ ...params, apiKey: Deno.env.get('ODDS_API_KEY')! }).toString();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The Odds API ${path}: ${res.status} ${await res.text()}`);
  return { data: (await res.json()) as T, remaining: res.headers.get('x-requests-remaining') };
}

/** Upcoming games (no odds). Does not use quota. */
export const fetchEvents = () =>
  get<Pick<OddsApiEvent, 'id' | 'commence_time' | 'home_team' | 'away_team'>[]>('events', { dateFormat: 'iso' });

/** Spreads, moneylines and totals from DraftKings and the backup books. Costs 3 credits (3 markets, 1 region-equivalent). */
export const fetchOdds = () =>
  get<OddsApiEvent[]>('odds', {
    bookmakers: LINE_SOURCES.join(','),
    markets: 'spreads,h2h,totals',
    oddsFormat: 'american',
    dateFormat: 'iso',
  });

/** Live scores plus games completed in the last day. Costs 2 credits. */
export const fetchScores = () => get<OddsApiScore[]>('scores', { daysFrom: '1', dateFormat: 'iso' });
