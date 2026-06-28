// pipeline/__tests__/build.test.ts
// Vitest suite for the pipeline's pure helpers (spec §9).
//
// Required coverage:
//   - outcome labeling on 3 hand-built fixtures (clear up / clear down / in-band
//     sideways);
//   - normalization always yields setup[0].c === 100 (rounded to 4 dp);
//   - output has no real timestamps (relative t indices only);
//   - a describe.skip placeholder for v1.5 multi-timeframe cutoff alignment.

import { describe, it, expect } from 'vitest';

import {
  normalizeWindow,
  labelOutcome,
  quantileSorted,
  computeRawMove,
  classify,
  sliceWindows,
  type RawWindow,
  type Quartiles,
} from '../build';
import type { Candle } from '../../lib/challenge';
import {
  SETUP_WINDOW,
  FUTURE_WINDOW,
  WINDOW_SIZE,
  WINDOW_STRIDE,
  NORMALIZE_BASE,
} from '../../lib/constants';

// ---------------------------------------------------------------------------
// Helpers to build fixtures.
// ---------------------------------------------------------------------------

/** Build a RawWindow with a constant setup ending at `cutoff` and a future that
 *  ends at `endClose`. Lengths match SETUP_WINDOW / FUTURE_WINDOW. */
function makeWindow(cutoff: number, endClose: number): RawWindow {
  const setup = Array.from({ length: SETUP_WINDOW }, () => ({
    o: cutoff,
    h: cutoff,
    l: cutoff,
    c: cutoff,
  }));
  const future = Array.from({ length: FUTURE_WINDOW }, (_, i) => {
    // ramp linearly from cutoff to endClose so future[last].c === endClose
    const frac = (i + 1) / FUTURE_WINDOW;
    const c = cutoff + (endClose - cutoff) * frac;
    return { o: c, h: c, l: c, c };
  });
  return { setup, future };
}

// ===========================================================================
// Outcome labeling — 4-bucket system with anchor.
// ===========================================================================

describe('computeRawMove', () => {
  it('computes the raw % move from cutoff to end', () => {
    // Cutoff at setup[79] is normalized to 100.
    // If future[19] ends at 105, the move is +5%.
    const { setup, future } = normalizeWindow(makeWindow(100, 105));
    expect(computeRawMove(setup, future)).toBeCloseTo(5, 4);
  });

  it('handles negative moves', () => {
    const { setup, future } = normalizeWindow(makeWindow(100, 95));
    expect(computeRawMove(setup, future)).toBeCloseTo(-5, 4);
  });

  it('handles zero move', () => {
    const { setup, future } = normalizeWindow(makeWindow(100, 100));
    expect(computeRawMove(setup, future)).toBeCloseTo(0, 4);
  });
});

describe('quantileSorted', () => {
  it('returns the median for the midpoint', () => {
    expect(quantileSorted([1, 2, 3, 4, 5], 0.5)).toBe(3);
  });

  it('interpolates between samples', () => {
    // 4 samples: index = p*(n-1) = 0.25*3 = 0.75 -> between [0]=10 and [1]=20.
    expect(quantileSorted([10, 20, 30, 40], 0.25)).toBeCloseTo(17.5, 4);
    expect(quantileSorted([10, 20, 30, 40], 0.75)).toBeCloseTo(32.5, 4);
  });

  it('handles degenerate arrays', () => {
    expect(quantileSorted([], 0.5)).toBe(0);
    expect(quantileSorted([7], 0.25)).toBe(7);
  });
});

describe('labelOutcome (quartile buckets)', () => {
  // Quartile thresholds for a hypothetical setup type.
  const q: Quartiles = { q1: -1.5, q2: 0.3, q3: 2.4 };

  it('labels moves below Q1 as "very_under" (bottom 25%)', () => {
    expect(labelOutcome(-3, q)).toBe('very_under');
  });

  it('labels moves in [Q1, Q2) as "under" (25-50%)', () => {
    expect(labelOutcome(-1, q)).toBe('under');
    expect(labelOutcome(0, q)).toBe('under');
  });

  it('labels moves in [Q2, Q3) as "over" (50-75%)', () => {
    expect(labelOutcome(0.3, q)).toBe('over'); // exactly Q2 -> over (boundary is <)
    expect(labelOutcome(2, q)).toBe('over');
  });

  it('labels moves at/above Q3 as "very_over" (top 25%)', () => {
    expect(labelOutcome(2.4, q)).toBe('very_over'); // exactly Q3 -> very_over
    expect(labelOutcome(10, q)).toBe('very_over');
  });

  it('treats the threshold boundaries with < (lower-inclusive upper bucket)', () => {
    expect(labelOutcome(q.q1, q)).toBe('under'); // == Q1 is NOT very_under
    expect(labelOutcome(q.q1 - 0.001, q)).toBe('very_under');
    expect(labelOutcome(q.q2 - 0.001, q)).toBe('under');
    expect(labelOutcome(q.q3 - 0.001, q)).toBe('over');
  });

  it('handles an all-negative distribution (e.g. downtrend)', () => {
    const dn: Quartiles = { q1: -2.5, q2: -0.06, q3: 1.7 };
    expect(labelOutcome(-5, dn)).toBe('very_under');
    expect(labelOutcome(-1, dn)).toBe('under');
    expect(labelOutcome(0, dn)).toBe('over');
    expect(labelOutcome(3, dn)).toBe('very_over');
  });
});

// ===========================================================================
// Normalization invariants.
// ===========================================================================

describe('normalizeWindow', () => {
  it('always yields setup[79].c === NORMALIZE_BASE (100)', () => {
    const anchors = [0.0005, 1, 37.42, 100, 28344.91, 99999];
    for (const anchor of anchors) {
      const win: RawWindow = {
        setup: Array.from({ length: SETUP_WINDOW }, (_, i) => ({
          o: anchor + i,
          h: anchor + i + 1,
          l: anchor + i - 0.5,
          c: anchor + i,
        })),
        future: Array.from({ length: FUTURE_WINDOW }, (_, i) => ({
          o: anchor + SETUP_WINDOW + i,
          h: anchor + SETUP_WINDOW + i + 1,
          l: anchor + SETUP_WINDOW + i - 0.5,
          c: anchor + SETUP_WINDOW + i,
        })),
      };
      const { setup } = normalizeWindow(win);
      const cutoffIndex = SETUP_WINDOW - 1;
      expect(setup[cutoffIndex].c).toBe(NORMALIZE_BASE);
      // Rounded to 4 dp it must be exactly 100.
      expect(Number(setup[cutoffIndex].c.toFixed(4))).toBe(100);
    }
  });

  it('applies the SAME scale factor to setup and future', () => {
    // Cutoff (setup[79]) at 50 -> scale=2. Every value should double.
    const win: RawWindow = {
      setup: Array.from({ length: SETUP_WINDOW }, () => ({ o: 50, h: 55, l: 45, c: 50 })),
      future: Array.from({ length: FUTURE_WINDOW }, () => ({ o: 60, h: 66, l: 54, c: 60 })),
    };
    const { setup, future } = normalizeWindow(win);
    expect(setup[0].c).toBeCloseTo(100, 4); // 50 * 2
    expect(setup[1].h).toBeCloseTo(110, 4); // 55 * 2
    expect(setup[1].l).toBeCloseTo(90, 4); // 45 * 2
    expect(future[0].c).toBeCloseTo(120, 4); // 60 * 2
    expect(future[0].h).toBeCloseTo(132, 4); // 66 * 2
  });

  it('assigns relative time indices — setup 0..79, future 80..99 (NO real timestamps)', () => {
    const win = makeWindow(100, 100);
    const { setup, future } = normalizeWindow(win);
    setup.forEach((c, i) => expect(c.t).toBe(i));
    future.forEach((c, i) => expect(c.t).toBe(SETUP_WINDOW + i));
    // No t should resemble a real epoch (ms or s). All are small relative ints.
    const allT = [...setup, ...future].map((c) => c.t);
    expect(Math.max(...allT)).toBe(WINDOW_SIZE - 1);
    expect(allT.every((t) => Number.isInteger(t) && t >= 0 && t < WINDOW_SIZE)).toBe(true);
  });
});

// ===========================================================================
// Slicing.
// ===========================================================================

describe('sliceWindows', () => {
  it('produces WINDOW_SIZE windows split into SETUP_WINDOW + FUTURE_WINDOW', () => {
    const candles = Array.from({ length: 300 }, (_, i) => ({ o: i, h: i, l: i, c: i }));
    const windows = sliceWindows(candles);
    expect(windows.length).toBeGreaterThan(0);
    for (const w of windows) {
      expect(w.setup.length).toBe(SETUP_WINDOW);
      expect(w.future.length).toBe(FUTURE_WINDOW);
    }
  });

  it('steps by WINDOW_STRIDE', () => {
    const candles = Array.from({ length: 300 }, (_, i) => ({ o: i, h: i, l: i, c: i }));
    const windows = sliceWindows(candles);
    // First window starts at index 0, second at index WINDOW_STRIDE.
    expect(windows[0].setup[0].o).toBe(0);
    expect(windows[1].setup[0].o).toBe(WINDOW_STRIDE);
  });

  it('does not emit a trailing partial window', () => {
    // 100 candles -> exactly one full window, no remainder window.
    const candles = Array.from({ length: WINDOW_SIZE }, (_, i) => ({ o: i, h: i, l: i, c: i }));
    const windows = sliceWindows(candles);
    expect(windows.length).toBe(1);
  });
});

// ===========================================================================
// Classification — deterministic sanity checks.
// ===========================================================================

describe('classify', () => {
  it('classifies a gently rising series as uptrend', () => {
    // Mild, steady slope: higher highs/lows and net move past TREND_SLOPE, but
    // not a runaway move that the breakout rule would claim first.
    const setup: Candle[] = Array.from({ length: SETUP_WINDOW }, (_, i) => {
      const c = 100 + i * 0.07; // ~+5.5% over the window (clears TREND_SLOPE)
      return { t: i, o: c, h: c + 0.3, l: c - 0.3, c };
    });
    expect(classify(setup)).toBe('uptrend');
  });

  it('classifies a gently falling series as downtrend', () => {
    const setup: Candle[] = Array.from({ length: SETUP_WINDOW }, (_, i) => {
      const c = 100 - i * 0.07; // ~-5.5% over the window (clears TREND_SLOPE)
      return { t: i, o: c, h: c + 0.3, l: c - 0.3, c };
    });
    expect(classify(setup)).toBe('downtrend');
  });

  it('classifies a flat series as range', () => {
    const setup: Candle[] = Array.from({ length: SETUP_WINDOW }, (_, i) => flatAt(i, 100));
    expect(classify(setup)).toBe('range');
  });

  it('returns a valid SetupType for an arbitrary series', () => {
    const valid = [
      'uptrend',
      'downtrend',
      'range',
      'breakout',
      'failed_breakout',
      'reversal',
      'unclassified',
    ];
    const setup: Candle[] = Array.from({ length: SETUP_WINDOW }, (_, i) => {
      const c = 100 + Math.sin(i / 5) * 3;
      return { t: i, o: c, h: c + 1, l: c - 1, c };
    });
    expect(valid).toContain(classify(setup));
  });
});

function flatAt(t: number, p: number): Candle {
  return { t, o: p, h: p, l: p, c: p };
}

// ===========================================================================
// v1.5 PLACEHOLDER — multi-timeframe cutoff alignment (DO NOT BUILD YET).
// ===========================================================================

describe.skip('multi-timeframe cutoff alignment', () => {
  it('all timeframes hide the future at the same real-world timestamp', () => {
    // Placeholder for v1.5. When multi-timeframe lands, each timeframe's setup
    // must end at the SAME underlying instant (the reveal point drawn at
    // different resolutions). Asserting this here keeps the contract honest.
    expect(true).toBe(true);
  });
});
