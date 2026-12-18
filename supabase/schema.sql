-- Reflex Blade leaderboard. Paste into the Supabase SQL editor and run once.
--
-- One row per device and mode. A "device" is a random id made up by the game
-- on first launch. No IP address, location or hardware details are stored.

create table if not exists public.scores (
  device     uuid        not null,
  mode       text        not null check (mode in ('classic', 'blitz')),
  name       text        not null check (name ~ '^[A-Z][a-z]{2,11} [A-Z][a-z]{2,11} [0-9]{3}$'),
  score      integer     not null check (score between 1 and 100000),
  updated_at timestamptz not null default now(),
  primary key (device, mode)
);

create index if not exists scores_by_rank on public.scores (mode, score desc, updated_at);

-- No policies on purpose: browsers cannot touch the table directly, only
-- through the two functions below. Device ids are therefore never readable,
-- so nobody can overwrite somebody else's score.
alter table public.scores enable row level security;
revoke all on public.scores from anon, authenticated;

create or replace function public.submit_score(p_device uuid, p_name text, p_mode text, p_score integer)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.scores as s (device, mode, name, score)
  values (p_device, p_mode, p_name, p_score)
  on conflict (device, mode) do update
    set score = excluded.score, name = excluded.name, updated_at = now()
    where excluded.score > s.score;
$$;

create or replace function public.top_scores(p_mode text)
returns table (name text, score integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.name, s.score
  from public.scores s
  where s.mode = p_mode
  order by s.score desc, s.updated_at
  limit 10;
$$;

revoke execute on function public.submit_score(uuid, text, text, integer) from public;
revoke execute on function public.top_scores(text) from public;
grant execute on function public.submit_score(uuid, text, text, integer) to anon;
grant execute on function public.top_scores(text) to anon;
