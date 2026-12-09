# Laces Out

NFL pick'em pools: free for players, one fee per league for the commissioner.
Same stack as Clutch Up: Expo (iPhone + web from one codebase), Supabase, a tested TypeScript engine.

## What's here

| Path | What it is |
| --- | --- |
| `packages/engine` | `@pickpool/engine`: line rules (incl. no-push half points), grading, weekly/season/what-if standings, Tuesday lock time, Odds API parsing. `npm test` |
| `supabase/migrations` | Postgres schema with row-level security (picks hidden until kickoff, commissioner-only invites and dues). `node supabase/tests/rls.test.mjs` |
| `supabase/functions` | Edge Functions: `sync-schedule`, `lock-lines`, `sync-scores`, `send-invites`, `league-story` |
| `supabase/cron.sql` | Schedules for the three jobs (run once in the SQL editor) |
| `apps/mobile` | Expo Router app. Runs on demo data until Supabase keys are set |

## App highlights

- **Insights on every game**, from data we already store: win probability (DraftKings moneyline), projected score (total + spread), each team's ATS form, home/road and favourite/underdog splits, streaks, rematches, short weeks and byes, and how the league picked (revealed at kickoff).
- **Your season on Home**: rank and movement, record, win rate vs the league, weekly points chart, last-10 form, your best and worst teams, favourite/underdog and contrarian splits, and badges.
- **Team theme**: pick a favourite team and the app takes on its colours (`src/lib/teamTheme.ts`).
- **Demo mode** runs a generated 2026 season with the clock set to Sunday afternoon, so there are finished, live and upcoming games whenever it is opened.

## Decisions

- **Lines:** The Odds API, DraftKings (`draftkings`). Backup: FanDuel, then BetMGM. (Caesars was the first choice, but The Odds API no longer carries it.) If no book has a line, the game can't be picked against the spread until one appears (retried hourly).
- **Lock:** Tuesday 12:00 PM ET. A locked line never changes.
- **No pushes:** whole-number lines get half a point (underdog by default).
- **Invite email:** Resend, one email per person.

## Live project

- Development runs on a **free** Supabase organization, "Laces Out Dev": project `pickpool` (ref `dkarlxtzyqchslsnaqxp`, US East). Migrations, Edge Functions, function secrets, Vault secrets and the three schedules are in place. Move it to a paid organization only at launch (Supabase → project settings → Transfer project).
- Free projects pause after a week with no activity; restore from the dashboard if that happens.
- Sign-up skips email confirmation (turn it back on once a custom SMTP sender is set up), and the Supabase URL and anon key go in EAS environment variables (`preview`, `production`); for a local build run `eas env:pull --environment production`.
- Earlier results: `SUPABASE_ACCESS_TOKEN=sbp_... node scripts/backfill-season.mjs <project-ref> [season]` loads finished weeks and DraftKings closing lines from ESPN's public scoreboard (ESPN blocks Supabase's servers, so it runs from a computer). Safe to re-run; weeks with games are skipped. 2026 weeks 1–13 are loaded.
- Each league has a `start_week` (set when it's created): earlier weeks feed team form and insights but don't count toward members' records.
- Function secrets to add by hand (Supabase → Edge Functions → Secrets): `ODDS_API_KEY`, `ANTHROPIC_API_KEY` (league stories), later `RESEND_API_KEY` with `INVITE_FROM` on a verified domain.

## Setup

1. Create a Supabase project. Run the migration, then `supabase/cron.sql` (after adding Vault secrets `project_url` and `cron_secret`).
2. Function secrets: `ODDS_API_KEY`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `INVITE_FROM`, `APP_URL`, `CRON_SECRET`, `SEASON`, `SEASON_WEEK1_TUESDAY`.
3. `node scripts/sync-engine.mjs` after changing the engine, so the functions get the new copy.
4. Deploy the functions: `supabase functions deploy`.
5. App: copy `apps/mobile/.env.example` to `.env.local` with the project URL and anon key, then `npm start --workspace @pickpool/mobile`.

## Sample league for demos

`scripts/simulate-league.sql` creates "Sunday Sim League": 19 made-up players (emails `sim-…@example.com`, no way to sign in as them) plus a commissioner you choose by username, with picks and tiebreakers for every finished week and most of the current week. Set `commish_username` at the top and run it in the Supabase SQL editor. Running it again replaces the previous copy. Remove it with:

```sql
delete from leagues where name = 'Sunday Sim League';
delete from auth.users where email like 'sim-%@example.com';
```

## League stories

`league-story` writes the weekly recap (once every game of the week is final) and the season-to-date recap (through the last finished week). The scoring engine works out the facts (`packages/engine/src/story.ts`); Claude writes the story from them, and it is saved in `league_stories` so each one is written once per league and week. Without `ANTHROPIC_API_KEY`, or if a call fails, the plain built-in recap from the same facts is shown and nothing is saved. A week still in play shows the built-in recap, worked out on the device.
