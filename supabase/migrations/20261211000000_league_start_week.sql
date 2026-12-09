-- The first week that counts in a league. Weeks before it (e.g. results loaded from earlier
-- in the season) still feed team form and insights, but not members' records or standings.
alter table public.leagues add column start_week int check (start_week between 1 and 22);

create function public.set_league_start_week() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.start_week is null then
    -- The earliest week that still has a game to kick off; after the last game, the week after.
    new.start_week := least(22, coalesce(
      (select min(week) from games where season = new.season and kickoff > now()),
      (select max(week) + 1 from weeks where season = new.season),
      1));
  end if;
  return new;
end $$;

create trigger set_league_start_week before insert on public.leagues
  for each row execute function public.set_league_start_week();

update public.leagues l set start_week = least(22, coalesce(
  (select min(week) from games g where g.season = l.season and g.kickoff > l.created_at), 1))
where start_week is null;
