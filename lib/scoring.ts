// lib/scoring.ts
// Pure scoring functions (spec §8). No React/Next imports — unit-testable.

import type { Outcome } from './challenge';

export interface Attempt {
  guess: Outcome;
  correct: boolean;
}

export interface Stats {
  total: number;
  correct: number;
  streak: number; // current streak (consecutive correct, most recent first)
  accuracy: number; // integer percent 0..100
}

/** correct = guess === outcome */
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
