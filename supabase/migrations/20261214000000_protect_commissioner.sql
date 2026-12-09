-- Co-commissioners manage members, but can't demote or remove the league's commissioner,
-- or make anyone else the commissioner.
drop policy "commissioners manage members" on public.league_members;
create policy "commissioners manage members" on public.league_members for update to authenticated
  using (is_commish(league_id) and user_id <> (select commissioner_id from leagues where id = league_id))
  with check (is_commish(league_id) and role <> 'commissioner');

drop policy "leave or be removed" on public.league_members;
create policy "leave or be removed" on public.league_members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'commissioner')
    or (is_commish(league_id) and user_id <> (select commissioner_id from leagues where id = league_id)));
