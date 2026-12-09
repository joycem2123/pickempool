-- Invite people already on PickPool straight from the app (friends or search), without
-- needing their email. They see the invite on Home and join with one tap.
create table public.user_invites (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
alter table public.user_invites enable row level security;
create policy "see your invites" on public.user_invites for select to authenticated
  using (user_id = auth.uid() or is_commish(league_id));
create policy "decline or cancel" on public.user_invites for delete to authenticated
  using (user_id = auth.uid() or is_commish(league_id));

-- Commissioners invite app users (skips anyone already in the league).
create function public.invite_users(l uuid, users uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_commish(l) then raise exception 'Only the commissioner can invite'; end if;
  insert into user_invites (league_id, user_id, invited_by)
  select l, u, auth.uid() from unnest(users) u
  where exists (select 1 from profiles where id = u)
    and not exists (select 1 from league_members where league_id = l and user_id = u)
  on conflict do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- The invitee accepts: joins the league (even past the entry deadline, since they were invited).
create function public.accept_user_invite(l uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from user_invites where league_id = l and user_id = auth.uid()) then
    raise exception 'Invite not found';
  end if;
  if (select entries_locked from leagues where id = l) then raise exception 'This league is closed to new members'; end if;
  perform add_member(l, auth.uid());
  delete from user_invites where league_id = l and user_id = auth.uid();
end $$;

-- The invitee sees which league and who invited them.
create function public.my_user_invites() returns table (league_id uuid, league_name text, invited_by_name text, member_count int, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ui.league_id, lg.name, p.display_name,
    (select count(*)::int from league_members m where m.league_id = ui.league_id), ui.created_at
  from user_invites ui
  join leagues lg on lg.id = ui.league_id
  join profiles p on p.id = ui.invited_by
  where ui.user_id = auth.uid()
  order by ui.created_at desc
$$;
