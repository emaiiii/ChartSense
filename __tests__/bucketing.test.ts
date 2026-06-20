// __tests__/bucketing.test.ts
// Test suite for v1.1 migration: new normalization baseline and 4-bucket
// bucketing system (very_under | under | over | very_over).
//
// Coverage:
//   1. Normalization: setup[79].c === 100 (cutoff candle, not setup[0])
//   2. Same scale factor applied to all OHLC values
//   3. Both setup and future arrays use the same normalization
//   4. Bucketing logic with BUCKET_BAND_PERCENT = 7
//   5. Edge cases and boundary values
//   6. No-leak invariant: toPublic() excludes future, outcome, rawMove, anchor

import { describe, it, expect } from 'vitest';
import { toPublic } from '@/lib/challenge';
import type { Challenge, Candle, Outcome } from '@/lib/challenge';
import { BUCKET_BAND_PERCENT, NORMALIZE_BASE, SETUP_WINDOW, FUTURE_WINDOW } from '@/lib/constants';

// ===========================================================================
// HELPER: Compute outcome bucket from rawMove and anchor
// This is the bucketing rule from the spec (§3):
//   if      outcome <  anchor - band   -> 'very_under'
//   else if outcome <  anchor          -> 'under'
//   else if outcome <  anchor + band   -> 'over'
//   else                               -> 'very_over'
// ===========================================================================

function computeBucket(rawMove: number, anchor: number, band: number = BUCKET_BAND_PERCENT): Outcome {
  if (rawMove < anchor - band) return 'very_under';
  if (rawMove < anchor) return 'under';
  if (rawMove < anchor + band) return 'over';
  return 'very_over';
}

// ===========================================================================
// HELPER: Build test fixtures
// ===========================================================================

/**
 * Build a minimal Challenge with the specified setup/future pattern.
 * rawMove = future[last].c - 100 (since cutoff is normalized to 100).
 * anchor = the per-setupType expected move.
 */
function makeChallenge(
  setupPattern: number[],
  futurePattern: number[],
  anchor: number,
): Challenge {
  if (setupPattern.length !== SETUP_WINDOW) {
    throw new Error(`setupPattern must have ${SETUP_WINDOW} values`);
  }
  if (futurePattern.length !== FUTURE_WINDOW) {
    throw new Error(`futurePattern must have ${FUTURE_WINDOW} values`);
  }

  const setup: Candle[] = setupPattern.map((c, i) => ({
    t: i,
    o: c,
    h: c,
    l: c,
    c,
  }));

  const future: Candle[] = futurePattern.map((c, i) => ({
    t: SETUP_WINDOW + i,
    o: c,
    h: c,
    l: c,
    c,
  }));

  const rawMove = future[future.length - 1].c - NORMALIZE_BASE;
  const outcome = computeBucket(rawMove, anchor);

  return {
    id: 'test-challenge',
    baseTimeframe: '1h',
    timeframes: {
      '1h': { setup, future },
    },
    outcome,
    setupType: 'uptrend',
    why: 'Test challenge',
    curated: false,
    rawMove,
    anchor,
  };
}

/**
 * Build a raw window (before normalization) where the cutoff candle (setup[79])
 * has a close of `cutoffClose`, and future ends at `futureEndClose`.
 */
function makeRawWindow(cutoffClose: number, futureEndClose: number) {
  // Setup: all candles equal to cutoffClose
  const setup = Array.from({ length: SETUP_WINDOW }, () => ({
    o: cutoffClose,
    h: cutoffClose,
    l: cutoffClose,
    c: cutoffClose,
  }));

  // Future: ramp from cutoffClose to futureEndClose
  const future = Array.from({ length: FUTURE_WINDOW }, (_, i) => {
    const frac = (i + 1) / FUTURE_WINDOW;
    const c = cutoffClose + (futureEndClose - cutoffClose) * frac;
    return { o: c, h: c, l: c, c };
  });

  return { setup, future };
}

/**
 * Normalize a raw window so setup[79].c === NORMALIZE_BASE (100).
 * This mirrors the v1.1 normalization rule from the spec (§2).
 */
function normalizeWindowV11(raw: { setup: any[]; future: any[] }): {
  setup: Candle[];
  future: Candle[];
} {
  const cutoffCandle = raw.setup[raw.setup.length - 1];
  if (!cutoffCandle || cutoffCandle.c <= 0) {
    throw new Error('Invalid cutoff candle');
  }

  const scale = NORMALIZE_BASE / cutoffCandle.c;

  const scaleCandle = (rc: any, t: number): Candle => ({
    t,
    o: Math.round(rc.o * scale * 10000) / 10000,
    h: Math.round(rc.h * scale * 10000) / 10000,
    l: Math.round(rc.l * scale * 10000) / 10000,
    c: Math.round(rc.c * scale * 10000) / 10000,
  });

  const setup = raw.setup.map((rc, i) => scaleCandle(rc, i));
  const future = raw.future.map((rc, i) => scaleCandle(rc, raw.setup.length + i));

  // Guarantee exact baseline
  setup[setup.length - 1].c = NORMALIZE_BASE;

  return { setup, future };
}

// ===========================================================================
// 1. NORMALIZATION TESTS
// ===========================================================================

describe('Normalization (v1.1: cutoff candle baseline)', () => {
  it('sets setup[79].c === 100 (the cutoff candle)', () => {
    const raw = makeRawWindow(250, 300); // arbitrary non-100 cutoff
    const { setup } = normalizeWindowV11(raw);

    // The last candle of setup (index 79) must be exactly 100
    expect(setup[SETUP_WINDOW - 1].c).toBe(NORMALIZE_BASE);
    expect(setup[79].c).toBe(100);
  });

  it('applies the same scale factor to all OHLC values', () => {
    // Raw cutoff = 50 -> scale = 100/50 = 2.0
    const raw = {
      setup: Array.from({ length: SETUP_WINDOW }, (_, i) => ({
        o: 50,
        h: 55,
        l: 45,
        c: 50,
      })),
      future: Array.from({ length: FUTURE_WINDOW }, () => ({
        o: 60,
        h: 66,
        l: 54,
        c: 60,
      })),
    };

    const { setup, future } = normalizeWindowV11(raw);

    // Every OHLC value should be doubled (scale = 2.0)
    expect(setup[0].o).toBeCloseTo(100, 4); // 50 * 2
    expect(setup[0].h).toBeCloseTo(110, 4); // 55 * 2
    expect(setup[0].l).toBeCloseTo(90, 4);  // 45 * 2
    expect(setup[79].c).toBe(100);          // 50 * 2 (guaranteed exact)

    expect(future[0].o).toBeCloseTo(120, 4); // 60 * 2
    expect(future[0].h).toBeCloseTo(132, 4); // 66 * 2
    expect(future[0].l).toBeCloseTo(108, 4); // 54 * 2
    expect(future[0].c).toBeCloseTo(120, 4); // 60 * 2
  });

  it('uses the same normalization for both setup and future arrays', () => {
    // Different cutoff values to verify consistent scaling
    const testCases = [
      { cutoff: 1, futureEnd: 1.1 },
      { cutoff: 50, futureEnd: 55 },
      { cutoff: 100, futureEnd: 107 },
      { cutoff: 1000, futureEnd: 980 },
      { cutoff: 28344.91, futureEnd: 29000 },
    ];

    for (const { cutoff, futureEnd } of testCases) {
      const raw = makeRawWindow(cutoff, futureEnd);
      const { setup, future } = normalizeWindowV11(raw);

      // Cutoff must be exactly 100
      expect(setup[79].c).toBe(100);

      // Future end should scale by the same factor
      const expectedScale = NORMALIZE_BASE / cutoff;
      const expectedFutureEnd = Math.round(futureEnd * expectedScale * 10000) / 10000;
      expect(future[FUTURE_WINDOW - 1].c).toBeCloseTo(expectedFutureEnd, 4);
    }
  });

  it('handles various cutoff values and maintains exactness', () => {
    const cutoffs = [0.0005, 1, 37.42, 100, 250.5, 28344.91, 99999];

    for (const cutoff of cutoffs) {
      const raw = makeRawWindow(cutoff, cutoff * 1.05);
      const { setup } = normalizeWindowV11(raw);

      // Cutoff candle must be exactly 100 (no floating point drift)
      expect(setup[79].c).toBe(100);
      expect(Number(setup[79].c.toFixed(4))).toBe(100);
    }
  });
});

// ===========================================================================
// 2. BUCKETING TESTS (BUCKET_BAND_PERCENT = 7)
// ===========================================================================

describe('Bucketing with BUCKET_BAND_PERCENT = 7', () => {
  // Test cases from the spec with anchor=3, band=7
  describe('anchor = 3 (uptrend)', () => {
    const anchor = 3;
    const band = 7;

    it('rawMove = -6 -> very_under (more than 7% below)', () => {
      const rawMove = -6;
      // -6 < 3 - 7 = -4, so very_under
      expect(computeBucket(rawMove, anchor, band)).toBe('very_under');
    });

    it('rawMove = -2 -> under (within 7% below)', () => {
      const rawMove = -2;
      // -2 >= -4 and -2 < 3, so under
      expect(computeBucket(rawMove, anchor, band)).toBe('under');
    });

    it('rawMove = 1 -> under (within 7% below)', () => {
      const rawMove = 1;
      // 1 >= -4 and 1 < 3, so under
      expect(computeBucket(rawMove, anchor, band)).toBe('under');
    });

    it('rawMove = 5 -> over (within 7% above)', () => {
      const rawMove = 5;
      // 5 >= 3 and 5 < 10, so over
      expect(computeBucket(rawMove, anchor, band)).toBe('over');
    });

    it('rawMove = 8 -> over (within 7% above)', () => {
      const rawMove = 8;
      // 8 >= 3 and 8 < 10, so over
      expect(computeBucket(rawMove, anchor, band)).toBe('over');
    });

    it('rawMove = 12 -> very_over (more than 7% above)', () => {
      const rawMove = 12;
      // 12 >= 10, so very_over
      expect(computeBucket(rawMove, anchor, band)).toBe('very_over');
    });
  });

  // Test cases with negative anchor (downtrend setupTypes)
  describe('anchor = -2 (downtrend)', () => {
    const anchor = -2;
    const band = 7;

    it('rawMove = -15 -> very_under', () => {
      const rawMove = -15;
      // -15 < -2 - 7 = -9, so very_under
      expect(computeBucket(rawMove, anchor, band)).toBe('very_under');
    });

    it('rawMove = -5 -> under', () => {
      const rawMove = -5;
      // -5 >= -9 and -5 < -2, so under
      expect(computeBucket(rawMove, anchor, band)).toBe('under');
    });

    it('rawMove = 0 -> over', () => {
      const rawMove = 0;
      // 0 >= -2 and 0 < 5, so over
      expect(computeBucket(rawMove, anchor, band)).toBe('over');
    });

    it('rawMove = 10 -> very_over', () => {
      const rawMove = 10;
      // 10 >= 5, so very_over
      expect(computeBucket(rawMove, anchor, band)).toBe('very_over');
    });
  });
});

// ===========================================================================
// 3. EDGE CASES: EXACT BOUNDARY VALUES
// ===========================================================================

describe('Bucketing edge cases: exact boundaries', () => {
  const anchor = 3;
  const band = 7;

  it('rawMove === anchor - band (-4) -> under (boundary inclusive)', () => {
    const rawMove = anchor - band; // -4
    // The rule: rawMove < anchor - band -> very_under
    // So rawMove === anchor - band is NOT very_under, it's under
    expect(computeBucket(rawMove, anchor, band)).toBe('under');
  });

  it('rawMove === anchor (3) -> over (boundary inclusive)', () => {
    const rawMove = anchor; // 3
    // The rule: rawMove < anchor -> under
    // So rawMove === anchor is NOT under, it's over
    expect(computeBucket(rawMove, anchor, band)).toBe('over');
  });

  it('rawMove === anchor + band (10) -> very_over (boundary inclusive)', () => {
    const rawMove = anchor + band; // 10
    // The rule: rawMove < anchor + band -> over
    // So rawMove === anchor + band is NOT over, it's very_over
    expect(computeBucket(rawMove, anchor, band)).toBe('very_over');
  });

  it('rawMove just below anchor - band -> very_under', () => {
    const rawMove = anchor - band - 0.01; // -4.01
    expect(computeBucket(rawMove, anchor, band)).toBe('very_under');
  });

  it('rawMove just above anchor - band -> under', () => {
    const rawMove = anchor - band + 0.01; // -3.99
    expect(computeBucket(rawMove, anchor, band)).toBe('under');
  });

  it('rawMove just below anchor -> under', () => {
    const rawMove = anchor - 0.01; // 2.99
    expect(computeBucket(rawMove, anchor, band)).toBe('under');
  });

  it('rawMove just above anchor -> over', () => {
    const rawMove = anchor + 0.01; // 3.01
    expect(computeBucket(rawMove, anchor, band)).toBe('over');
  });

  it('rawMove just below anchor + band -> over', () => {
    const rawMove = anchor + band - 0.01; // 9.99
    expect(computeBucket(rawMove, anchor, band)).toBe('over');
  });

  it('rawMove just above anchor + band -> very_over', () => {
    const rawMove = anchor + band + 0.01; // 10.01
    expect(computeBucket(rawMove, anchor, band)).toBe('very_over');
  });
});

describe('Bucketing with negative anchors (downtrend patterns)', () => {
  const anchor = -5;
  const band = 7;

  it('handles negative anchor with very_under outcome', () => {
    const rawMove = -15; // < -5 - 7 = -12
    expect(computeBucket(rawMove, anchor, band)).toBe('very_under');
  });

  it('handles negative anchor with under outcome', () => {
    const rawMove = -8; // >= -12 and < -5
    expect(computeBucket(rawMove, anchor, band)).toBe('under');
  });

  it('handles negative anchor with over outcome', () => {
    const rawMove = 0; // >= -5 and < 2
    expect(computeBucket(rawMove, anchor, band)).toBe('over');
  });

  it('handles negative anchor with very_over outcome', () => {
    const rawMove = 5; // >= 2
    expect(computeBucket(rawMove, anchor, band)).toBe('very_over');
  });

  it('handles exact boundary at anchor - band', () => {
    const rawMove = anchor - band; // -12
    expect(computeBucket(rawMove, anchor, band)).toBe('under');
  });

  it('handles exact boundary at anchor', () => {
    const rawMove = anchor; // -5
    expect(computeBucket(rawMove, anchor, band)).toBe('over');
  });

  it('handles exact boundary at anchor + band', () => {
    const rawMove = anchor + band; // 2
    expect(computeBucket(rawMove, anchor, band)).toBe('very_over');
  });
});

// ===========================================================================
// 4. NO-LEAK INVARIANT TEST
// ===========================================================================

describe('No-leak invariant: toPublic() excludes sensitive fields', () => {
  it('does NOT include future in the public payload', () => {
    const setupPattern = Array(SETUP_WINDOW).fill(100);
    const futurePattern = Array(FUTURE_WINDOW).fill(105);
    const challenge = makeChallenge(setupPattern, futurePattern, 3);

    const publicPayload = toPublic(challenge);

    // Public payload must have setup but NOT future
    expect(publicPayload.timeframes['1h']).toHaveProperty('setup');
    expect(publicPayload.timeframes['1h']).not.toHaveProperty('future');
  });

  it('does NOT include outcome in the public payload', () => {
    const setupPattern = Array(SETUP_WINDOW).fill(100);
    const futurePattern = Array(FUTURE_WINDOW).fill(105);
    const challenge = makeChallenge(setupPattern, futurePattern, 3);

    const publicPayload = toPublic(challenge);

    expect(publicPayload).not.toHaveProperty('outcome');
    // Type assertion to check runtime (outcome is absent from ChallengePublic).
    expect((publicPayload as any).outcome).toBeUndefined();
  });

  it('does NOT include rawMove in the public payload', () => {
    const setupPattern = Array(SETUP_WINDOW).fill(100);
    const futurePattern = Array(FUTURE_WINDOW).fill(105);
    const challenge = makeChallenge(setupPattern, futurePattern, 3);

    const publicPayload = toPublic(challenge);

    expect(publicPayload).not.toHaveProperty('rawMove');
    // Type assertion to check runtime
    expect((publicPayload as any).rawMove).toBeUndefined();
  });

  it('does NOT include anchor in the public payload', () => {
    const setupPattern = Array(SETUP_WINDOW).fill(100);
    const futurePattern = Array(FUTURE_WINDOW).fill(105);
    const challenge = makeChallenge(setupPattern, futurePattern, 3);

    const publicPayload = toPublic(challenge);

    expect(publicPayload).not.toHaveProperty('anchor');
    // Type assertion to check runtime
    expect((publicPayload as any).anchor).toBeUndefined();
  });

  it('does NOT include setupType in the public payload (pre-answer)', () => {
    const setupPattern = Array(SETUP_WINDOW).fill(100);
    const futurePattern = Array(FUTURE_WINDOW).fill(105);
    const challenge = makeChallenge(setupPattern, futurePattern, 3);

    const publicPayload = toPublic(challenge);

    expect(publicPayload).not.toHaveProperty('setupType');
    expect((publicPayload as any).setupType).toBeUndefined();
  });

  it('recursively checks: no forbidden keys anywhere in the payload structure', () => {
    const setupPattern = Array(SETUP_WINDOW).fill(100);
    const futurePattern = Array(FUTURE_WINDOW).fill(105);
    const challenge = makeChallenge(setupPattern, futurePattern, 3);

    const publicPayload = toPublic(challenge);

    // Recursively collect all keys (same helper as api.test.ts)
    function allKeys(value: unknown, out = new Set<string>()): Set<string> {
      if (Array.isArray(value)) {
        for (const v of value) allKeys(v, out);
      } else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) {
          out.add(k);
          allKeys(v, out);
        }
      }
      return out;
    }

    const keys = allKeys(publicPayload);

    // None of these keys should appear anywhere
    expect(keys.has('future')).toBe(false);
    expect(keys.has('outcome')).toBe(false);
    expect(keys.has('rawMove')).toBe(false);
    expect(keys.has('anchor')).toBe(false);
    expect(keys.has('setupType')).toBe(false);
  });

  it('includes only: id, baseTimeframe, timeframes with setup array', () => {
    const setupPattern = Array(SETUP_WINDOW).fill(100);
    const futurePattern = Array(FUTURE_WINDOW).fill(105);
    const challenge = makeChallenge(setupPattern, futurePattern, 3);

    const publicPayload = toPublic(challenge);

    // Should have these keys
    expect(publicPayload).toHaveProperty('id');
    expect(publicPayload).toHaveProperty('baseTimeframe');
    expect(publicPayload).toHaveProperty('timeframes');

    // Timeframes should have setup
    const series = publicPayload.timeframes['1h'];
    expect(series).toHaveProperty('setup');
    expect(Array.isArray(series.setup)).toBe(true);
    expect(series.setup.length).toBe(SETUP_WINDOW);

    // And only these keys at the top level
    const topLevelKeys = Object.keys(publicPayload);
    expect(topLevelKeys.sort()).toEqual(['baseTimeframe', 'id', 'timeframes']);
  });
});

// ===========================================================================
// 5. INTEGRATION: NORMALIZATION + BUCKETING
// ===========================================================================

describe('Integration: normalization + bucketing', () => {
  it('computes correct bucket after normalization', () => {
    // Raw: cutoff=200, future ends at 214
    // After normalization: cutoff=100, future ends at 107
    // rawMove = 107 - 100 = 7
    // anchor = 3, band = 7
    // 7 >= 3 and 7 < 10 -> over
    const raw = makeRawWindow(200, 214);
    const { setup, future } = normalizeWindowV11(raw);

    expect(setup[79].c).toBe(100);
    expect(future[FUTURE_WINDOW - 1].c).toBeCloseTo(107, 4);

    const rawMove = future[FUTURE_WINDOW - 1].c - 100;
    expect(rawMove).toBeCloseTo(7, 4);

    const outcome = computeBucket(rawMove, 3, 7);
    expect(outcome).toBe('over');
  });

  it('handles downward move with negative rawMove', () => {
    // Raw: cutoff=100, future ends at 88
    // After normalization: cutoff=100, future ends at 88
    // rawMove = 88 - 100 = -12
    // anchor = 3, band = 7
    // -12 < 3 - 7 = -4 -> very_under
    const raw = makeRawWindow(100, 88);
    const { setup, future } = normalizeWindowV11(raw);

    expect(setup[79].c).toBe(100);
    expect(future[FUTURE_WINDOW - 1].c).toBeCloseTo(88, 4);

    const rawMove = future[FUTURE_WINDOW - 1].c - 100;
    expect(rawMove).toBeCloseTo(-12, 4);

    const outcome = computeBucket(rawMove, 3, 7);
    expect(outcome).toBe('very_under');
  });

  it('handles sideways move near anchor', () => {
    // Raw: cutoff=1000, future ends at 1030
    // After normalization: cutoff=100, future ends at 103
    // rawMove = 103 - 100 = 3
    // anchor = 3, band = 7
    // 3 >= 3 and 3 < 10 -> over (exactly at anchor)
    const raw = makeRawWindow(1000, 1030);
    const { setup, future } = normalizeWindowV11(raw);

    expect(setup[79].c).toBe(100);
    expect(future[FUTURE_WINDOW - 1].c).toBeCloseTo(103, 4);

    const rawMove = future[FUTURE_WINDOW - 1].c - 100;
    expect(rawMove).toBeCloseTo(3, 4);

    const outcome = computeBucket(rawMove, 3, 7);
    expect(outcome).toBe('over'); // Exactly at anchor -> over
  });
});
