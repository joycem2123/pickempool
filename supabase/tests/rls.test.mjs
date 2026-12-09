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
  insert into locked_lines (game_id, home_spread, source) values ('started', -2.5, 'williamhill_us'), ('later', -3, 'williamhill_us');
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

console.log(`\nAll ${n} RLS checks passed`);
