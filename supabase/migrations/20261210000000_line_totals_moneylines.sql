-- Totals and moneylines captured with the Tuesday lock, for projected scores and win probability.
alter table public.locked_lines
  add column total numeric(4, 1),
  add column home_moneyline integer,
  add column away_moneyline integer;
