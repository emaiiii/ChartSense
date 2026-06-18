// lib/scoring.ts
// Pure scoring functions (spec §8). No React/Next imports — unit-testable.

import type { Outcome } from './challenge';

// Scoring rewards/penalties per bucket match (spec §4)
export const SCORE_EXACT_VERY = 3;      // Correct "very" tier (very_under/very_over)
export const SCORE_EXACT_INNER = 2;     // Correct inner tier (under/over)
export const SCORE_ADJACENT = 0;        // Adjacent bucket miss (e.g., under vs over)
export const SCORE_OPPOSITE_EXTREME = -2; // Opposite extreme miss (very_over vs very_under)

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

/**
 * Check if two buckets are adjacent in the tier ordering.
 * Adjacent pairs: (very_under, under), (under, over), (over, very_over)
 */
function isAdjacent(a: Outcome, b: Outcome): boolean {
  const pairs: Array<[Outcome, Outcome]> = [
    ['very_under', 'under'],
    ['under', 'over'],
    ['over', 'very_over'],
  ];

  for (const [x, y] of pairs) {
    if ((a === x && b === y) || (a === y && b === x)) {
      return true;
    }
  }
  return false;
}

/**
 * Compute the score for a single guess against the actual outcome.
 * Returns: SCORE_EXACT_VERY (3), SCORE_EXACT_INNER (2), SCORE_ADJACENT (0), or SCORE_OPPOSITE_EXTREME (-2)
 */
export function computeScore(guess: Outcome, actual: Outcome): number {
  // Exact match
  if (guess === actual) {
    // "very" tiers score higher
    if (guess === 'very_under' || guess === 'very_over') {
      return SCORE_EXACT_VERY;
    }
    // Inner tiers (under/over)
    return SCORE_EXACT_INNER;
  }

  // Opposite extremes (very_under vs very_over)
  if ((guess === 'very_under' && actual === 'very_over') ||
      (guess === 'very_over' && actual === 'very_under')) {
    return SCORE_OPPOSITE_EXTREME;
  }

  // Adjacent buckets or other misses
  // (Per spec logic, anything not opposite extreme gets SCORE_ADJACENT)
  return SCORE_ADJACENT;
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
