-- Everyone's picks go public at 1:00 PM ET Sunday for every Sunday and Monday game (or at
-- kickoff for an earlier game, like Thursday, Saturday or a London morning game). A pick
-- also locks once it is public, so nobody can copy a pick that is already showing.
create function public.pick_reveal_at(g text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case
      when sun.start is null or gm.kickoff < sun.start then gm.kickoff
      else least(gm.kickoff,
        (((sun.start at time zone 'America/New_York')::date + time '13:00') at time zone 'America/New_York'))
    end
  from games gm
  left join lateral (
    select min(x.kickoff) as start from games x
    where x.season = gm.season and x.week = gm.week
      and extract(dow from x.kickoff at time zone 'America/New_York') = 0
  ) sun on true
  where gm.id = g
$$;

create function public.pick_public(g text) returns boolean
language sql stable security definer set search_path = public as $$
  select now() >= pick_reveal_at(g) or (select status <> 'scheduled' from games where id = g)
$$;

create or replace function public.pick_locked(l uuid, g text) returns boolean
language sql stable security definer set search_path = public as $$
  select now() >= least(case lg.pick_lock
      when 'first-game' then w.first_kickoff
      when 'sunday' then case when gm.kickoff >= sun.start then sun.start else gm.kickoff end
      else gm.kickoff
    end, pick_reveal_at(g))
    or gm.status <> 'scheduled'
  from games gm
  join weeks w on w.season = gm.season and w.week = gm.week
  join leagues lg on lg.id = l
  left join lateral (
    select min(x.kickoff) as start from games x
    where x.season = gm.season and x.week = gm.week
      and extract(dow from x.kickoff at time zone 'America/New_York') = 0
  ) sun on true
  where gm.id = g
$$;

drop policy "read picks" on public.picks;
create policy "read picks" on public.picks for select to authenticated using (
  user_id = auth.uid()
  or (can_view(league_id) and pick_public(game_id)
      and (select show_picks_after_lock from leagues where id = league_id)));

-- Tiebreaker guesses show with the Monday night pick they belong to.
drop policy "read guesses" on public.tiebreak_guesses;
create policy "read guesses" on public.tiebreak_guesses for select to authenticated
  using (user_id = auth.uid() or (can_view(league_id) and exists (
    select 1 from games g where g.season = tiebreak_guesses.season and g.week = tiebreak_guesses.week
      and pick_public(g.id))
    and not exists (
    select 1 from games g where g.season = tiebreak_guesses.season and g.week = tiebreak_guesses.week
      and not pick_public(g.id))));
