-- Each member's entry in a league: the name shown in that league and their autopick choice
-- (what to pick for them on a week they forget). Both are asked for when joining.
alter table public.league_members
  add column display_name text check (char_length(btrim(display_name)) between 2 and 30),
  add column autopick text check (autopick in ('favorite', 'underdog', 'home', 'away'));
create unique index league_members_name_idx on public.league_members (league_id, lower(btrim(display_name)));

-- The league's own autopick rule now only switches autopick on or off: any value other than
-- 'loss' means "on", and each member's own choice decides the side.
alter table public.leagues drop constraint if exists leagues_missed_pick_check;
alter table public.leagues add constraint leagues_missed_pick_check check (missed_pick in ('loss', 'favorite', 'home', 'underdog', 'away'));

-- A member sets their own entry (the update policy only lets commissioners change rows).
create function public.set_entry(l uuid, name text, pick text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_member(l) then raise exception 'Join the league first'; end if;
  if name is null or char_length(btrim(name)) not between 2 and 30 then raise exception 'Your league name needs 2 to 30 characters'; end if;
  if pick is null or pick not in ('favorite', 'underdog', 'home', 'away') then raise exception 'Choose your autopick'; end if;
  if exists (select 1 from league_members where league_id = l and user_id <> auth.uid() and lower(btrim(display_name)) = lower(btrim(name))) then
    raise exception 'Someone in this league already uses that name';
  end if;
  update league_members set display_name = btrim(name), autopick = pick where league_id = l and user_id = auth.uid();
end $$;
