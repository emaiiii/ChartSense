// lib/journal.ts
// Option A storage: reasoning notes live PURELY in localStorage (no Supabase, no
// server contract change). Mirrors the daily-history pattern in app/daily/page.tsx
// (read-parse-guard / write-try-catch). Notes are captured client-side BEFORE the
// answer, so saving never depends on the server's future/outcome (no-leak rule #1).
//
// Pure transforms here take `ts` from the caller — no Date.now/Math.random inside,
// so the upsert/merge logic stays unit-testable.

import type { Outcome } from './challenge';

// One saved note, keyed by challenge id. guess/correct/outcome are nullable so a
// note can be saved while still UNANSWERED (the common path) and enriched later.
export interface JournalEntry {
  challengeId: string;
  guess: Outcome | null;
  correct: boolean | null;
  outcome: Outcome | null;
  reasoning: string;
  ts: number; // caller-supplied epoch ms (kept out of pure transforms)
}

const STORE_KEY = 'chartsense:journal';

/** Read all entries. SSR-safe; corrupt/unavailable storage yields []. */
export function readJournal(): JournalEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as JournalEntry[]) : [];
  } catch {
    return [];
  }
}

function writeJournal(entries: JournalEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(entries));
  } catch {
    // localStorage unavailable (private mode / quota) — non-fatal.
  }
}

/**
 * Pure merge: replace any existing entry for entry.challengeId, else append.
 * Exported so the upsert is testable without touching localStorage.
 */
export function mergeEntry(entries: JournalEntry[], entry: JournalEntry): JournalEntry[] {
  const idx = entries.findIndex((e) => e.challengeId === entry.challengeId);
  if (idx === -1) return [...entries, entry];
  const next = entries.slice();
  next[idx] = entry;
  return next;
}

/** Insert-or-update the note for entry.challengeId, persisting to localStorage. */
export function upsertEntry(entry: JournalEntry): void {
  writeJournal(mergeEntry(readJournal(), entry));
}

/** Look up a saved note by challenge id (used to restore reasoning on nav). */
export function getEntry(challengeId: string): JournalEntry | undefined {
  return readJournal().find((e) => e.challengeId === challengeId);
}

/**
 * Post-answer: if a note already exists for this challenge, fold in the verdict
 * (guess/correct/outcome). No-op when no note was saved (saving is explicit), so
 * answering without a note never creates one. `ts` is caller-supplied. Shared by
 * the practice + daily pages so the enrichment logic lives in one place.
 */
export function enrichEntryWithVerdict(
  challengeId: string,
  guess: Outcome,
  correct: boolean,
  outcome: Outcome,
  ts: number,
): void {
  const existing = getEntry(challengeId);
  if (!existing) return;
  upsertEntry({ ...existing, guess, correct, outcome, ts });
}
