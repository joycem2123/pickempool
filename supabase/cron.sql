-- Run once in the Supabase SQL editor after deploying the functions (not a migration,
-- because it holds project-specific URLs). Requires the pg_cron and pg_net extensions.
-- First store the secrets in Vault:
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<same value as the CRON_SECRET function secret>', 'cron_secret');

create or replace function public.call_job(fn text) returns void
language sql security definer set search_path = public as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/' || fn,
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body := '{}'::jsonb);
$$;
revoke execute on function public.call_job(text) from public, anon, authenticated;

-- Schedule: daily at 09:17 UTC. Line lock: hourly (does nothing until a week's Tuesday noon ET
-- lock time has passed). Scores: every minute (does nothing unless a game is in progress).
select cron.schedule('sync-schedule', '17 9 * * *', $$ select public.call_job('sync-schedule') $$);
select cron.schedule('lock-lines', '1 * * * *', $$ select public.call_job('lock-lines') $$);
select cron.schedule('sync-scores', '* * * * *', $$ select public.call_job('sync-scores') $$);
