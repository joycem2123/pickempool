-- PickPool initial schema
-- Lines and scores are shared by every league; each league only stores its rules and its members' picks.

create extension if not exists citext;

-- ---------------------------------------------------------------- people

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url text,
  created_at timestamptz not null default now()
);

-- Create a profile for every new sign-up (name from sign-up metadata, else the email's first part).
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'Player'));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- NFL data (written only by server functions)

create table public.weeks (
  season int not null,
  week int not null check (week between 1 and 22),
  first_kickoff timestamptz not null,
  lines_lock_at timestamptz not null,          -- Tuesday 12:00 PM ET before first_kickoff
  lines_locked_at timestamptz,                 -- set when the lock job has run
  primary key (season, week)
);

create table public.games (
  id text primary key,                         -- The Odds API event id
  season int not null,
  week int not null,
  home_team text not null,
  away_team text not null,
  kickoff timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'final')),
  home_score int,
  away_score int,
  updated_at timestamptz not null default now(),
  foreign key (season, week) references public.weeks (season, week)
);
create index games_week_idx on public.games (season, week);

-- The line captured at the Tuesday lock, exactly as posted (Caesars, else the backup book).
create table public.locked_lines (
  game_id text primary key references public.games (id) on delete cascade,
  home_spread numeric(4, 1) not null,
  moneyline_favorite text check (moneyline_favorite in ('home', 'away')),
  source text not null,                        -- bookmaker key, e.g. williamhill_us
  captured_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- leagues

create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  invite_code text not null unique default upper(substr(md5(random()::text), 1, 6)),
  commissioner_id uuid not null references public.profiles (id),
  season int not null,
  mode text not null default 'ats' check (mode in ('ats', 'su')),
  no_push boolean not null default true,
  half_point_to text not null default 'underdog' check (half_point_to in ('underdog', 'favorite')),
  points_per_win numeric(3, 1) not null default 1,
  push_points numeric(3, 1) not null default 0.5,
  tie_points numeric(3, 1) not null default 0.5,
  pick_lock text not null default 'kickoff' check (pick_lock in ('kickoff', 'first-game')),
  missed_pick text not null default 'loss' check (missed_pick in ('loss', 'favorite', 'home')),
  tiebreaker text not null default 'closest' check (tiebreaker in ('closest', 'closest-without-going-over')),
  show_picks_after_lock boolean not null default true,
  members_can_invite boolean not null default false,
  dues_amount_cents int check (dues_amount_cents >= 0),
  fee_status text not null default 'unpaid' check (fee_status in ('unpaid', 'paid')),
  created_at timestamptz not null default now()
);

create table public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('commissioner', 'co_commissioner', 'member')),
  start_week int not null default 1,           -- joined mid-season: earlier weeks score 0
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index league_members_user_idx on public.league_members (user_id);

-- Dues the commissioner collects offline. Kept apart from league_members so members only see their own.
create table public.member_dues (
  league_id uuid not null,
  user_id uuid not null,
  paid boolean not null default false,
  note text check (char_length(note) <= 80),
  marked_by uuid references public.profiles (id),
  marked_at timestamptz,
  primary key (league_id, user_id),
  foreign key (league_id, user_id) references public.league_members (league_id, user_id) on delete cascade
);

create table public.dues_log (
  id bigint generated always as identity primary key,
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null,
  paid boolean not null,
  note text,
  marked_by uuid not null,
  marked_at timestamptz not null default now()
);

-- The PickPool league fee the commissioner pays (recorded from RevenueCat webhooks).
create table public.league_payments (
  id bigint generated always as identity primary key,
  league_id uuid not null references public.leagues (id) on delete cascade,
  payer_id uuid not null references public.profiles (id),
  amount_cents int not null,
  currency text not null default 'USD',
  provider text not null default 'revenuecat',
  provider_ref text not null unique,
  paid_at timestamptz not null default now()
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  email citext not null,
  first_name text,
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  status text not null default 'queued'
    check (status in ('queued', 'sent', 'opened', 'signed_up', 'joined', 'bounced', 'failed')),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  opened_at timestamptz,
  joined_at timestamptz,
  reminder_count int not null default 0,
  last_error text,
  unique (league_id, email)
);

-- ---------------------------------------------------------------- picks

create table public.picks (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  game_id text not null references public.games (id) on delete cascade,
  side text not null check (side in ('home', 'away')),
  updated_at timestamptz not null default now(),
  primary key (league_id, user_id, game_id)
);

create table public.tiebreak_guesses (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  season int not null,
  week int not null,
  total int not null check (total between 0 and 200),
  primary key (league_id, user_id, season, week)
);

-- ---------------------------------------------------------------- helpers (security definer, bypass RLS)

create function public.is_member(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from league_members where league_id = l and user_id = auth.uid())
$$;

create function public.is_commish(l uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from league_members
                 where league_id = l and user_id = auth.uid() and role in ('commissioner', 'co_commissioner'))
$$;

-- Whether picks on a game are locked for a league (at kickoff, or at the week's first kickoff).
create function public.pick_locked(l uuid, g text) returns boolean
language sql stable security definer set search_path = public as $$
  select case lg.pick_lock
    when 'first-game' then now() >= w.first_kickoff
    else now() >= gm.kickoff
  end or gm.status <> 'scheduled'
  from games gm
  join weeks w on w.season = gm.season and w.week = gm.week
  join leagues lg on lg.id = l
  where gm.id = g
$$;

create function public.shares_league(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from league_members a join league_members b on a.league_id = b.league_id
    where a.user_id = auth.uid() and b.user_id = other)
$$;

-- The commissioner becomes the first member of a league they create.
create function public.handle_new_league() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into league_members (league_id, user_id, role) values (new.id, new.commissioner_id, 'commissioner');
  insert into member_dues (league_id, user_id) values (new.id, new.commissioner_id);
  return new;
end $$;

create trigger on_league_created after insert on public.leagues
  for each row execute function public.handle_new_league();

-- Join by 6-letter code (or invite token). Returns the league id.
create function public.join_league(code text default null, invite_token text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  l uuid;
  inv invites%rowtype;
  cur_week int;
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

  select coalesce(max(w.week), 1) into cur_week
  from weeks w join leagues lg on lg.season = w.season and lg.id = l
  where w.first_kickoff <= now();

  insert into league_members (league_id, user_id, start_week) values (l, auth.uid(), cur_week)
    on conflict do nothing;
  insert into member_dues (league_id, user_id) values (l, auth.uid()) on conflict do nothing;
  update invites set status = 'joined', joined_at = now()
    where league_id = l and (token = invite_token
      or email = (select email from auth.users where id = auth.uid()));
  return l;
end $$;

-- Commissioner marks a member paid / unpaid (offline dues) and logs it.
create function public.set_dues(l uuid, member uuid, is_paid boolean, dues_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_commish(l) then raise exception 'Only the commissioner can update dues'; end if;
  insert into member_dues (league_id, user_id, paid, note, marked_by, marked_at)
    values (l, member, is_paid, dues_note, auth.uid(), now())
    on conflict (league_id, user_id) do update
      set paid = excluded.paid, note = excluded.note, marked_by = excluded.marked_by, marked_at = excluded.marked_at;
  insert into dues_log (league_id, user_id, paid, note, marked_by) values (l, member, is_paid, dues_note, auth.uid());
end $$;

-- ---------------------------------------------------------------- row-level security

alter table public.profiles enable row level security;
alter table public.weeks enable row level security;
alter table public.games enable row level security;
alter table public.locked_lines enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.member_dues enable row level security;
alter table public.dues_log enable row level security;
alter table public.league_payments enable row level security;
alter table public.invites enable row level security;
alter table public.picks enable row level security;
alter table public.tiebreak_guesses enable row level security;

create policy "see self and leaguemates" on public.profiles for select to authenticated
  using (id = auth.uid() or shares_league(id));
create policy "edit own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- NFL data: readable by everyone signed in; only the service role (server functions) writes.
create policy "read weeks" on public.weeks for select to authenticated using (true);
create policy "read games" on public.games for select to authenticated using (true);
create policy "read locked lines" on public.locked_lines for select to authenticated using (true);

create policy "members read league" on public.leagues for select to authenticated
  using (is_member(id) or commissioner_id = auth.uid());
create policy "create league as commissioner" on public.leagues for insert to authenticated
  with check (commissioner_id = auth.uid());
create policy "commissioners edit league" on public.leagues for update to authenticated
  using (is_commish(id)) with check (is_commish(id));
create policy "commissioner deletes league" on public.leagues for delete to authenticated
  using (commissioner_id = auth.uid());

create policy "members see members" on public.league_members for select to authenticated using (is_member(league_id));
create policy "commissioners manage members" on public.league_members for update to authenticated
  using (is_commish(league_id)) with check (is_commish(league_id));
create policy "leave or be removed" on public.league_members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'commissioner') or is_commish(league_id));

-- Members see only their own dues; commissioners see everyone's. Writes go through set_dues().
create policy "own or commissioner dues" on public.member_dues for select to authenticated
  using (user_id = auth.uid() or is_commish(league_id));
create policy "commissioner dues log" on public.dues_log for select to authenticated using (is_commish(league_id));
create policy "commissioner sees payments" on public.league_payments for select to authenticated using (is_commish(league_id));

create policy "commissioner reads invites" on public.invites for select to authenticated using (is_commish(league_id));
create policy "commissioner creates invites" on public.invites for insert to authenticated
  with check (created_by = auth.uid() and (is_commish(league_id)
    or (is_member(league_id) and (select members_can_invite from leagues where id = league_id))));
create policy "commissioner removes invites" on public.invites for delete to authenticated using (is_commish(league_id));

-- Picks: your own always; others' only once that game is locked and the league shows picks.
create policy "read picks" on public.picks for select to authenticated using (
  user_id = auth.uid()
  or (is_member(league_id) and pick_locked(league_id, game_id)
      and (select show_picks_after_lock from leagues where id = league_id)));
create policy "make own picks before lock" on public.picks for insert to authenticated
  with check (user_id = auth.uid() and is_member(league_id) and not pick_locked(league_id, game_id));
create policy "change own picks before lock" on public.picks for update to authenticated
  using (user_id = auth.uid() and not pick_locked(league_id, game_id))
  with check (user_id = auth.uid() and not pick_locked(league_id, game_id));
create policy "remove own picks before lock" on public.picks for delete to authenticated
  using (user_id = auth.uid() and not pick_locked(league_id, game_id));

-- Others' tiebreaker guesses show once the week has kicked off.
create policy "read guesses" on public.tiebreak_guesses for select to authenticated
  using (user_id = auth.uid() or (is_member(league_id) and exists (
    select 1 from weeks w where w.season = tiebreak_guesses.season and w.week = tiebreak_guesses.week
      and w.first_kickoff <= now())));
create policy "own guesses before kickoff" on public.tiebreak_guesses for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and is_member(league_id) and exists (
    select 1 from weeks w where w.season = tiebreak_guesses.season and w.week = tiebreak_guesses.week
      and w.first_kickoff > now()));

-- Live updates for scores and picks.
alter publication supabase_realtime add table public.games, public.picks;

-- Server-only helper used by send-invites.
create function public.increment_invite_reminders(invite uuid) returns void
language sql security definer set search_path = public as $$
  update invites set reminder_count = reminder_count + 1 where id = invite
$$;
revoke execute on function public.increment_invite_reminders(uuid) from public, anon, authenticated;
