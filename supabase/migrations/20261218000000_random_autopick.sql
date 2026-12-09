-- Players can choose a random autopick (a fixed coin flip per game).
alter table public.league_members drop constraint if exists league_members_autopick_check;
alter table public.league_members add constraint league_members_autopick_check
  check (autopick in ('favorite', 'underdog', 'home', 'away', 'random'));

create or replace function public.set_entry(l uuid, name text, pick text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member(l) then raise exception 'Join the league first'; end if;
  if name is null or char_length(btrim(name)) not between 2 and 30 then raise exception 'Your league name needs 2 to 30 characters'; end if;
  if pick is null or pick not in ('favorite', 'underdog', 'home', 'away', 'random') then raise exception 'Choose your autopick'; end if;
  if exists (select 1 from league_members where league_id = l and user_id <> auth.uid() and lower(btrim(display_name)) = lower(btrim(name))) then
    raise exception 'Someone in this league already uses that name';
  end if;
  update league_members set display_name = btrim(name), autopick = pick where league_id = l and user_id = auth.uid();
end $$;
