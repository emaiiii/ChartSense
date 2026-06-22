-- ChartSense — Supabase schema (spec §8).
-- HOW TO RUN: open your Supabase project -> SQL Editor -> New query, paste this
-- whole file, and Run. It is idempotent (safe to re-run). Requires the default
-- `auth.users` table (always present) and pgcrypto's gen_random_uuid (available
-- by default on Supabase Postgres).
--
-- The `attempts` table is the single source of truth for a signed-in user's
-- streak/accuracy — those are COMPUTED from these rows via lib/scoring.ts, never
-- stored as aggregates.

create table if not exists public.attempts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  challenge_id text not null,
  guess        text not null,
  correct      boolean not null,
  created_at   timestamptz not null default now()
);

-- Fast per-user, chronological reads (loadAttempts orders by created_at).
create index if not exists attempts_user_created_idx
  on public.attempts (user_id, created_at);

-- Row Level Security: a user may only ever see and insert THEIR OWN attempts.
alter table public.attempts enable row level security;

-- INSERT: the row being written must belong to the caller.
drop policy if exists "attempts_insert_own" on public.attempts;
create policy "attempts_insert_own"
  on public.attempts
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- SELECT: a user can read only their own attempts.
drop policy if exists "attempts_select_own" on public.attempts;
create policy "attempts_select_own"
  on public.attempts
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- daily_results — the anonymous daily leaderboard (spec §4, v1.4).
-- DORMANT this sprint: Supabase is not connected, so the board runs on the local
-- synthetic field (lib/leaderboard.ts). This table activates with ZERO caller
-- changes once Supabase is configured. NO user_id this sprint — results are
-- anonymous and ephemeral (one UTC day). It stores the minimum needed to rank a
-- board and NEVER anything answer-revealing beyond `score`.
-- ---------------------------------------------------------------------------
create table if not exists public.daily_results (
  id            uuid primary key default gen_random_uuid(),
  date_key      text not null,
  challenge_id  text not null,
  score         int not null,
  display_label text not null default 'Anonymous',
  created_at    timestamptz not null default now()
);

-- Fast per-day board reads, ranked by score then time (tie-break by created_at).
create index if not exists daily_results_date_score_idx
  on public.daily_results (date_key, score desc, created_at);

-- Row Level Security: anyone may add to today's board; reads expose ONLY the
-- board-safe columns. There is no user_id to scope by — the board is public and
-- anonymous by design (spec §4). Integrity hardening arrives with accounts (§11).
alter table public.daily_results enable row level security;

-- INSERT: open to anonymous + authenticated (no signed-in user this sprint).
-- The app only ever writes board-safe fields; nothing answer-revealing is stored.
drop policy if exists "daily_results_insert_any" on public.daily_results;
create policy "daily_results_insert_any"
  on public.daily_results
  for insert
  to anon, authenticated
  with check (true);

-- SELECT: anyone may read the board. The RLS USING clause cannot restrict which
-- COLUMNS are returned, so the app's read in lib/leaderboard.ts selects ONLY
-- date_key/challenge_id/score/display_label/created_at and never surfaces
-- guess/outcome/future/bucket (those columns do not exist on this table at all).
drop policy if exists "daily_results_select_any" on public.daily_results;
create policy "daily_results_select_any"
  on public.daily_results
  for select
  to anon, authenticated
  using (true);
