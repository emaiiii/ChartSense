// lib/scoring.ts
// Pure scoring functions (spec §8). No React/Next imports — unit-testable.

import type { Outcome } from './challenge';

// Scoring for ORDINAL quartile buckets (Gate 3). The four buckets are ordered
// very_under < under < over < very_over, so being "one bucket off" is much
// better than calling the opposite extreme. Credit scales with ordinal distance
// between guess and actual:
//   distance 0 (exact):       full credit — +3 on a "very" tier (a confident,
//                             specific extreme call), +2 on an inner tier.
//   distance 1 (adjacent):    partial credit, +1 (right direction, off by one).
//   distance 2:               no credit, 0.
//   distance 3 (opposite      penalty, -2 (called much bigger; it was much
//   extreme):                 smaller, or vice-versa).
export const SCORE_EXACT_VERY = 3;
export const SCORE_EXACT_INNER = 2;
export const SCORE_ADJACENT = 1;        // off by one bucket — partial credit
export const SCORE_FAR = 0;             // off by two buckets — no credit
export const SCORE_OPPOSITE_EXTREME = -2; // very_over vs very_under — penalty

// Bucket ordering, low move -> high move. Ordinal distance = |index difference|.
const BUCKET_ORDER: Outcome[] = ['very_under', 'under', 'over', 'very_over'];

export interface Attempt {
  guess: Outcome;
  correct: boolean;
  score?: number; // points earned for this guess
}

export interface Stats {
  total: number;
  correct: number;
  streak: number; // current streak (consecutive correct, most recent first)
  accuracy: number; // integer percent 0..100
}

/** Ordinal distance between two buckets (0..3). */
function bucketDistance(a: Outcome, b: Outcome): number {
  return Math.abs(BUCKET_ORDER.indexOf(a) - BUCKET_ORDER.indexOf(b));
}

/**
 * Compute the score for a single guess against the actual outcome, by ordinal
 * distance between the two quartile buckets:
 *   0 -> SCORE_EXACT_VERY (3) on a very_* tier, else SCORE_EXACT_INNER (2)
 *   1 -> SCORE_ADJACENT (1)        (partial credit, off by one bucket)
 *   2 -> SCORE_FAR (0)             (no credit)
 *   3 -> SCORE_OPPOSITE_EXTREME (-2) (penalty for the opposite extreme)
 */
export function computeScore(guess: Outcome, actual: Outcome): number {
  const d = bucketDistance(guess, actual);
  if (d === 0) {
    return guess === 'very_under' || guess === 'very_over'
      ? SCORE_EXACT_VERY
      : SCORE_EXACT_INNER;
  }
  if (d === 1) return SCORE_ADJACENT;
  if (d === 2) return SCORE_FAR;
  return SCORE_OPPOSITE_EXTREME; // d === 3
}

/** Exact bucket match only (used for correctness and streak) */
export function isCorrect(guess: Outcome, outcome: Outcome): boolean {
  return guess === outcome;
}

/** Accuracy as an integer percent. 0 attempts => 0. */
export function accuracy(correct: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((correct / total) * 100);
}

/**
 * Current streak: walk attempts newest-first, counting consecutive correct.
 * A streak increments on correct and resets to 0 on the first incorrect.
 * `attempts` is expected oldest -> newest (chronological); we read from the end.
 *
 * TODO(decision): Whether adjacent-bucket counts as correct for streak purposes - default to exact-bucket only
 */
export function currentStreak(attempts: Attempt[]): number {
  let streak = 0;
  for (let i = attempts.length - 1; i >= 0; i--) {
    if (attempts[i].correct) streak++;
    else break;
  }
  return streak;
}

/** Fold a chronological attempt list into the displayed stats. */
export function computeStats(attempts: Attempt[]): Stats {
  const total = attempts.length;
  const correct = attempts.reduce((n, a) => n + (a.correct ? 1 : 0), 0);
  return {
    total,
    correct,
    streak: currentStreak(attempts),
    accuracy: accuracy(correct, total),
  };
}

/**
 * Apply a single new attempt to existing stats (incremental update for the UI
 * without re-folding the whole history). Streak increments on correct, resets
 * to 0 on incorrect.
 */
export function applyAttempt(prev: Stats, correct: boolean): Stats {
  const total = prev.total + 1;
  const correctCount = prev.correct + (correct ? 1 : 0);
  return {
    total,
    correct: correctCount,
    streak: correct ? prev.streak + 1 : 0,
    accuracy: accuracy(correctCount, total),
  };
}

export const EMPTY_STATS: Stats = { total: 0, correct: 0, streak: 0, accuracy: 0 };
