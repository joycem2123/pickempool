-- Sample league for demos: 19 made-up players plus the commissioner (by username),
-- with picks and tiebreakers for every finished week of the season and most of this week.
-- Safe to re-run: removes the previous copy first. Made-up players use @example.com emails.
--   Set the commissioner below, then run it in the Supabase SQL editor.
do $$
declare
  commish_username text := 'joycem2123';
  league_name text := 'Sunday Sim League';
  names text[] := array[
    'Mike Hall', 'Tara Nguyen', 'Rachel Woods', 'Dev Patel', 'Chris Romano', 'Alyssa Grant', 'Marcus Bell',
    'Jen Okafor', 'Tom Becker', 'Priya Shah', 'Sam Ortiz', 'Kelly Burke', 'Dan Fischer', 'Leah Kim',
    'Nate Brooks', 'Gina Russo', 'Omar Haddad', 'Becca Lund', 'Jake Murphy'];
  me uuid;
  lg uuid;
  uids uuid[];
  skill float8[];
  u uuid;
  i int;
  wk int;
  g record;
  adj numeric;
  cover text;
  last_game text;
  last_total numeric;
begin
  perform setseed(0.2026);
  select id into me from profiles where username = commish_username;
  if me is null then raise exception 'No user @%', commish_username; end if;

  delete from leagues where name = league_name and commissioner_id = me;
  delete from auth.users where email like 'sim-%@example.com';

  uids := array[me];
  skill := array[0.53];
  for i in 1 .. array_length(names, 1) loop
    u := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated',
            'sim-' || replace(lower(names[i]), ' ', '.') || '@example.com', '', now(),
            '{"provider":"email","providers":["email"]}',
            jsonb_build_object('first_name', split_part(names[i], ' ', 1), 'last_name', split_part(names[i], ' ', 2),
                               'username', replace(lower(names[i]), ' ', '')),
            now(), now());
    uids := uids || u;
    -- Most people hit 45-57% against the spread; a couple are sharp, a couple are cold.
    skill := skill || (0.44 + random() * 0.14 + case when i in (3, 11) then 0.05 when i in (8, 17) then -0.04 else 0 end);
  end loop;

  insert into leagues (name, commissioner_id, season, missed_pick, dues_amount_cents, weekly_tiebreakers)
  values (league_name, me, 2026, 'favorite', 5000, array['tiebreak_total', 'fewest_autopicks'])
  returning id into lg;
  update leagues set start_week = 1 where id = lg;
  insert into league_members (league_id, user_id, role, start_week)
  select lg, x, 'member', 1 from unnest(uids[2:]) x
  on conflict do nothing;
  update league_members set start_week = 1 where league_id = lg;
  -- Sim players have already finished joining: a name in the league and an autopick.
  update league_members m set display_name = p.display_name, autopick = 'favorite'
    from profiles p where p.id = m.user_id and m.league_id = lg and m.user_id <> all (uids[1:2]);

  for wk in 1 .. 13 loop
    select g2.id, ll.total into last_game, last_total
    from games g2 left join locked_lines ll on ll.game_id = g2.id
    where g2.season = 2026 and g2.week = wk order by g2.kickoff desc, g2.id desc limit 1;

    for i in 1 .. array_length(uids, 1) loop
      -- About 1 in 30 player-weeks, someone forgets: autopick fills Sunday and Monday.
      if i > 1 and random() < 0.035 then continue; end if;
      for g in
        select g2.id, g2.home_score - g2.away_score as margin, ll.home_spread h, ll.moneyline_favorite mf
        from games g2 join locked_lines ll on ll.game_id = g2.id
        where g2.season = 2026 and g2.week = wk and g2.status = 'final'
      loop
        -- League default: no pushes, half point to the underdog (matches the engine).
        adj := case when g.h <> trunc(g.h) then g.h when g.h > 0 then g.h + 0.5 when g.h < 0 then g.h - 0.5
                    when g.mf = 'away' then 0.5 else -0.5 end;
        cover := case when g.margin + adj > 0 then 'home' else 'away' end;
        insert into picks (league_id, user_id, game_id, side)
        values (lg, uids[i], g.id,
                case when random() < skill[i] then cover when cover = 'home' then 'away' else 'home' end);
      end loop;
      insert into tiebreak_guesses (league_id, user_id, season, week, total)
      values (lg, uids[i], 2026, wk, greatest(10, round(coalesce(last_total, 44) + (random() - 0.5) * 22)));
    end loop;
  end loop;

  -- This week: most players have submitted already (hidden from others until each game locks).
  select g2.id, ll.total into last_game, last_total
  from games g2 left join locked_lines ll on ll.game_id = g2.id
  where g2.season = 2026 and g2.week = 14 order by g2.kickoff desc, g2.id desc limit 1;
  for i in 2 .. array_length(uids, 1) loop
    if random() < 0.25 then continue; end if;
    insert into picks (league_id, user_id, game_id, side)
    select lg, uids[i], g2.id, case when random() < 0.5 then 'home' else 'away' end
    from games g2 where g2.season = 2026 and g2.week = 14;
    insert into tiebreak_guesses (league_id, user_id, season, week, total)
    values (lg, uids[i], 2026, 14, round(coalesce(last_total, 44) + (random() - 0.5) * 20));
  end loop;
end $$;
