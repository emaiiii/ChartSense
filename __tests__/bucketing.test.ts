// __tests__/bucketing.test.ts
// Gate 3: QUARTILE bucketing (replaces the old fixed ±7% band) + the no-leak
// invariant, now including the pre-answer benchmark.
//
// Coverage:
//   1. Normalization: setup[79].c === 100 (cutoff candle), same scale on all OHLC
//   2. Quartile bucketing (very_under | under | over | very_over by Q1/Q2/Q3)
//   3. No-leak invariant: toPublic() excludes future/outcome/rawMove/anchor/setupType
//   4. Benchmark: toPublic(c, benchmark) exposes ONLY aggregate stats, and the
//      benchmark is independent of THIS challenge's actual rawMove/outcome.

import { describe, it, expect } from 'vitest';
import { toPublic, buildBenchmark } from '@/lib/challenge';
import type { Challenge, Candle, Outcome, BaseRate, Benchmark } from '@/lib/challenge';
import { NORMALIZE_BASE, SETUP_WINDOW, FUTURE_WINDOW } from '@/lib/constants';

// ===========================================================================
// HELPER: quartile bucketing rule (mirrors labelOutcome in pipeline/build.ts):
//   rawMove <  q1 -> very_under (bottom 25%)
//   q1 <= m < q2  -> under      (25-50%)
//   q2 <= m < q3  -> over       (50-75%)
//   m >= q3       -> very_over  (top 25%)
// ===========================================================================

interface Quartiles {
  q1: number;
  q2: number;
  q3: number;
}

function computeBucket(rawMove: number, q: Quartiles): Outcome {
  if (rawMove < q.q1) return 'very_under';
  if (rawMove < q.q2) return 'under';
  if (rawMove < q.q3) return 'over';
  return 'very_over';
}

// ===========================================================================
// HELPER: Build test fixtures
// ===========================================================================

/**
 * Build a minimal Challenge with the specified setup/future pattern.
 * rawMove = future[last].c - 100 (since cutoff is normalized to 100).
 * Outcome is derived from the supplied quartile thresholds.
 */
function makeChallenge(
  setupPattern: number[],
  futurePattern: number[],
  q: Quartiles,
): Challenge {
  if (setupPattern.length !== SETUP_WINDOW) {
    throw new Error(`setupPattern must have ${SETUP_WINDOW} values`);
  }
  if (futurePattern.length !== FUTURE_WINDOW) {
    throw new Error(`futurePattern must have ${FUTURE_WINDOW} values`);
  }

  const setup: Candle[] = setupPattern.map((c, i) => ({ t: i, o: c, h: c, l: c, c }));
  const future: Candle[] = futurePattern.map((c, i) => ({
    t: SETUP_WINDOW + i,
    o: c,
    h: c,
    l: c,
    c,
  }));

  const rawMove = future[future.length - 1].c - NORMALIZE_BASE;
  const outcome = computeBucket(rawMove, q);

  return {
    id: 'test-challenge',
    baseTimeframe: '1h',
    timeframes: { '1h': { setup, future } },
    outcome,
    setupType: 'uptrend',
    why: 'Test challenge',
    curated: false,
    rawMove,
    anchor: q.q2,
  };
}

/** Build a raw window where setup[79].c === cutoffClose and future ends at futureEndClose. */
function makeRawWindow(cutoffClose: number, futureEndClose: number) {
  const setup = Array.from({ length: SETUP_WINDOW }, () => ({
    o: cutoffClose,
    h: cutoffClose,
    l: cutoffClose,
    c: cutoffClose,
  }));
  const future = Array.from({ length: FUTURE_WINDOW }, (_, i) => {
    const frac = (i + 1) / FUTURE_WINDOW;
    const c = cutoffClose + (futureEndClose - cutoffClose) * frac;
    return { o: c, h: c, l: c, c };
  });
  return { setup, future };
}

/** Normalize so setup[79].c === NORMALIZE_BASE (mirrors pipeline normalizeWindow). */
function normalizeWindowV11(raw: { setup: any[]; future: any[] }): {
  setup: Candle[];
  future: Candle[];
} {
  const cutoffCandle = raw.setup[raw.setup.length - 1];
  if (!cutoffCandle || cutoffCandle.c <= 0) throw new Error('Invalid cutoff candle');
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
  setup[setup.length - 1].c = NORMALIZE_BASE;
  return { setup, future };
}

// A representative quartile set (close to real "uptrend" thresholds).
const Q: Quartiles = { q1: -1.46, q2: 0.28, q3: 2.45 };

// A representative base rate / benchmark for the no-leak independence proof.
const SAMPLE_RATE: BaseRate = {
  n: 245,
  anchor: Q.q2,
  q1: Q.q1,
  q2: Q.q2,
  q3: Q.q3,
  freq: { very_under: 0.249, under: 0.249, over: 0.253, very_over: 0.249 },
};
const SAMPLE_BENCHMARK: Benchmark = buildBenchmark(SAMPLE_RATE, FUTURE_WINDOW);

// ===========================================================================
// 1. NORMALIZATION
// ===========================================================================

describe('Normalization (cutoff candle baseline)', () => {
  it('sets setup[79].c === 100 (the cutoff candle)', () => {
    const { setup } = normalizeWindowV11(makeRawWindow(250, 300));
    expect(setup[SETUP_WINDOW - 1].c).toBe(NORMALIZE_BASE);
  });

  it('applies the same scale factor to all OHLC values', () => {
    const raw = {
      setup: Array.from({ length: SETUP_WINDOW }, () => ({ o: 50, h: 55, l: 45, c: 50 })),
      future: Array.from({ length: FUTURE_WINDOW }, () => ({ o: 60, h: 66, l: 54, c: 60 })),
    };
    const { setup, future } = normalizeWindowV11(raw);
    expect(setup[0].o).toBeCloseTo(100, 4);
    expect(setup[0].h).toBeCloseTo(110, 4);
    expect(setup[0].l).toBeCloseTo(90, 4);
    expect(setup[79].c).toBe(100);
    expect(future[0].o).toBeCloseTo(120, 4);
    expect(future[0].h).toBeCloseTo(132, 4);
  });

  it('handles various cutoff values and maintains exactness', () => {
    for (const cutoff of [0.0005, 1, 37.42, 100, 250.5, 28344.91, 99999]) {
      const { setup } = normalizeWindowV11(makeRawWindow(cutoff, cutoff * 1.05));
      expect(setup[79].c).toBe(100);
    }
  });
});

// ===========================================================================
// 2. QUARTILE BUCKETING
// ===========================================================================

describe('Quartile bucketing (very_under | under | over | very_over)', () => {
  it('buckets a move below Q1 as very_under', () => {
    expect(computeBucket(-3, Q)).toBe('very_under');
  });
  it('buckets a move in [Q1, Q2) as under', () => {
    expect(computeBucket(-1, Q)).toBe('under');
    expect(computeBucket(0, Q)).toBe('under');
  });
  it('buckets a move in [Q2, Q3) as over', () => {
    expect(computeBucket(0.28, Q)).toBe('over'); // == Q2 -> over (boundary is <)
    expect(computeBucket(2, Q)).toBe('over');
  });
  it('buckets a move at/above Q3 as very_over', () => {
    expect(computeBucket(2.45, Q)).toBe('very_over'); // == Q3 -> very_over
    expect(computeBucket(10, Q)).toBe('very_over');
  });

  it('boundaries use < (the upper bucket owns its lower threshold)', () => {
    expect(computeBucket(Q.q1, Q)).toBe('under');
    expect(computeBucket(Q.q1 - 0.001, Q)).toBe('very_under');
    expect(computeBucket(Q.q2 - 0.001, Q)).toBe('under');
    expect(computeBucket(Q.q3 - 0.001, Q)).toBe('over');
  });

  it('works for an all-negative distribution (downtrend)', () => {
    const dn: Quartiles = { q1: -2.5, q2: -0.06, q3: 1.7 };
    expect(computeBucket(-5, dn)).toBe('very_under');
    expect(computeBucket(-1, dn)).toBe('under');
    expect(computeBucket(0, dn)).toBe('over');
    expect(computeBucket(3, dn)).toBe('very_over');
  });

  it('integrates with normalization', () => {
    // cutoff=200, future ends 214 -> normalized end 107 -> rawMove +7 -> very_over (>= Q3).
    const { setup, future } = normalizeWindowV11(makeRawWindow(200, 214));
    expect(setup[79].c).toBe(100);
    const rawMove = future[FUTURE_WINDOW - 1].c - 100;
    expect(rawMove).toBeCloseTo(7, 4);
    expect(computeBucket(rawMove, Q)).toBe('very_over');
  });
});

// ===========================================================================
// 3. NO-LEAK INVARIANT (toPublic excludes sensitive fields)
// ===========================================================================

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

describe('No-leak invariant: toPublic() excludes sensitive fields', () => {
  const setupPattern = Array(SETUP_WINDOW).fill(100);
  const futurePattern = Array(FUTURE_WINDOW).fill(105);

  it('does NOT include future/outcome/rawMove/anchor/setupType (no benchmark)', () => {
    const publicPayload = toPublic(makeChallenge(setupPattern, futurePattern, Q));
    expect(publicPayload.timeframes['1h']).toHaveProperty('setup');
    expect(publicPayload.timeframes['1h']).not.toHaveProperty('future');
    const keys = allKeys(publicPayload);
    expect(keys.has('future')).toBe(false);
    expect(keys.has('outcome')).toBe(false);
    expect(keys.has('rawMove')).toBe(false);
    expect(keys.has('anchor')).toBe(false);
    expect(keys.has('setupType')).toBe(false);
  });

  it('still excludes future/outcome/rawMove/anchor/setupType WITH a benchmark attached', () => {
    const publicPayload = toPublic(
      makeChallenge(setupPattern, futurePattern, Q),
      SAMPLE_BENCHMARK,
    );
    const keys = allKeys(publicPayload);
    // The benchmark must not smuggle any of the withheld keys back in.
    expect(keys.has('future')).toBe(false);
    expect(keys.has('outcome')).toBe(false);
    expect(keys.has('rawMove')).toBe(false);
    expect(keys.has('anchor')).toBe(false);
    expect(keys.has('setupType')).toBe(false);
  });

  it('exposes exactly id, baseTimeframe, timeframes (+ benchmark only when passed)', () => {
    const without = toPublic(makeChallenge(setupPattern, futurePattern, Q));
    expect(Object.keys(without).sort()).toEqual(['baseTimeframe', 'id', 'timeframes']);

    const withBench = toPublic(makeChallenge(setupPattern, futurePattern, Q), SAMPLE_BENCHMARK);
    expect(Object.keys(withBench).sort()).toEqual([
      'baseTimeframe',
      'benchmark',
      'id',
      'timeframes',
    ]);
  });
});

// ===========================================================================
// 4. BENCHMARK INDEPENDENCE — the exposed benchmark must be an aggregate, NOT
//    this challenge's actual rawMove / outcome.
// ===========================================================================

describe('Benchmark is independent of this challenge\'s actual outcome', () => {
  it('exposes only the aggregate median + quartile thresholds + freq', () => {
    const publicPayload = toPublic(makeChallenge(Array(SETUP_WINDOW).fill(100), Array(FUTURE_WINDOW).fill(130), Q), SAMPLE_BENCHMARK);
    expect(publicPayload.benchmark).toBeDefined();
    expect(publicPayload.benchmark).toEqual(SAMPLE_BENCHMARK);
    // The benchmark median is the setup-type MEDIAN, not this challenge's move.
    expect(publicPayload.benchmark!.median).toBe(Q.q2);
  });

  it('does NOT equal/encode this challenge\'s actual rawMove or outcome', () => {
    // This challenge moves +30% (a very_over outcome under Q), but the benchmark
    // median is the tiny setup-type median — so the benchmark cannot reveal it.
    const ch = makeChallenge(Array(SETUP_WINDOW).fill(100), Array(FUTURE_WINDOW).fill(130), Q);
    expect(ch.rawMove).toBeCloseTo(30, 4);
    expect(ch.outcome).toBe('very_over');
    const bench = toPublic(ch, SAMPLE_BENCHMARK).benchmark!;
    expect(bench.median).not.toBe(ch.rawMove);
    expect(bench.q3).not.toBe(ch.rawMove);
    expect(bench.median).toBeLessThan(ch.rawMove);
  });

  it('is identical for two challenges of the same setup with DIFFERENT outcomes', () => {
    // Same benchmark in, regardless of each challenge's own future/outcome.
    const big = makeChallenge(Array(SETUP_WINDOW).fill(100), Array(FUTURE_WINDOW).fill(140), Q); // very_over
    const small = makeChallenge(Array(SETUP_WINDOW).fill(100), Array(FUTURE_WINDOW).fill(90), Q); // very_under
    expect(big.outcome).not.toBe(small.outcome);
    const b1 = toPublic(big, SAMPLE_BENCHMARK).benchmark!;
    const b2 = toPublic(small, SAMPLE_BENCHMARK).benchmark!;
    expect(b1).toEqual(b2); // benchmark depends on the setup type, not the move
  });
});
