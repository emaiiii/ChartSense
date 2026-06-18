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
