-- Weekly and season-to-date stories, written once per league and week by the league-story function.
create table public.league_stories (
  league_id uuid not null references public.leagues (id) on delete cascade,
  season int not null,
  kind text not null check (kind in ('week', 'season')),
  -- For 'week': the week told. For 'season': the last final week it covers.
  week int not null,
  headline text not null,
  body text not null,
  -- 'claude' when written by Claude, 'template' for the plain built-in version.
  source text not null default 'claude',
  created_at timestamptz not null default now(),
  primary key (league_id, season, kind, week)
);

alter table public.league_stories enable row level security;
-- Members read their league's stories. Only the function (service role) writes them.
create policy "members read stories" on public.league_stories for select to authenticated using (is_member(league_id));
