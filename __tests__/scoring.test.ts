// __tests__/scoring.test.ts
// Unit tests for the tiered scoring system (spec §4)

import { describe, it, expect } from 'vitest';
import {
  computeScore,
  isCorrect,
  currentStreak,
  computeStats,
  applyAttempt,
  SCORE_EXACT_VERY,
  SCORE_EXACT_INNER,
  SCORE_ADJACENT,
  SCORE_FAR,
  SCORE_OPPOSITE_EXTREME,
  EMPTY_STATS,
  type Attempt,
} from '@/lib/scoring';
import type { Outcome } from '@/lib/challenge';

describe('computeScore', () => {
  describe('exact matches', () => {
    it('scores SCORE_EXACT_VERY (3) for very_under exact match', () => {
      expect(computeScore('very_under', 'very_under')).toBe(SCORE_EXACT_VERY);
      expect(computeScore('very_under', 'very_under')).toBe(3);
    });

    it('scores SCORE_EXACT_VERY (3) for very_over exact match', () => {
      expect(computeScore('very_over', 'very_over')).toBe(SCORE_EXACT_VERY);
      expect(computeScore('very_over', 'very_over')).toBe(3);
    });

    it('scores SCORE_EXACT_INNER (2) for under exact match', () => {
      expect(computeScore('under', 'under')).toBe(SCORE_EXACT_INNER);
      expect(computeScore('under', 'under')).toBe(2);
    });

    it('scores SCORE_EXACT_INNER (2) for over exact match', () => {
      expect(computeScore('over', 'over')).toBe(SCORE_EXACT_INNER);
      expect(computeScore('over', 'over')).toBe(2);
    });
  });

  describe('opposite extremes', () => {
    it('scores SCORE_OPPOSITE_EXTREME (-2) for very_under vs very_over', () => {
      expect(computeScore('very_under', 'very_over')).toBe(SCORE_OPPOSITE_EXTREME);
      expect(computeScore('very_under', 'very_over')).toBe(-2);
    });

    it('scores SCORE_OPPOSITE_EXTREME (-2) for very_over vs very_under', () => {
      expect(computeScore('very_over', 'very_under')).toBe(SCORE_OPPOSITE_EXTREME);
      expect(computeScore('very_over', 'very_under')).toBe(-2);
    });
  });

  describe('adjacent buckets (distance 1 -> partial credit)', () => {
    it('scores SCORE_ADJACENT (1) for very_under vs under', () => {
      expect(computeScore('very_under', 'under')).toBe(SCORE_ADJACENT);
      expect(computeScore('under', 'very_under')).toBe(SCORE_ADJACENT);
      expect(computeScore('very_under', 'under')).toBe(1);
    });

    it('scores SCORE_ADJACENT (1) for under vs over', () => {
      expect(computeScore('under', 'over')).toBe(SCORE_ADJACENT);
      expect(computeScore('over', 'under')).toBe(SCORE_ADJACENT);
    });

    it('scores SCORE_ADJACENT (1) for over vs very_over', () => {
      expect(computeScore('over', 'very_over')).toBe(SCORE_ADJACENT);
      expect(computeScore('very_over', 'over')).toBe(SCORE_ADJACENT);
    });
  });

  describe('two buckets apart (distance 2 -> no credit)', () => {
    it('scores SCORE_FAR (0) for very_under vs over', () => {
      expect(computeScore('very_under', 'over')).toBe(SCORE_FAR);
      expect(computeScore('over', 'very_under')).toBe(SCORE_FAR);
      expect(computeScore('very_under', 'over')).toBe(0);
    });

    it('scores SCORE_FAR (0) for under vs very_over', () => {
      expect(computeScore('under', 'very_over')).toBe(SCORE_FAR);
      expect(computeScore('very_over', 'under')).toBe(SCORE_FAR);
    });
  });

  describe('comprehensive matrix', () => {
    // Test all 16 combinations in a matrix
    const outcomes: Outcome[] = ['very_under', 'under', 'over', 'very_over'];

    it('handles all guess/actual combinations correctly', () => {
      const expectedScores: Record<string, number> = {
        // Exact matches
        'very_under->very_under': 3,
        'under->under': 2,
        'over->over': 2,
        'very_over->very_over': 3,

        // Adjacent (1 step apart) -> partial credit
        'very_under->under': 1,
        'under->very_under': 1,
        'under->over': 1,
        'over->under': 1,
        'over->very_over': 1,
        'very_over->over': 1,

        // Two steps apart (not opposite extremes) -> no credit
        'very_under->over': 0,
        'over->very_under': 0,
        'under->very_over': 0,
        'very_over->under': 0,

        // Opposite extremes
        'very_under->very_over': -2,
        'very_over->very_under': -2,
      };

      for (const guess of outcomes) {
        for (const actual of outcomes) {
          const key = `${guess}->${actual}`;
          const expected = expectedScores[key];
          const result = computeScore(guess, actual);
          expect(result).toBe(expected);
        }
      }
    });
  });
});

describe('isCorrect', () => {
  it('returns true only for exact bucket matches', () => {
    expect(isCorrect('very_under', 'very_under')).toBe(true);
    expect(isCorrect('under', 'under')).toBe(true);
    expect(isCorrect('over', 'over')).toBe(true);
    expect(isCorrect('very_over', 'very_over')).toBe(true);
  });

  it('returns false for any mismatch, even adjacent', () => {
    expect(isCorrect('very_under', 'under')).toBe(false);
    expect(isCorrect('under', 'over')).toBe(false);
    expect(isCorrect('over', 'very_over')).toBe(false);
    expect(isCorrect('very_under', 'very_over')).toBe(false);
  });

  it('is symmetric for mismatches', () => {
    const outcomes: Outcome[] = ['very_under', 'under', 'over', 'very_over'];
    for (const a of outcomes) {
      for (const b of outcomes) {
        if (a !== b) {
          expect(isCorrect(a, b)).toBe(false);
        }
      }
    }
  });
});

describe('currentStreak with new Outcome type', () => {
  it('counts consecutive exact matches from the end', () => {
    const attempts: Attempt[] = [
      { guess: 'very_under', correct: false },
      { guess: 'under', correct: true },
      { guess: 'over', correct: true },
      { guess: 'very_over', correct: true },
    ];
    expect(currentStreak(attempts)).toBe(3);
  });

  it('resets to 0 on the first incorrect (exact-bucket only)', () => {
    const attempts: Attempt[] = [
      { guess: 'very_under', correct: true },
      { guess: 'under', correct: true },
      { guess: 'over', correct: false }, // adjacent miss still breaks streak
      { guess: 'very_over', correct: true },
    ];
    expect(currentStreak(attempts)).toBe(1);
  });

  it('returns 0 for empty attempts', () => {
    expect(currentStreak([])).toBe(0);
  });

  it('returns 0 when all attempts are incorrect', () => {
    const attempts: Attempt[] = [
      { guess: 'very_under', correct: false },
      { guess: 'under', correct: false },
    ];
    expect(currentStreak(attempts)).toBe(0);
  });

  it('works with all very_* tiers', () => {
    const attempts: Attempt[] = [
      { guess: 'very_under', correct: true },
      { guess: 'very_over', correct: true },
      { guess: 'very_under', correct: true },
    ];
    expect(currentStreak(attempts)).toBe(3);
  });
});

describe('computeStats with new Outcome type', () => {
  it('computes stats correctly with mixed outcomes', () => {
    const attempts: Attempt[] = [
      { guess: 'very_over', correct: true },
      { guess: 'very_under', correct: false },
      { guess: 'under', correct: true },
      { guess: 'over', correct: true },
    ];
    const stats = computeStats(attempts);
    expect(stats).toEqual({
      total: 4,
      correct: 3,
      streak: 2,
      accuracy: 75,
    });
  });

  it('handles all very_* tier guesses', () => {
    const attempts: Attempt[] = [
      { guess: 'very_under', correct: true },
      { guess: 'very_over', correct: true },
    ];
    const stats = computeStats(attempts);
    expect(stats).toEqual({
      total: 2,
      correct: 2,
      streak: 2,
      accuracy: 100,
    });
  });

  it('handles all inner tier guesses', () => {
    const attempts: Attempt[] = [
      { guess: 'under', correct: true },
      { guess: 'over', correct: false },
      { guess: 'under', correct: true },
    ];
    const stats = computeStats(attempts);
    expect(stats).toEqual({
      total: 3,
      correct: 2,
      streak: 1,
      accuracy: 67,
    });
  });
});

describe('applyAttempt with new Outcome type', () => {
  it('increments streak on exact match', () => {
    const prev = { total: 2, correct: 2, streak: 2, accuracy: 100 };
    const next = applyAttempt(prev, true);
    expect(next).toEqual({
      total: 3,
      correct: 3,
      streak: 3,
      accuracy: 100,
    });
  });

  it('resets streak on any mismatch', () => {
    const prev = { total: 2, correct: 2, streak: 2, accuracy: 100 };
    const next = applyAttempt(prev, false);
    expect(next).toEqual({
      total: 3,
      correct: 2,
      streak: 0,
      accuracy: 67,
    });
  });

  it('works from EMPTY_STATS', () => {
    const next = applyAttempt(EMPTY_STATS, true);
    expect(next).toEqual({
      total: 1,
      correct: 1,
      streak: 1,
      accuracy: 100,
    });
  });
});

describe('Attempt interface with score field', () => {
  it('allows optional score field', () => {
    const attempt: Attempt = {
      guess: 'very_over',
      correct: true,
      score: 3,
    };
    expect(attempt.score).toBe(3);
  });

  it('works without score field (backward compatible)', () => {
    const attempt: Attempt = {
      guess: 'under',
      correct: false,
    };
    expect(attempt.score).toBeUndefined();
  });

  it('can store scores from computeScore', () => {
    const guess: Outcome = 'very_under';
    const actual: Outcome = 'very_under';
    const attempt: Attempt = {
      guess,
      correct: isCorrect(guess, actual),
      score: computeScore(guess, actual),
    };
    expect(attempt.score).toBe(3);
    expect(attempt.correct).toBe(true);
  });
});

describe('scoring constants', () => {
  it('exports correct constant values', () => {
    expect(SCORE_EXACT_VERY).toBe(3);
    expect(SCORE_EXACT_INNER).toBe(2);
    expect(SCORE_ADJACENT).toBe(1);
    expect(SCORE_FAR).toBe(0);
    expect(SCORE_OPPOSITE_EXTREME).toBe(-2);
  });

  it('maintains expected score ordering', () => {
    expect(SCORE_EXACT_VERY).toBeGreaterThan(SCORE_EXACT_INNER);
    expect(SCORE_EXACT_INNER).toBeGreaterThan(SCORE_ADJACENT);
    expect(SCORE_ADJACENT).toBeGreaterThan(SCORE_FAR);
    expect(SCORE_FAR).toBeGreaterThan(SCORE_OPPOSITE_EXTREME);
  });
});
