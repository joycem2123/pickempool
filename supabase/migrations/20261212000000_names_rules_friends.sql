-- Names and unique usernames, the commissioner rule set, one-step pick submission, and friends.

-- ---------------------------------------------------------------- people: first/last name, username

alter table public.profiles
  add column first_name text check (char_length(first_name) between 1 and 40),
  add column last_name text check (char_length(last_name) between 1 and 40),
  add column username citext unique check (username ~ '^[a-zA-Z0-9_.]{3,20}$');

-- Existing accounts: a username from the email's first part (plus a number if taken).
do $$
declare r record; base text; candidate text; n int;
begin
  for r in select p.id, p.display_name, u.email from profiles p join auth.users u on u.id = p.id where p.username is null loop
    base := left(regexp_replace(split_part(r.email, '@', 1), '[^a-zA-Z0-9_.]', '', 'g'), 16);
    if char_length(base) < 3 then base := 'player'; end if;
    candidate := base; n := 1;
    while exists (select 1 from profiles where username = candidate) loop
      n := n + 1; candidate := base || n;
    end loop;
    update profiles set username = candidate,
      first_name = coalesce(first_name, split_part(r.display_name, ' ', 1)),
      last_name = coalesce(last_name, nullif(substr(r.display_name, char_length(split_part(r.display_name, ' ', 1)) + 2), ''))
    where id = r.id;
  end loop;
end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  first text := nullif(trim(m ->> 'first_name'), '');
  last text := nullif(trim(m ->> 'last_name'), '');
  uname text := nullif(trim(m ->> 'username'), '');
  base text; n int := 1;
begin
  if uname is null then
    base := left(regexp_replace(split_part(new.email, '@', 1), '[^a-zA-Z0-9_.]', '', 'g'), 16);
    if char_length(base) < 3 then base := 'player'; end if;
    uname := base;
    while exists (select 1 from profiles where username = uname) loop n := n + 1; uname := base || n; end loop;
  elsif exists (select 1 from profiles where username = uname) then
    raise exception 'That username is taken' using errcode = 'unique_violation';
  end if;
  insert into public.profiles (id, display_name, first_name, last_name, username)
  values (
    new.id,
    left(coalesce(nullif(concat_ws(' ', first, last), ''), nullif(m ->> 'display_name', ''), split_part(new.email, '@', 1), 'Player'), 40),
    first, last, uname);
  return new;
end $$;

-- Sign-up checks a username before creating the account.
create function public.username_available(u text) returns boolean
language sql stable security definer set search_path = public as $$
  select u ~ '^[a-zA-Z0-9_.]{3,20}$' and not exists (select 1 from profiles where username = u::citext)
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- Anyone signed in can find people by name or username (for friends).
drop policy "see self and leaguemates" on public.profiles;
create policy "signed-in users see profiles" on public.profiles for select to authenticated using (true);

-- ---------------------------------------------------------------- commissioner rules

alter table public.leagues drop constraint leagues_pick_lock_check;
alter table public.leagues
  add constraint leagues_pick_lock_check check (pick_lock in ('kickoff', 'sunday', 'first-game')),
  add column end_week int not null default 18 check (end_week between 1 and 22),
  add column entries_locked boolean not null default false,
  add column entries_close_week int check (entries_close_week between 1 and 22),
  add column show_spreads boolean not null default true,
  add column weekly_tiebreakers text[] not null default '{tiebreak_total,fewest_autopicks}'
    check (weekly_tiebreakers <@ '{tiebreak_total,wins,tiebreak_pick,fewest_autopicks}'),
  add column season_tiebreakers text[] not null default '{weeks_won,wins}'
    check (season_tiebreakers <@ '{weeks_won,wins,fewest_autopicks}'),
  add column week_weights jsonb not null default '{}'::jsonb,
  add column drop_worst int not null default 0 check (drop_worst between 0 and 4);

-- Picks lock at kickoff; with the Sunday deadline, games from the first Sunday kickoff on
-- lock together at that kickoff (Thursday/Saturday games still lock at their own kickoff).
create or replace function public.pick_locked(l uuid, g text) returns boolean
language sql stable security definer set search_path = public as $$
  select now() >= case lg.pick_lock
      when 'first-game' then w.first_kickoff
      when 'sunday' then case when gm.kickoff >= sun.start then sun.start else gm.kickoff end
      else gm.kickoff
    end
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

-- Whether a league still takes new members.
create function public.entries_open(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not lg.entries_locked and (
    lg.entries_close_week is null
    or now() < coalesce((select first_kickoff from weeks where season = lg.season and week = lg.entries_close_week), 'infinity'))
  from leagues lg where lg.id = l
$$;

-- Adds a member (shared by join_league and approved join requests).
create function public.add_member(l uuid, member uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cur_week int;
begin
  select coalesce(max(w.week), 1) into cur_week
  from weeks w join leagues lg on lg.season = w.season and lg.id = l
  where w.first_kickoff <= now();
  insert into league_members (league_id, user_id, start_week) values (l, member, cur_week) on conflict do nothing;
  insert into member_dues (league_id, user_id) values (l, member) on conflict do nothing;
  delete from league_follows where league_id = l and user_id = member;
  update join_requests set status = 'approved', decided_at = now() where league_id = l and user_id = member and status = 'pending';
end $$;
revoke execute on function public.add_member(uuid, uuid) from public, anon, authenticated;

create or replace function public.join_league(code text default null, invite_token text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  l uuid;
  inv invites%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if invite_token is not null then
    select * into inv from invites where token = invite_token;
    if not found then raise exception 'Invite not found'; end if;
    l := inv.league_id;
  else
    select id into l from leagues where invite_code = upper(code);
    if l is null then raise exception 'No league with that code'; end if;
  end if;
  if not is_member(l) and not entries_open(l) then raise exception 'This league is closed to new members'; end if;

  perform add_member(l, auth.uid());
  update invites set status = 'joined', joined_at = now()
    where league_id = l and (token = invite_token
      or email = (select email from auth.users where id = auth.uid()));
  return l;
end $$;

-- ---------------------------------------------------------------- one-step pick submission

-- Submit a whole week at once: every game that is still open must have a pick, plus the
-- tiebreaker guess while that game is open. All or nothing.
create function public.submit_picks(l uuid, season_no int, week_no int, picks jsonb, tiebreak int default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  missing int;
  tb_game text;
begin
  if not is_member(l) then raise exception 'Join the league first'; end if;
  if exists (
    select 1 from jsonb_array_elements(picks) p
    left join games g on g.id = p ->> 'game_id'
    where g.id is null or g.season <> season_no or g.week <> week_no or (p ->> 'side') not in ('home', 'away')
  ) then raise exception 'Some picks are not for this week'; end if;
  if exists (select 1 from jsonb_array_elements(picks) p where pick_locked(l, p ->> 'game_id')) then
    raise exception 'A game has kicked off since you started. Refresh and submit again.';
  end if;
  select count(*) into missing from games g
  where g.season = season_no and g.week = week_no and not pick_locked(l, g.id)
    and not exists (select 1 from jsonb_array_elements(picks) p where p ->> 'game_id' = g.id);
  if missing > 0 then raise exception 'Pick every game to submit (% left)', missing; end if;

  select id into tb_game from games where season = season_no and week = week_no order by kickoff desc, id desc limit 1;
  if tb_game is not null and not pick_locked(l, tb_game) then
    if tiebreak is null or tiebreak not between 0 and 200 then raise exception 'Enter your tiebreaker total'; end if;
    insert into tiebreak_guesses (league_id, user_id, season, week, total) values (l, auth.uid(), season_no, week_no, tiebreak)
      on conflict (league_id, user_id, season, week) do update set total = excluded.total;
  end if;

  insert into picks (league_id, user_id, game_id, side, updated_at)
  select l, auth.uid(), p ->> 'game_id', p ->> 'side', now() from jsonb_array_elements(picks) p
  on conflict (league_id, user_id, game_id) do update set side = excluded.side, updated_at = now();
end $$;

-- ---------------------------------------------------------------- friends

create table public.user_follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

-- Following a league: read-only view of its standings and (after kickoff) its picks.
create table public.league_follows (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (league_id, user_id)
);

create table public.join_requests (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  primary key (league_id, user_id)
);

alter table public.user_follows enable row level security;
alter table public.league_follows enable row level security;
alter table public.join_requests enable row level security;

create policy "own follows" on public.user_follows for select to authenticated
  using (follower_id = auth.uid() or followee_id = auth.uid());
create policy "follow people" on public.user_follows for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow people" on public.user_follows for delete to authenticated using (follower_id = auth.uid());

create function public.is_follower(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from league_follows where league_id = l and user_id = auth.uid())
$$;
create function public.can_view(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_member(l) or is_follower(l)
$$;

create policy "own or commissioner league follows" on public.league_follows for select to authenticated
  using (user_id = auth.uid() or is_commish(league_id));
create policy "follow leagues" on public.league_follows for insert to authenticated
  with check (user_id = auth.uid() and not is_member(league_id));
create policy "unfollow leagues" on public.league_follows for delete to authenticated using (user_id = auth.uid());

create policy "own or commissioner requests" on public.join_requests for select to authenticated
  using (user_id = auth.uid() or is_commish(league_id));

-- Followers can see the league, its members, picks after they lock, and tiebreaker guesses.
drop policy "members read league" on public.leagues;
create policy "members and followers read league" on public.leagues for select to authenticated
  using (can_view(id) or commissioner_id = auth.uid());
drop policy "members see members" on public.league_members;
create policy "members and followers see members" on public.league_members for select to authenticated using (can_view(league_id));
drop policy "read picks" on public.picks;
create policy "read picks" on public.picks for select to authenticated using (
  user_id = auth.uid()
  or (can_view(league_id) and pick_locked(league_id, game_id)
      and (select show_picks_after_lock from leagues where id = league_id)));
drop policy "read guesses" on public.tiebreak_guesses;
create policy "read guesses" on public.tiebreak_guesses for select to authenticated
  using (user_id = auth.uid() or (can_view(league_id) and exists (
    select 1 from weeks w where w.season = tiebreak_guesses.season and w.week = tiebreak_guesses.week
      and w.first_kickoff <= now())));

-- A person's leagues (for their profile), with your relationship to each.
create function public.user_leagues(u uuid)
returns table (id uuid, name text, season int, mode text, member_count bigint, commissioner text, my_status text, open boolean)
language sql stable security definer set search_path = public as $$
  select lg.id, lg.name, lg.season, lg.mode,
    (select count(*) from league_members x where x.league_id = lg.id),
    (select display_name from profiles where id = lg.commissioner_id),
    case
      when exists (select 1 from league_members x where x.league_id = lg.id and x.user_id = auth.uid()) then 'member'
      when exists (select 1 from join_requests r where r.league_id = lg.id and r.user_id = auth.uid() and r.status = 'pending') then 'requested'
      when exists (select 1 from league_follows f where f.league_id = lg.id and f.user_id = auth.uid()) then 'following'
      else null
    end,
    entries_open(lg.id)
  from leagues lg join league_members m on m.league_id = lg.id and m.user_id = u
  where auth.uid() is not null
  order by lg.season desc, lg.name
$$;

create function public.request_join(l uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if is_member(l) then return; end if;
  if not entries_open(l) then raise exception 'This league is closed to new members'; end if;
  insert into join_requests (league_id, user_id) values (l, auth.uid())
    on conflict (league_id, user_id) do update set status = 'pending', created_at = now(), decided_at = null;
end $$;

create function public.decide_join_request(l uuid, member uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_commish(l) then raise exception 'Only the commissioner can answer requests'; end if;
  if approve then
    perform add_member(l, member);
  else
    update join_requests set status = 'declined', decided_at = now() where league_id = l and user_id = member;
  end if;
end $$;
