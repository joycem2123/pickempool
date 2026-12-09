import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_RULES, gameFromRow, lineFromRow, rulesFromRow, type LeagueRules, type Pick } from '@pickpool/engine';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import type { Api, DuesRow, LeagueStory, Invite, JoinRequest, League, Member, Person, PersonLeague, Role, WeekData } from './model';

type Row = Record<string, any>;

const leagueFromRow = (l: Row, myRole: League['myRole'], me?: Row): League => ({
  id: l.id,
  name: l.name,
  inviteCode: l.invite_code,
  season: l.season,
  myRole,
  rules: rulesFromRow(l),
  memberCount: l.league_members?.[0]?.count ?? 1,
  feeStatus: l.fee_status,
  duesAmountCents: l.dues_amount_cents,
  startWeek: l.start_week ?? 1,
  endWeek: l.end_week ?? 18,
  entriesLocked: l.entries_locked ?? false,
  myName: me?.display_name ?? null,
  myAutoPick: me?.autopick ?? null,
  entriesCloseWeek: l.entries_close_week ?? null,
});

/** Strip characters that would break a PostgREST filter. */
const safe = (q: string) => q.replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 40);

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
  if (r.showSpreads !== undefined) out.show_spreads = r.showSpreads;
  if (r.weeklyTiebreakers !== undefined) out.weekly_tiebreakers = r.weeklyTiebreakers;
  if (r.seasonTiebreakers !== undefined) out.season_tiebreakers = r.seasonTiebreakers;
  if (r.weekWeights !== undefined) out.week_weights = r.weekWeights;
  if (r.dropWorst !== undefined) out.drop_worst = r.dropWorst;
  return out;
};

/** Throw on a database error; list queries return [] rather than null. */
function must<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message);
  return res.data as NonNullable<T>;
}

/** The server returns at most 1,000 rows per request; fetch a long list page by page. */
async function allRows(page: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>): Promise<Row[]> {
  const size = 1000;
  const out: Row[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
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

  // The session saved on the device (refreshed automatically); no network round trip.
  // The server still checks the token on every request.
  const sessionUser = async () => (await sb.auth.getSession()).data.session?.user ?? null;
  const uid = async () => {
    const user = await sessionUser();
    if (!user) throw new Error('Not signed in');
    return user.id;
  };

  async function membersOf(leagueId: string): Promise<Member[]> {
    const rows = must(await sb.from('league_members').select('user_id, role, display_name, autopick, profiles(display_name)').eq('league_id', leagueId));
    return rows.map((r: Row) => ({
      id: r.user_id,
      role: r.role as Role,
      name: r.display_name ?? r.profiles?.display_name ?? 'Player',
      autoPick: r.autopick ?? null,
    }));
  }

  // A league's season never changes; remember it so loading a week starts straight away.
  const seasons = new Map<string, number>();
  async function seasonOf(leagueId: string): Promise<number> {
    const known = seasons.get(leagueId);
    if (known != null) return known;
    const league = must(await sb.from('leagues').select('season').eq('id', leagueId).single());
    seasons.set(leagueId, league.season);
    return league.season;
  }

  async function loadWeek(leagueId: string, season: number, week: number, members?: Member[]): Promise<WeekData | null> {
    // Everything in one round of parallel requests (picks are filtered by their game's week).
    const [w, games, picks, guesses, people] = await Promise.all([
      sb.from('weeks').select('*').eq('season', season).eq('week', week).maybeSingle().then(must),
      sb.from('games').select('*, locked_lines(*)').eq('season', season).eq('week', week).order('kickoff').order('id').then(must),
      sb
        .from('picks')
        .select('user_id, game_id, side, games!inner(season, week)')
        .eq('league_id', leagueId)
        .eq('games.season', season)
        .eq('games.week', week)
        .then(must),
      sb.from('tiebreak_guesses').select('user_id, total').eq('league_id', leagueId).eq('season', season).eq('week', week).then(must),
      members ? Promise.resolve(members) : membersOf(leagueId),
    ]);
    if (!w) return null;
    members = people;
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
      const user = await sessionUser();
      if (!user) return null;
      const p = must(await sb.from('profiles').select('display_name, first_name, last_name, username').eq('id', user.id).maybeSingle());
      return {
        id: user.id,
        name: p?.display_name ?? 'Player',
        firstName: p?.first_name ?? null,
        lastName: p?.last_name ?? null,
        username: p?.username ?? null,
      };
    },
    async usernameAvailable(username) {
      return Boolean(must(await sb.rpc('username_available', { u: username })));
    },
    async signUp({ firstName, lastName, username, email, password }) {
      if (!must(await sb.rpc('username_available', { u: username }))) throw new Error('That username is taken');
      const { error } = await sb.auth.signUp({
        email,
        password,
        options: { data: { first_name: firstName, last_name: lastName, username } },
      });
      if (error) throw new Error(/database error/i.test(error.message) ? 'That username is taken' : error.message);
    },
    async updateProfile({ firstName, lastName, username }) {
      const me = await uid();
      const res = await sb
        .from('profiles')
        .update({ first_name: firstName, last_name: lastName, username, display_name: `${firstName} ${lastName}`.trim().slice(0, 40) })
        .eq('id', me);
      if (res.error) throw new Error(res.error.code === '23505' ? 'That username is taken' : res.error.message);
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
      const [rows, follows] = await Promise.all([
        sb.from('league_members').select('role, display_name, autopick, leagues(*, league_members(count))').eq('user_id', me).then(must),
        sb.from('league_follows').select('leagues(*, league_members(count))').eq('user_id', me).then(must),
      ]);
      return [
        ...rows.map((r: Row) => leagueFromRow(r.leagues, r.role, r)),
        ...follows.filter((f: Row) => f.leagues).map((f: Row) => leagueFromRow(f.leagues, 'follower')),
      ];
    },

    async weeks(leagueId) {
      const league = { season: await seasonOf(leagueId) };
      const rows = must(await sb.from('weeks').select('week, first_kickoff').eq('season', league.season).order('week'));
      return rows.map((w: Row) => ({ week: w.week, firstKickoff: w.first_kickoff }));
    },

    async week(leagueId, weekNo) {
      const league = { season: await seasonOf(leagueId) };
      let week = weekNo;
      if (week == null) {
        // The current week: the latest one whose lines have locked, else the next one coming up.
        const nowIso = new Date().toISOString();
        const [locked, next] = await Promise.all([
          sb.from('weeks').select('week').eq('season', league.season).lte('lines_lock_at', nowIso).order('week', { ascending: false }).limit(1).then(must),
          sb.from('weeks').select('week').eq('season', league.season).order('week').limit(1).then(must),
        ]);
        week = locked[0]?.week ?? next[0]?.week;
      }
      if (week == null) return null;
      return loadWeek(leagueId, league.season, week);
    },

    async seasonWeeks(leagueId) {
      const league = { season: await seasonOf(leagueId) };
      // Every started week of the season in four queries (not four per week).
      const nowIso = new Date().toISOString();
      const [weeks, games, members] = await Promise.all([
        sb.from('weeks').select('*').eq('season', league.season).lte('first_kickoff', nowIso).order('week').then(must),
        allRows((from, to) => sb.from('games').select('*, locked_lines(*)').eq('season', league.season).order('kickoff').order('id').range(from, to)),
        membersOf(leagueId),
      ]);
      const ids = games.map((g: Row) => g.id);
      const [picks, guesses] = await Promise.all([
        ids.length
          ? allRows((from, to) => sb.from('picks').select('user_id, game_id, side').eq('league_id', leagueId).order('game_id').order('user_id').range(from, to))
          : Promise.resolve([]),
        allRows((from, to) =>
          sb.from('tiebreak_guesses').select('user_id, total, week').eq('league_id', leagueId).eq('season', league.season).order('week').order('user_id').range(from, to),
        ),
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

    async submitPicks(leagueId, season, week, picks, tiebreak) {
      must(
        await sb.rpc('submit_picks', {
          l: leagueId,
          season_no: season,
          week_no: week,
          picks: Object.entries(picks).map(([game_id, side]) => ({ game_id, side })),
          tiebreak,
        }),
      );
    },

    async createLeague(input) {
      const me = await uid();
      const season = new Date().getMonth() < 2 ? new Date().getFullYear() - 1 : new Date().getFullYear();
      const row = must(
        await sb
          .from('leagues')
          .insert({ name: input.name, commissioner_id: me, season, dues_amount_cents: input.duesAmountCents, ...rulesToRow({ ...DEFAULT_RULES, ...input.rules }) })
          .select('*')
          .single(),
      );
      return leagueFromRow(row, 'commissioner');
    },
    async joinLeague({ code, token }) {
      return must(await sb.rpc('join_league', { code: code ?? null, invite_token: token ?? null })) as string;
    },
    async setEntry(leagueId, name, autoPick) {
      const { error } = await sb.rpc('set_entry', { l: leagueId, name: name.trim(), pick: autoPick });
      if (error) throw new Error(/league_members_name_idx|duplicate/i.test(error.message) ? 'Someone in this league already uses that name' : error.message);
    },
    async updateLeague(leagueId, st) {
      must(
        await sb
          .from('leagues')
          .update({
            ...rulesToRow(st.rules),
            start_week: st.startWeek,
            end_week: st.endWeek,
            entries_locked: st.entriesLocked,
            entries_close_week: st.entriesCloseWeek,
            dues_amount_cents: st.duesAmountCents,
          })
          .eq('id', leagueId),
      );
    },
    async deleteLeague(leagueId) {
      must(await sb.from('leagues').delete().eq('id', leagueId));
    },
    async joinRequests(leagueId) {
      const rows = must(
        await sb
          .from('join_requests')
          .select('user_id, created_at, profiles(display_name, username)')
          .eq('league_id', leagueId)
          .eq('status', 'pending')
          .order('created_at'),
      );
      return rows.map(
        (r: Row): JoinRequest => ({ userId: r.user_id, name: r.profiles?.display_name ?? 'Player', username: r.profiles?.username ?? null, createdAt: r.created_at }),
      );
    },
    async decideJoinRequest(leagueId, userId, approve) {
      must(await sb.rpc('decide_join_request', { l: leagueId, member: userId, approve }));
    },

    async searchPeople(q) {
      const me = await uid();
      const term = safe(q);
      if (term.length < 2) return [];
      const [rows, mine] = await Promise.all([
        sb
          .from('profiles')
          .select('id, display_name, username')
          .or(`username.ilike.%${term}%,display_name.ilike.%${term}%,first_name.ilike.%${term}%,last_name.ilike.%${term}%`)
          .neq('id', me)
          .limit(25)
          .then(must),
        sb.from('user_follows').select('followee_id').eq('follower_id', me).then(must),
      ]);
      const following = new Set(mine.map((f: Row) => f.followee_id));
      return rows.map((p: Row): Person => ({ id: p.id, name: p.display_name, username: p.username, following: following.has(p.id) }));
    },
    async following() {
      const me = await uid();
      const rows = must(
        await sb
          .from('user_follows')
          .select('followee:profiles!user_follows_followee_id_fkey(id, display_name, username)')
          .eq('follower_id', me)
          .order('created_at', { ascending: false }),
      );
      return rows
        .filter((r: Row) => r.followee)
        .map((r: Row): Person => ({ id: r.followee.id, name: r.followee.display_name, username: r.followee.username, following: true }));
    },
    async follow(userId, on) {
      const me = await uid();
      if (on) must(await sb.from('user_follows').upsert({ follower_id: me, followee_id: userId }, { ignoreDuplicates: true }));
      else must(await sb.from('user_follows').delete().eq('follower_id', me).eq('followee_id', userId));
    },
    async person(userId) {
      const me = await uid();
      const [p, f] = await Promise.all([
        sb.from('profiles').select('id, display_name, username').eq('id', userId).maybeSingle().then(must),
        sb.from('user_follows').select('followee_id').eq('follower_id', me).eq('followee_id', userId).then(must),
      ]);
      return p ? { id: p.id, name: p.display_name, username: p.username, following: f.length > 0 } : null;
    },
    async personLeagues(userId) {
      const rows = must(await sb.rpc('user_leagues', { u: userId }));
      return (rows as Row[]).map(
        (r): PersonLeague => ({
          id: r.id,
          name: r.name,
          season: r.season,
          mode: r.mode,
          memberCount: Number(r.member_count),
          commissioner: r.commissioner,
          myStatus: r.my_status,
          open: r.open,
        }),
      );
    },
    async followLeague(leagueId, on) {
      const me = await uid();
      if (on) must(await sb.from('league_follows').upsert({ league_id: leagueId, user_id: me }, { ignoreDuplicates: true }));
      else must(await sb.from('league_follows').delete().eq('league_id', leagueId).eq('user_id', me));
    },
    async requestJoin(leagueId) {
      must(await sb.rpc('request_join', { l: leagueId }));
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
      if (error) {
        // Show the function's own message rather than the client's generic one.
        const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
        throw new Error(body?.error ?? error.message);
      }
      return (data as { sent: number }).sent;
    },
    async inviteUsers(leagueId, userIds) {
      return must(await sb.rpc('invite_users', { l: leagueId, users: userIds })) as number;
    },
    async pendingUserInvites(leagueId) {
      const rows = must(
        await sb.from('user_invites').select('user_id, profiles!user_invites_user_id_fkey(id, display_name, username)').eq('league_id', leagueId),
      );
      return rows.map((r: Row): Person => ({ id: r.user_id, name: r.profiles?.display_name ?? 'Player', username: r.profiles?.username ?? null, following: false }));
    },
    async myUserInvites() {
      const rows = must(await sb.rpc('my_user_invites')) as Row[];
      return rows.map((r) => ({ leagueId: r.league_id, leagueName: r.league_name, invitedBy: r.invited_by_name, memberCount: r.member_count }));
    },
    async answerUserInvite(leagueId, accept) {
      if (accept) must(await sb.rpc('accept_user_invite', { l: leagueId }));
      else {
        const me = await uid();
        must(await sb.from('user_invites').delete().eq('league_id', leagueId).eq('user_id', me));
      }
    },
    async story(leagueId, kind, week) {
      const { data, error } = await sb.functions.invoke('league-story', { body: { leagueId, kind, week } });
      if (error) throw new Error(error.message);
      return (data as { story: LeagueStory | null }).story;
    },
  };
}
