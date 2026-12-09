// Runs the migrations in an in-process Postgres (PGlite) with a minimal stand-in for Supabase's
// auth schema, then checks the row-level security rules that matter most.
// Usage: node supabase/tests/rls.test.mjs   (needs @electric-sql/pglite installed)
import { PGlite } from '@electric-sql/pglite';
import { citext } from '@electric-sql/pglite/contrib/citext';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = dirname(fileURLToPath(import.meta.url));
const migrations = join(here, '..', 'migrations');
const db = new PGlite({ extensions: { citext } });
process.on('unhandledRejection', (e) => { console.error('FAILED:', e.message, e.where ?? ''); process.exit(1); });

await db.exec(`
  create role authenticated nologin;
  create role anon nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create publication supabase_realtime;
`);
for (const f of readdirSync(migrations).sort()) await db.exec(readFileSync(join(migrations, f), 'utf8'));
await db.exec(`
  grant usage on schema public, auth to authenticated;
  grant all on all tables in schema public to authenticated;
  grant execute on all functions in schema public, auth to authenticated;
`);

const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
const C = '00000000-0000-0000-0000-00000000000c';
await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${A}', 'dana@example.com', '{"display_name":"Dana"}'),
    ('${B}', 'jordan@example.com', '{}'),
    ('${C}', 'outsider@example.com', '{}');
  insert into weeks values (2026, 15, now() - interval '1 day', now() - interval '3 days', now() - interval '3 days');
  insert into games (id, season, week, home_team, away_team, kickoff) values
    ('started', 2026, 15, 'SEA', 'LAR', now() - interval '1 hour'),
    ('later',   2026, 15, 'JAX', 'NYJ', now() + interval '2 days');
  insert into locked_lines (game_id, home_spread, source) values ('started', -2.5, 'draftkings'), ('later', -3, 'draftkings');
`);

async function as(user, sql, params) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated;`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('reset role;');
  }
}
const fails = async (p, label) => {
  await assert.rejects(p, undefined, label);
};

let n = 0;
const ok = (label) => console.log(`  ✓ ${label}`, ++n);

// Profiles were created from sign-ups
const profiles = (await db.query('select display_name from profiles order by id')).rows.map((r) => r.display_name);
assert.deepEqual(profiles, ['Dana', 'jordan', 'outsider']);
ok('sign-up creates a profile');

// A creates a league and becomes commissioner
const league = (await as(A, `insert into leagues (name, commissioner_id, season) values ('Office Pool', '${A}', 2026) returning id, invite_code`)).rows[0];
assert.equal((await as(A, `select role from league_members where league_id = $1`, [league.id])).rows[0].role, 'commissioner');
ok('creator becomes commissioner');

// Outsider can't see it; can't create a league for someone else
assert.equal((await as(C, 'select * from leagues')).rows.length, 0);
await fails(as(C, `insert into leagues (name, commissioner_id, season) values ('x', '${A}', 2026)`), 'impersonate commissioner');
ok('outsiders see nothing and cannot impersonate');

// B joins by code (case-insensitive) and starts at the current week
await as(B, 'select join_league($1)', [league.invite_code.toLowerCase()]);
assert.equal((await as(B, `select start_week from league_members where user_id = '${B}'`)).rows[0].start_week, 15);
ok('join by code, starting at the current week');

// Picks: allowed before kickoff only
await as(A, `insert into picks (league_id, user_id, game_id, side) values ($1, '${A}', 'later', 'home')`, [league.id]);
await fails(as(A, `insert into picks (league_id, user_id, game_id, side) values ($1, '${A}', 'started', 'home')`, [league.id]), 'pick after kickoff');
await fails(as(B, `insert into picks (league_id, user_id, game_id, side) values ($1, '${A}', 'later', 'away')`, [league.id]), 'pick for someone else');
ok('picks only for yourself, only before kickoff');

// B can't see A's pick on a game that hasn't started; can after kickoff
await db.query(`insert into picks (league_id, user_id, game_id, side) values ($1, '${A}', 'started', 'away')`, [league.id]);
const seen = (await as(B, `select game_id from picks where user_id = '${A}' order by game_id`)).rows.map((r) => r.game_id);
assert.deepEqual(seen, ['started']);
ok("others' picks stay hidden until that game kicks off");

// First-game lock: once the week's first game started, the later game locks too
await as(A, `update leagues set pick_lock = 'first-game' where id = $1`, [league.id]);
await fails(as(B, `insert into picks (league_id, user_id, game_id, side) values ($1, '${B}', 'later', 'home')`, [league.id]), 'first-game lock');
await as(A, `update leagues set pick_lock = 'kickoff' where id = $1`, [league.id]);
ok('first-game lock style locks the whole week');

// Members can't change league rules; the commissioner can
await as(B, `update leagues set no_push = false where id = $1`, [league.id]);
assert.equal((await db.query('select no_push from leagues where id = $1', [league.id])).rows[0].no_push, true);
ok('only commissioners change rules');

// Dues: commissioner marks B paid; B sees only their own row; A sees all; B can't mark
await as(A, `select set_dues($1, '${B}', true, 'Venmo')`, [league.id]);
await fails(as(B, `select set_dues($1, '${B}', true, null)`, [league.id]), 'member marking dues');
assert.equal((await as(B, 'select * from member_dues')).rows.length, 1);
assert.equal((await as(A, 'select * from member_dues')).rows.length, 2);
assert.equal((await as(A, 'select * from dues_log')).rows.length, 1);
ok('dues: commissioner-only, logged, members see only their own');

// Invites: commissioner only
await as(A, `insert into invites (league_id, email, created_by) values ($1, 'Mike@Example.com', '${A}')`, [league.id]);
await fails(as(B, `insert into invites (league_id, email, created_by) values ($1, 'x@example.com', '${B}')`, [league.id]), 'member invites');
assert.equal((await as(B, 'select * from invites')).rows.length, 0);
await fails(as(A, `insert into invites (league_id, email, created_by) values ($1, 'mike@example.com', '${A}')`, [league.id]), 'duplicate email');
ok('invites: commissioner-only, emails de-duplicated case-insensitively');

// Joining with an invite token marks it joined
await db.exec(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000d', 'mike@example.com')`);
const token = (await db.query('select token from invites')).rows[0].token;
await as('00000000-0000-0000-0000-00000000000d', 'select join_league(null, $1)', [token]);
assert.equal((await db.query('select status from invites')).rows[0].status, 'joined');
ok('invite link joins the league and updates the invite');

// NFL data is read-only for users
await fails(as(A, `update locked_lines set home_spread = 10 where game_id = 'later' returning *`).then((r) => { if (!r.rows.length) throw new Error('blocked'); }), 'edit lines');
ok('users cannot change locked lines');

// Usernames: unique (case-insensitive), checked before sign-up
assert.equal((await db.query(`select username_available('Dana') a`)).rows[0].a, false);
assert.equal((await db.query(`select username_available('newperson') a`)).rows[0].a, true);
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000e', 'sam@example.com', '{"first_name":"Sam","last_name":"Ortiz","username":"samo"}')`);
assert.deepEqual((await db.query(`select display_name, username from profiles where id = '00000000-0000-0000-0000-00000000000e'`)).rows[0], { display_name: 'Sam Ortiz', username: 'samo' });
await fails(db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-00000000000f', 'sam2@example.com', '{"username":"SAMO"}')`), 'duplicate username');
ok('sign-up stores first and last name; usernames are unique');

// Submitting picks is all or nothing: every open game, plus the tiebreaker while it's open
await db.exec(`insert into games (id, season, week, home_team, away_team, kickoff) values ('mnf', 2026, 15, 'BUF', 'MIA', now() + interval '3 days')`);
await fails(as(B, `select submit_picks($1, 2026, 15, '[{"game_id":"later","side":"home"}]', 44)`, [league.id]), 'partial submit');
await fails(as(B, `select submit_picks($1, 2026, 15, '[{"game_id":"later","side":"home"},{"game_id":"mnf","side":"away"}]')`, [league.id]), 'no tiebreaker');
await fails(as(B, `select submit_picks($1, 2026, 15, '[{"game_id":"started","side":"home"},{"game_id":"later","side":"home"},{"game_id":"mnf","side":"away"}]', 44)`, [league.id]), 'locked game');
await as(B, `select submit_picks($1, 2026, 15, '[{"game_id":"later","side":"home"},{"game_id":"mnf","side":"away"}]', 44)`, [league.id]);
assert.equal((await as(B, `select count(*)::int n from picks where user_id = '${B}'`)).rows[0].n, 2);
assert.equal((await as(B, `select total from tiebreak_guesses where user_id = '${B}'`)).rows[0].total, 44);
await fails(as(C, `select submit_picks($1, 2026, 15, '[{"game_id":"later","side":"home"},{"game_id":"mnf","side":"away"}]', 44)`, [league.id]), 'outsider submit');
ok('picks are submitted all at once, open games only, members only');

// Friends: C follows the league (read-only), asks to join; the commissioner approves
assert.equal((await as(C, `select * from user_leagues('${A}')`)).rows[0].my_status, null);
await as(C, `insert into league_follows (league_id, user_id) values ($1, '${C}')`, [league.id]);
assert.equal((await as(C, 'select * from leagues')).rows.length, 1);
assert.equal((await as(C, `select * from picks where game_id = 'later'`)).rows.length, 0);
assert.equal((await as(C, `select * from picks where game_id = 'started'`)).rows.length, 1);
await fails(as(C, `insert into picks (league_id, user_id, game_id, side) values ($1, '${C}', 'later', 'home')`, [league.id]), 'follower picks');
await as(C, 'select request_join($1)', [league.id]);
assert.equal((await as(C, `select * from user_leagues('${A}')`)).rows[0].my_status, 'requested');
await fails(as(B, `select decide_join_request($1, '${C}', true)`, [league.id]), 'member approves');
await as(A, `select decide_join_request($1, '${C}', true)`, [league.id]);
assert.equal((await as(C, `select * from user_leagues('${A}')`)).rows[0].my_status, 'member');
ok('follow a league read-only, request to join, commissioner approves');

// Entries can be closed
await as(A, `update leagues set entries_locked = true where id = $1`, [league.id]);
await db.exec(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000010', 'late@example.com')`);
await fails(as('00000000-0000-0000-0000-000000000010', 'select join_league($1)', [league.invite_code]), 'join closed league');
ok('commissioner can close entries');

// A co-commissioner runs the league with the commissioner but can't remove, demote or replace them
await as(A, `update league_members set role = 'co_commissioner' where league_id = $1 and user_id = '${B}'`, [league.id]);
await as(B, `update leagues set no_push = false where id = $1`, [league.id]);
assert.equal((await db.query('select no_push from leagues where id = $1', [league.id])).rows[0].no_push, false);
await as(B, `update league_members set role = 'member' where league_id = $1 and user_id = '${A}'`, [league.id]);
await as(B, `delete from league_members where league_id = $1 and user_id = '${A}'`, [league.id]);
assert.equal((await db.query(`select role from league_members where league_id = $1 and user_id = '${A}'`, [league.id])).rows[0]?.role, 'commissioner');
await fails(as(B, `update league_members set role = 'commissioner' where league_id = $1 and user_id = '${B}'`, [league.id]), 'co-commissioner takes over');
await as(B, `delete from leagues where id = $1`, [league.id]);
assert.equal((await db.query('select count(*)::int as n from leagues where id = $1', [league.id])).rows[0].n, 1);
ok('co-commissioners run the league but cannot remove, demote or replace the commissioner');

// Each member sets their own league name and autopick; names are unique per league
await as(A, `select set_entry($1, 'The Commish', 'favorite')`, [league.id]);
await fails(as(B, `select set_entry($1, 'the commish ', 'home')`, [league.id]), 'duplicate league name');
await fails(as(B, `select set_entry($1, 'Bee', 'loss')`, [league.id]), 'invalid autopick');
await fails(as('00000000-0000-0000-0000-000000000010', `select set_entry($1, 'Late', 'home')`, [league.id]), 'outsider entry');
await as(B, `select set_entry($1, 'Bee', 'underdog')`, [league.id]);
assert.deepEqual((await db.query(`select display_name, autopick from league_members where league_id = $1 and user_id = '${B}'`, [league.id])).rows[0], { display_name: 'Bee', autopick: 'underdog' });
ok('members set their own unique league name and autopick');

// Sunday reveal: Thursday shows at kickoff; Sunday and Monday games all show at 1:00 PM ET Sunday
await db.exec(`
  insert into weeks values (2030, 1, '2030-09-06 00:20Z', '2030-09-03 16:00Z', '2030-09-03 16:00Z');
  insert into games (id, season, week, home_team, away_team, kickoff) values
    ('r-thu', 2030, 1, 'KC', 'BAL', '2030-09-06 00:20Z'),
    ('r-sun', 2030, 1, 'DAL', 'NYG', '2030-09-08 20:25Z'),
    ('r-mon', 2030, 1, 'LV', 'DEN', '2030-09-10 00:15Z');`);
const at = async (g) => (await db.query(`select to_char(pick_reveal_at($1) at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as t`, [g])).rows[0].t;
assert.equal(await at('r-thu'), '2030-09-06 00:20');
assert.equal(await at('r-sun'), '2030-09-08 17:00');
assert.equal(await at('r-mon'), '2030-09-08 17:00');
ok('Sunday and Monday picks go public at 1:00 PM ET Sunday; Thursday at kickoff');

// In-app invites: the commissioner invites an app user, who sees it and joins with one tap
const D = '00000000-0000-0000-0000-00000000000d';
const E = '00000000-0000-0000-0000-000000000011';
await db.exec(`insert into auth.users (id, email) values ('${E}', 'erin2@example.com')`);
await as(B, `update league_members set role = 'member' where league_id = $1 and user_id = '${B}'`, [league.id]).catch(() => {});
await fails(as(D, `select invite_users($1, array['${E}']::uuid[])`, [league.id]), 'member invites app user');
assert.equal((await as(A, `select invite_users($1, array['${E}', '${B}']::uuid[]) as n`, [league.id])).rows[0].n, 1);
assert.equal((await as(E, 'select * from my_user_invites()')).rows[0].league_name, 'Office Pool');
assert.equal((await as(D, 'select * from user_invites')).rows.length, 0);
await fails(as(D, 'select accept_user_invite($1)', [league.id]), 'accept someone else\'s invite');
await as(A, `update leagues set entries_locked = false where id = $1`, [league.id]);
await as(E, 'select accept_user_invite($1)', [league.id]);
assert.equal((await db.query(`select count(*)::int n from league_members where league_id = $1 and user_id = '${E}'`, [league.id])).rows[0].n, 1);
assert.equal((await as(E, 'select * from my_user_invites()')).rows.length, 0);
ok('commissioners invite app users; only the invitee can accept');

console.log(`\nAll ${n} RLS checks passed`);
