// lib/stats.ts
// Persistence helpers for signed-in users (spec §8). These translate between the
// DB-shaped `attempts` rows and the pure `Attempt[]` the scoring layer expects.
// IMPORTANT: streak/accuracy are NOT reimplemented here — they always come from
// computeStats() in lib/scoring.ts. This module only does the I/O + mapping.

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Outcome } from './challenge';
import type { Attempt } from './scoring';
import { OUTCOMES } from './constants';

// Shape of a row in the `attempts` table (see supabase/schema.sql).
export interface AttemptRow {
  challenge_id: string;
  guess: string;
  correct: boolean;
  created_at: string;
}

function isOutcome(v: unknown): v is Outcome {
  return typeof v === 'string' && (OUTCOMES as readonly string[]).includes(v);
}

/**
 * Map raw DB rows -> Attempt[] in chronological (oldest -> newest) order, which
 * is exactly what computeStats() expects (it reads the streak from the end).
 * Pure and exported so it can be unit-tested without a live DB.
 */
export function rowsToAttempts(rows: AttemptRow[]): Attempt[] {
  return [...rows]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((r) => ({
      // guess is constrained to Outcome by an app-side check; fall back to the
      // row's value only when it's a valid outcome (defensive against bad data).
      guess: isOutcome(r.guess) ? r.guess : 'sideways',
      correct: r.correct,
    }));
}

/**
 * Load a user's attempts and return them oldest -> newest as Attempt[].
 * On any error (or a null client) returns [] so the UI degrades to "no stats yet"
 * rather than crashing. Pass these straight into computeStats() for display.
 */
export async function loadAttempts(
  supabase: SupabaseClient | null,
  userId: string,
): Promise<Attempt[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('attempts')
    .select('challenge_id, guess, correct, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
  if (error || !data) return [];
  return rowsToAttempts(data as AttemptRow[]);
}

/**
 * Best-effort insert of one attempt. Never throws — a DB failure must not block
 * the user (the grade has already been shown). Returns true on success.
 */
export async function recordAttempt(
  supabase: SupabaseClient | null,
  args: { userId: string; challengeId: string; guess: Outcome; correct: boolean },
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('attempts').insert({
      user_id: args.userId,
      challenge_id: args.challengeId,
      guess: args.guess,
      correct: args.correct,
    });
    return !error;
  } catch {
    return false;
  }
}
