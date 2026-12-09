# PickPool

NFL pick'em pools: free for players, one fee per league for the commissioner.
Same stack as Clutch Up: Expo (iPhone + web from one codebase), Supabase, a tested TypeScript engine.

## What's here

| Path | What it is |
| --- | --- |
| `packages/engine` | `@pickpool/engine`: line rules (incl. no-push half points), grading, weekly/season/what-if standings, Tuesday lock time, Odds API parsing. `npm test` |
| `supabase/migrations` | Postgres schema with row-level security (picks hidden until kickoff, commissioner-only invites and dues). `node supabase/tests/rls.test.mjs` |
| `supabase/functions` | Edge Functions: `sync-schedule`, `lock-lines`, `sync-scores`, `send-invites` |
| `supabase/cron.sql` | Schedules for the three jobs (run once in the SQL editor) |
| `apps/mobile` | Expo Router app. Runs on demo data until Supabase keys are set |

## Decisions

- **Lines:** The Odds API, Caesars (`williamhill_us`). Backup: DraftKings, then FanDuel. If no book has a line, the game can't be picked against the spread until one appears (retried hourly).
- **Lock:** Tuesday 12:00 PM ET. A locked line never changes.
- **No pushes:** whole-number lines get half a point (underdog by default).
- **Invite email:** Resend, one email per person.

## Setup

1. Create a Supabase project. Run the migration, then `supabase/cron.sql` (after adding Vault secrets `project_url` and `cron_secret`).
2. Function secrets: `ODDS_API_KEY`, `RESEND_API_KEY`, `INVITE_FROM`, `APP_URL`, `CRON_SECRET`, `SEASON`, `SEASON_WEEK1_TUESDAY`.
3. `node scripts/sync-engine.mjs` after changing the engine, so the functions get the new copy.
4. Deploy the functions: `supabase functions deploy`.
5. App: copy `apps/mobile/.env.example` to `.env.local` with the project URL and anon key, then `npm start --workspace @pickpool/mobile`.
