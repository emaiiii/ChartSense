// lib/dailyState.ts
// Client-side persistence for the anonymous daily challenge (spec §6, §7 step 6).
// Mirrors lib/journal.ts's Option-A pattern exactly: state lives PURELY in
// localStorage (no Supabase, no server contract change) with the same
// read-parse-guard / write-try-catch shape. There is NO account here — this is
// the ephemeral client-side source of truth for "did I answer today, what did I
// get, and under what name" so a reload restores the completed state and the
// user's place on the board (spec §4: "tracked client-side so a reload shows
// their completed state and their place on the board").
//
// SPOILER-SAFETY: this stores only the user's OWN result (guess + the graded
// AnswerResult they already saw) keyed by date + challenge id. It is written
// AFTER the POST reveal, so persisting never depends on (and never pre-fetches)
// the answer — the no-leak flow is preserved.

import type { AnswerResult, Outcome } from './challenge';

// One day's completed daily, keyed by UTC date. Stored only after the user has
// answered, so `result` is always a real graded AnswerResult they have seen.
export interface DailyState {
  dateKey: string; // UTC YYYY-MM-DD this state belongs to
  challengeId: string; // the daily challenge id answered that day
  guess: Outcome; // the bucket the user picked
  result: AnswerResult; // the graded reveal (future/outcome already seen)
  displayLabel: string; // ephemeral arcade name shown on the board ("Anonymous" default)
  ts: number; // epoch ms when answered (caller-supplied)
}

const STORE_KEY = 'chartsense:daily';

/** Read the saved daily state. SSR-safe; corrupt/unavailable storage yields null. */
export function readDailyState(): DailyState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    // Guard the minimum shape we depend on; anything else is treated as absent.
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as DailyState).dateKey === 'string' &&
      typeof (parsed as DailyState).challengeId === 'string' &&
      (parsed as DailyState).result
    ) {
      return parsed as DailyState;
    }
    return null;
  } catch {
    return null;
  }
}

/** Persist today's completed daily state. Non-fatal on unavailable storage. */
export function writeDailyState(state: DailyState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
  } catch {
    // localStorage unavailable (private mode / quota) — non-fatal.
  }
}

/**
 * Return the saved state ONLY if it belongs to today's challenge. A stored state
 * from a previous UTC day (or a different challenge id) is stale — the daily has
 * rolled — so the caller starts fresh. Pure given (dateKey, challengeId) so the
 * answered-gate decision is testable without touching localStorage.
 */
export function dailyStateFor(
  dateKey: string,
  challengeId: string,
): DailyState | null {
  const saved = readDailyState();
  if (!saved) return null;
  if (saved.dateKey !== dateKey || saved.challengeId !== challengeId) return null;
  return saved;
}
