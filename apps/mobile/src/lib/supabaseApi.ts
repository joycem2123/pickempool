import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_RULES, type Game, type LeagueRules, type LockedLine, type Pick } from '@pickpool/engine';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import type { Api, DuesRow, Invite, League, Member, Role, WeekData } from './model';

type Row = Record<string, any>;

const rulesFromRow = (r: Row): LeagueRules => ({
  mode: r.mode,
  noPush: r.no_push,
  halfPointTo: r.half_point_to,
  pointsPerWin: Number(r.points_per_win),
  pushPoints: Number(r.push_points),
  tiePoints: Number(r.tie_points),
  pickLock: r.pick_lock,
  missedPick: r.missed_pick,
  tiebreaker: r.tiebreaker,
});

const rulesToRow = (r: Partial<LeagueRules>): Row => {
  const out: Row = {};
  if (r.mode !== undefined) out.mode = r.mode;
  if (r.noPush !== undefined) out.no_push = r.noPush;
  if (r.halfPointTo !== undefined) out.half_point_to = r.halfPointTo;
  if (r.pointsPerWin !== undefined) out.points_per_win = r.pointsPerWin;
  if (r.pushPoints !== undefined) out.push_points = r.pushPoints;
  if (r.tiePoints !== undefined) out.tie_points = r.tiePoints;
  if (r.pickLock !== undefined) out.pick_lock = r.pickLock;
  if (r.missedPick !== undefined) out.missed_pick = r.missedPick;
  if (r.tiebreaker !== undefined) out.tiebreaker = r.tiebreaker;
  return out;
};

const gameFromRow = (g: Row): Game => ({
  id: g.id,
  homeTeam: g.home_team,
  awayTeam: g.away_team,
  kickoff: g.kickoff,
  status: g.status,
  homeScore: g.home_score ?? undefined,
  awayScore: g.away_score ?? undefined,
});

const lineFromRow = (l: Row): LockedLine => ({
  gameId: l.game_id,
  homeSpread: Number(l.home_spread),
  moneylineFavorite: l.moneyline_favorite ?? undefined,
  source: l.source,
  capturedAt: l.captured_at,
  total: l.total == null ? undefined : Number(l.total),
  homeMoneyline: l.home_moneyline ?? undefined,
  awayMoneyline: l.away_moneyline ?? undefined,
});

/** Throw on a database error; list queries return [] rather than null. */
function must<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message);
  return res.data as NonNullable<T>;
}

export function makeSupabaseApi(url: string, anonKey: string): Api {
  const sb: SupabaseClient = createClient(url, anonKey, {
    auth: {
      storage: Platform.OS === 'web' ? undefined : AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: Platform.OS === 'web',
    },
  });

  const uid = async () => {
    const { data } = await sb.auth.getUser();
    if (!data.user) throw new Error('Not signed in');
    return data.user.id;
  };

  async function membersOf(leagueId: string): Promise<Member[]> {
    const rows = must(await sb.from('league_members').select('user_id, role, profiles(display_name)').eq('league_id', leagueId));
    return rows.map((r: Row) => ({ id: r.user_id, role: r.role as Role, name: r.profiles?.display_name ?? 'Player' }));
  }

  async function loadWeek(leagueId: string, season: number, week: number, members: Member[]): Promise<WeekData | null> {
    const w = must(await sb.from('weeks').select('*').eq('season', season).eq('week', week).maybeSingle());
    if (!w) return null;
    const games = must(await sb.from('games').select('*, locked_lines(*)').eq('season', season).eq('week', week).order('kickoff'));
    const ids = games.map((g: Row) => g.id);
    const picks = ids.length
      ? must(await sb.from('picks').select('user_id, game_id, side').eq('league_id', leagueId).in('game_id', ids))
      : [];
    const guesses = must(
      await sb.from('tiebreak_guesses').select('user_id, total').eq('league_id', leagueId).eq('season', season).eq('week', week),
    );
    const last = games[games.length - 1];
    return {
      season,
      week,
      linesLockAt: w.lines_lock_at,
      linesLockedAt: w.lines_locked_at,
      games: games.map(gameFromRow),
      lines: games.filter((g: Row) => g.locked_lines).map((g: Row) => lineFromRow(g.locked_lines)),
      picks: picks.map((p: Row): Pick => ({ userId: p.user_id, gameId: p.game_id, side: p.side })),
      members,
      tiebreak: last ? { gameId: last.id, guesses: Object.fromEntries(guesses.map((g: Row) => [g.user_id, g.total])) } : null,
    };
  }

  return {
    demo: false,

    async me() {
      const { data } = await sb.auth.getUser();
      if (!data.user) return null;
      const p = must(await sb.from('profiles').select('display_name').eq('id', data.user.id).maybeSingle());
      return { id: data.user.id, name: p?.display_name ?? 'Player' };
    },
    async signUp(name, email, password) {
      const { error } = await sb.auth.signUp({ email, password, options: { data: { display_name: name } } });
      if (error) throw error;
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signOut() {
      await sb.auth.signOut();
    },

    async leagues() {
      const me = await uid();
      const rows = must(
        await sb.from('league_members').select('role, leagues(*, league_members(count))').eq('user_id', me),
      );
      return rows.map(
        (r: Row): League => ({
          id: r.leagues.id,
          name: r.leagues.name,
          inviteCode: r.leagues.invite_code,
          season: r.leagues.season,
          myRole: r.role,
          rules: rulesFromRow(r.leagues),
          memberCount: r.leagues.league_members?.[0]?.count ?? 1,
          feeStatus: r.leagues.fee_status,
          duesAmountCents: r.leagues.dues_amount_cents,
          startWeek: r.leagues.start_week ?? 1,
        }),
      );
    },

    async week(leagueId, weekNo) {
      const league = must(await sb.from('leagues').select('season').eq('id', leagueId).single());
      let week = weekNo;
      if (week == null) {
        // The current week: the latest one whose lines have locked, else the next one coming up.
        const nowIso = new Date().toISOString();
        const locked = must(
          await sb.from('weeks').select('week').eq('season', league.season).lte('lines_lock_at', nowIso).order('week', { ascending: false }).limit(1),
        );
        const next = must(await sb.from('weeks').select('week').eq('season', league.season).order('week').limit(1));
        week = locked[0]?.week ?? next[0]?.week;
      }
      if (week == null) return null;
      return loadWeek(leagueId, league.season, week, await membersOf(leagueId));
    },

    async seasonWeeks(leagueId) {
      const league = must(await sb.from('leagues').select('season').eq('id', leagueId).single());
      // Every started week of the season in four queries (not four per week).
      const nowIso = new Date().toISOString();
      const [weeks, games, members] = await Promise.all([
        sb.from('weeks').select('*').eq('season', league.season).lte('first_kickoff', nowIso).order('week').then(must),
        sb.from('games').select('*, locked_lines(*)').eq('season', league.season).order('kickoff').then(must),
        membersOf(leagueId),
      ]);
      const ids = games.map((g: Row) => g.id);
      const [picks, guesses] = await Promise.all([
        ids.length ? sb.from('picks').select('user_id, game_id, side').eq('league_id', leagueId).then(must) : Promise.resolve([]),
        sb.from('tiebreak_guesses').select('user_id, total, week').eq('league_id', leagueId).eq('season', league.season).then(must),
      ]);
      return weeks.map((w: Row): WeekData => {
        const wg = games.filter((g: Row) => g.week === w.week);
        const inWeek = new Set(wg.map((g: Row) => g.id));
        const last = wg[wg.length - 1];
        return {
          season: league.season,
          week: w.week,
          linesLockAt: w.lines_lock_at,
          linesLockedAt: w.lines_locked_at,
          games: wg.map(gameFromRow),
          lines: wg.filter((g: Row) => g.locked_lines).map((g: Row) => lineFromRow(g.locked_lines)),
          picks: picks.filter((p: Row) => inWeek.has(p.game_id)).map((p: Row): Pick => ({ userId: p.user_id, gameId: p.game_id, side: p.side })),
          members,
          tiebreak: last
            ? { gameId: last.id, guesses: Object.fromEntries(guesses.filter((g: Row) => g.week === w.week).map((g: Row) => [g.user_id, g.total])) }
            : null,
        };
      });
    },

    async savePick(leagueId, gameId, side) {
      const me = await uid();
      must(await sb.from('picks').upsert({ league_id: leagueId, user_id: me, game_id: gameId, side, updated_at: new Date().toISOString() }));
    },
    async saveTiebreak(leagueId, season, week, total) {
      const me = await uid();
      must(await sb.from('tiebreak_guesses').upsert({ league_id: leagueId, user_id: me, season, week, total }));
    },

    async createLeague(input) {
      const me = await uid();
      const season = new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear();
      const row = must(
        await sb
          .from('leagues')
          .insert({ name: input.name, commissioner_id: me, season, ...rulesToRow({ ...DEFAULT_RULES, ...input.rules }) })
          .select('*')
          .single(),
      );
      return {
        id: row.id,
        name: row.name,
        inviteCode: row.invite_code,
        season: row.season,
        myRole: 'commissioner',
        rules: rulesFromRow(row),
        memberCount: 1,
        feeStatus: row.fee_status,
        duesAmountCents: row.dues_amount_cents,
        startWeek: row.start_week ?? 1,
      };
    },
    async joinLeague({ code, token }) {
      return must(await sb.rpc('join_league', { code: code ?? null, invite_token: token ?? null })) as string;
    },
    async updateRules(leagueId, rules) {
      must(await sb.from('leagues').update(rulesToRow(rules)).eq('id', leagueId));
    },

    async dues(leagueId) {
      const members = await membersOf(leagueId);
      const rows = must(await sb.from('member_dues').select('user_id, paid, note').eq('league_id', leagueId));
      return members.map((m): DuesRow => {
        const d = rows.find((r: Row) => r.user_id === m.id);
        return { userId: m.id, name: m.name, paid: d?.paid ?? false, note: d?.note ?? null };
      });
    },
    async setDues(leagueId, userId, paid, note) {
      must(await sb.rpc('set_dues', { l: leagueId, member: userId, is_paid: paid, dues_note: note ?? null }));
    },

    async invites(leagueId) {
      const rows = must(
        await sb.from('invites').select('id, email, first_name, status, sent_at').eq('league_id', leagueId).order('created_at', { ascending: false }),
      );
      return rows.map((r: Row): Invite => ({ id: r.id, email: r.email, firstName: r.first_name, status: r.status, sentAt: r.sent_at }));
    },
    async addInvites(leagueId, rows) {
      const me = await uid();
      const res = must(
        await sb
          .from('invites')
          .upsert(
            rows.map((r) => ({ league_id: leagueId, email: r.email, first_name: r.firstName ?? null, created_by: me })),
            { onConflict: 'league_id,email', ignoreDuplicates: true },
          )
          .select('id'),
      );
      return res.length;
    },
    async sendInvites(leagueId, note) {
      const { data, error } = await sb.functions.invoke('send-invites', { body: { leagueId, note } });
      if (error) throw error;
      return (data as { sent: number }).sent;
    },
  };
}
