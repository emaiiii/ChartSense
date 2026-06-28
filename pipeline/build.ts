// pipeline/build.ts
// The core of Phase 1: turn long OHLC series into the static challenge library.
//
// Pipeline (spec §7):
//   1. Load long 1h OHLC series. Prefer real Binance CSVs from data/raw/. If
//      none are present (fetch.ts couldn't reach the network), fall back to a
//      DETERMINISTIC synthetic generator (seeded mulberry32 — NO Math.random).
//   2. Slice each series into overlapping windows of WINDOW_SIZE (100), stepping
//      by WINDOW_STRIDE (40).
//   3. Each window = setup (first 80) + future (next 20).
//   4. Normalize: rescale so setup[0].c === NORMALIZE_BASE (100); apply the SAME
//      scale factor to every OHLC in BOTH setup and future. Strip real
//      timestamps; t becomes a relative index — setup 0..79, future 80..99
//      (future is appended AFTER setup so the app can concatenate them).
//   5. Label outcome from normalized closes (future[19] vs setup[79]).
//   6. Classify setup type with one deterministic rule function.
//   7. Emit challenges.json (>=500 Challenge entries) + baseRates.json.
//
// All randomness is seeded; NO Date.now(), new Date(), or Math.random() — the
// committed output must be byte-for-byte reproducible.
//
// Pure helpers (normalizeWindow, labelOutcome, classify, sliceWindows) are
// exported for the Vitest suite.
//
// Run with:  npm run build:data   (==> npx tsx pipeline/build.ts)

import { readdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type {
  Candle,
  Challenge,
  Outcome,
  SetupType,
  BaseRate,
  BaseRates,
} from '../lib/challenge';
import { hashString } from '../lib/challenge';
import {
  SOURCE_SYMBOLS,
  BASE_INTERVAL,
  SETUP_WINDOW,
  FUTURE_WINDOW,
  WINDOW_SIZE,
  WINDOW_STRIDE,
  NORMALIZE_BASE,
  MIN_CHALLENGES,
  RANGE_BAND,
  TREND_SLOPE,
  BREAKOUT_MARGIN,
  REVERSAL_SLOPE,
} from '../lib/constants';

// ---------------------------------------------------------------------------
// Raw OHLC representation used internally before normalization. A "RawCandle"
// has no time index yet — slicing assigns the relative `t`.
// ---------------------------------------------------------------------------
interface RawCandle {
  o: number;
  h: number;
  l: number;
  c: number;
}

// A long contiguous series of raw candles from one source (a symbol).
interface RawSeries {
  source: string; // e.g. 'BTCUSDT' or 'SYNTH-A' — used only to salt the hash
  candles: RawCandle[];
}

const RAW_DIR = join(process.cwd(), 'data', 'raw');
const OUT_DIR = join(process.cwd(), 'pipeline');

// ===========================================================================
// 1. LOADING — real CSVs preferred, deterministic synthetic fallback.
// ===========================================================================

/**
 * Parse a Binance monthly kline CSV. Columns:
 *   openTime, open, high, low, close, volume, closeTime, ...
 * We only need open/high/low/close (indices 1..4). Rows are already in
 * chronological order. Some 2025+ dumps include a header row; we skip any row
 * whose open field isn't numeric.
 */
function parseBinanceCsv(text: string): RawCandle[] {
  const out: RawCandle[] = [];
  const lines = text.split('\n');
  for (const line of lines) {
    if (!line) continue;
    const cols = line.split(',');
    if (cols.length < 5) continue;
    const o = Number(cols[1]);
    const h = Number(cols[2]);
    const l = Number(cols[3]);
    const c = Number(cols[4]);
    if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) {
      continue; // header or malformed row
    }
    out.push({ o, h, l, c });
  }
  return out;
}

/**
 * Load real series from data/raw/{SYMBOL}/*.csv. Returns one RawSeries per
 * symbol that has at least one CSV. CSV files are sorted by name so months
 * concatenate chronologically (YYYY-MM sorts lexically = chronologically).
 */
function loadRealSeries(): RawSeries[] {
  const series: RawSeries[] = [];
  if (!existsSync(RAW_DIR)) return series;

  for (const symbol of SOURCE_SYMBOLS) {
    const dir = join(RAW_DIR, symbol);
    if (!existsSync(dir)) continue;
    const csvFiles = readdirSync(dir)
      .filter((f) => f.toLowerCase().endsWith('.csv'))
      .sort();
    if (csvFiles.length === 0) continue;

    const candles: RawCandle[] = [];
    for (const f of csvFiles) {
      const text = readFileSync(join(dir, f), 'utf8');
      candles.push(...parseBinanceCsv(text));
    }
    if (candles.length >= WINDOW_SIZE) {
      series.push({ source: symbol, candles });
    }
  }
  return series;
}

/**
 * Seeded PRNG — mulberry32. Deterministic, fast, good enough for synthetic
 * price paths. NEVER use Math.random here (output must be reproducible).
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function next(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate one deterministic synthetic OHLC series via a seeded geometric
 * random walk with occasional regime shifts (trend up / trend down / chop) so
 * the library contains varied setups (trends, ranges, breakouts, reversals).
 *
 * `count` candles, seeded by `seed`. Realistic-enough: positive prices, h>=
 * max(o,c), l<=min(o,c), bounded per-step moves.
 */
function generateSyntheticSeries(seed: number, count: number, source: string): RawSeries {
  const rand = mulberry32(seed);
  const candles: RawCandle[] = [];

  let price = 100 + rand() * 50; // arbitrary positive start
  // Regime: drift (per-step %) and volatility, periodically re-rolled.
  let drift = 0;
  let vol = 0.01;
  let regimeLeft = 0;

  for (let i = 0; i < count; i++) {
    if (regimeLeft <= 0) {
      // New regime. Mix of up-trend, down-trend, and ranging chop so classify()
      // sees all setup types across the library.
      const roll = rand();
      if (roll < 0.34) {
        drift = 0.0015 + rand() * 0.0035; // uptrend
      } else if (roll < 0.68) {
        drift = -(0.0015 + rand() * 0.0035); // downtrend
      } else {
        drift = (rand() - 0.5) * 0.0008; // range / chop
      }
      vol = 0.006 + rand() * 0.018;
      regimeLeft = 30 + Math.floor(rand() * 90); // 30..119 candles per regime
    }
    regimeLeft--;

    const open = price;
    // Geometric step: drift + symmetric noise.
    const shock = drift + (rand() - 0.5) * 2 * vol;
    let close = open * (1 + shock);
    if (close <= 0) close = open * 0.99; // guard (shouldn't trigger with bounds)

    // Wick extents: extend beyond the body by a fraction of the step volatility.
    const hiWick = open * vol * rand();
    const loWick = open * vol * rand();
    const high = Math.max(open, close) + hiWick;
    const low = Math.min(open, close) - loWick;

    candles.push({ o: open, h: high, l: Math.max(low, 0.0001), c: close });
    price = close;
  }

  return { source, candles };
}

/**
 * Build the synthetic fallback dataset: a handful of independently-seeded long
 * series. Seeds are fixed constants -> deterministic. Total candle count is
 * sized comfortably above MIN_CHALLENGES windows.
 *
 * windows per series ≈ floor((count - WINDOW_SIZE) / WINDOW_STRIDE) + 1.
 * With count=4000, stride=40, size=100: ≈ 98 windows/series. 8 series ≈ 784.
 */
function buildSyntheticSeries(): RawSeries[] {
  const FIXED_SEEDS = [
    1_337, 4_242, 9_001, 2_718, 3_141, 1_618, 2_024, 7_777,
  ];
  const COUNT_PER_SERIES = 4000;
  return FIXED_SEEDS.map((seed, i) =>
    generateSyntheticSeries(seed, COUNT_PER_SERIES, `SYNTH-${i}`),
  );
}

// ===========================================================================
// 2/4. SLICING + NORMALIZATION (pure, exported for tests)
// ===========================================================================

/** One sliced (un-normalized) window: raw setup + raw future candles. */
export interface RawWindow {
  setup: RawCandle[];
  future: RawCandle[];
}

/**
 * Slice a long raw series into overlapping windows of WINDOW_SIZE, stepping by
 * WINDOW_STRIDE. Each window splits into setup (first SETUP_WINDOW) + future
 * (next FUTURE_WINDOW). Pure — exported for tests.
 */
export function sliceWindows(
  candles: RawCandle[],
  size: number = WINDOW_SIZE,
  stride: number = WINDOW_STRIDE,
  setupLen: number = SETUP_WINDOW,
): RawWindow[] {
  const windows: RawWindow[] = [];
  for (let start = 0; start + size <= candles.length; start += stride) {
    const slice = candles.slice(start, start + size);
    windows.push({
      setup: slice.slice(0, setupLen),
      future: slice.slice(setupLen),
    });
  }
  return windows;
}

/** Round to 4 decimals so setup[0].c is exactly NORMALIZE_BASE (e.g. 100). */
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Normalize a raw window so setup[79].c === NORMALIZE_BASE (the cutoff candle),
 * applying the SAME scale factor to every OHLC in BOTH setup and future. Assigns
 * relative time indices: setup 0..(setupLen-1), future continues setupLen..(size-1)
 * so the app can simply append future after setup. Pure — exported for tests.
 */
export function normalizeWindow(win: RawWindow): { setup: Candle[]; future: Candle[] } {
  const cutoffIndex = win.setup.length - 1;
  const anchor = win.setup[cutoffIndex]?.c;
  if (!anchor || anchor <= 0) {
    throw new Error('normalizeWindow: invalid anchor close on setup[79]');
  }
  const scale = NORMALIZE_BASE / anchor;

  const scaleCandle = (rc: RawCandle, t: number): Candle => ({
    t,
    o: round4(rc.o * scale),
    h: round4(rc.h * scale),
    l: round4(rc.l * scale),
    c: round4(rc.c * scale),
  });

  const setup = win.setup.map((rc, i) => scaleCandle(rc, i));
  const future = win.future.map((rc, i) => scaleCandle(rc, win.setup.length + i));

  // Guarantee the acceptance criterion exactly, defeating float drift.
  setup[cutoffIndex].c = NORMALIZE_BASE;

  return { setup, future };
}

// ===========================================================================
// 5. OUTCOME LABELING (pure, exported for tests)
// ===========================================================================

/**
 * Compute the raw % move from the cutoff candle (setup[79]) to the final future
 * close (future[19]). Since setup[79].c is normalized to 100, the move is simply
 * (future[last].c - 100). Pure — exported for tests.
 */
export function computeRawMove(setup: Candle[], future: Candle[]): number {
  const cutoff = setup[setup.length - 1].c;
  const end = future[future.length - 1].c;
  return ((end - cutoff) / cutoff) * 100; // percentage move
}

/** Quartile thresholds of a setup type's rawMove distribution. */
export interface Quartiles {
  q1: number; // 25th percentile
  q2: number; // 50th percentile (median = "typical move")
  q3: number; // 75th percentile
}

/**
 * Label the outcome by QUARTILE of the setup type's real rawMove distribution
 * (Gate 3 — replaces the old fixed ±7% band). Buckets keep their keys but now
 * mean "which quartile of real historical moves for this setup":
 *   rawMove <  q1  -> 'very_under'  (bottom 25%)
 *   q1 <= m <  q2  -> 'under'       (25–50%)
 *   q2 <= m <  q3  -> 'over'        (50–75%)
 *   rawMove >= q3  -> 'very_over'   (top 25%)
 * By construction each bucket holds ≈25% of that setup's history.
 * Pure — exported for tests.
 */
export function labelOutcome(rawMove: number, q: Quartiles): Outcome {
  if (rawMove < q.q1) return 'very_under';
  if (rawMove < q.q2) return 'under';
  if (rawMove < q.q3) return 'over';
  return 'very_over';
}

/**
 * Linear-interpolation quantile of an already-SORTED ascending array.
 * p in [0,1]. Returns 0 for an empty array (degenerate setup type).
 */
export function quantileSorted(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const idx = p * (n - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

// ===========================================================================
// 6. SETUP CLASSIFICATION (pure, exported for tests)
// ===========================================================================

/**
 * Deterministically classify a setup (the 80 pre-answer candles) into a
 * SetupType. Approximate by design (spec §7 allows this). All comparisons use
 * the normalized closes/highs/lows so thresholds are scale-free.
 *
 * Rules, evaluated in priority order:
 *   1. failed_breakout — within the last fifth the series makes a NEW HIGH above
 *      the prior range, then closes back BELOW that prior high (a fakeout).
 *   2. breakout — the final close pushes decisively (> RANGE_BAND) beyond the
 *      established prior range (above the prior high, or below the prior low).
 *   3. reversal — first-half net move and second-half net move have opposite
 *      signs and both are non-trivial (trend that flips).
 *   4. uptrend — net move over the setup >= +TREND_SLOPE AND higher-highs /
 *      higher-lows between halves.
 *   5. downtrend — symmetric: net move <= -TREND_SLOPE AND lower-highs /
 *      lower-lows.
 *   6. range — every close stays within +/- RANGE_BAND of the mean close.
 *   7. unclassified — anything else.
 */
export function classify(setup: Candle[]): SetupType {
  const n = setup.length;
  const closes = setup.map((c) => c.c);
  const highs = setup.map((c) => c.h);
  const lows = setup.map((c) => c.l);

  const first = closes[0];
  const last = closes[n - 1];
  const netMove = (last - first) / first;

  // Split into halves for higher-high / lower-low structure comparisons.
  const mid = Math.floor(n / 2);
  const firstHalf = closes.slice(0, mid);
  const secondHalf = closes.slice(mid);
  const firstHalfNet = (firstHalf[firstHalf.length - 1] - firstHalf[0]) / firstHalf[0];
  const secondHalfNet = (secondHalf[secondHalf.length - 1] - secondHalf[0]) / secondHalf[0];

  const maxOf = (xs: number[]) => Math.max(...xs);
  const minOf = (xs: number[]) => Math.min(...xs);

  // "Prior range" = everything before the last fifth. The last fifth is where
  // we look for breakouts / fakeouts.
  const lastFifthStart = Math.floor((n * 4) / 5);
  const priorHigh = maxOf(highs.slice(0, lastFifthStart));
  const priorLow = minOf(lows.slice(0, lastFifthStart));
  const lastFifthHigh = maxOf(highs.slice(lastFifthStart));
  const lastFifthLow = minOf(lows.slice(lastFifthStart));

  // ---- 1. failed_breakout: poked above prior high but closed back below it ----
  if (lastFifthHigh > priorHigh && last < priorHigh) {
    return 'failed_breakout';
  }
  // Symmetric downside fakeout (poked below prior low, closed back above).
  if (lastFifthLow < priorLow && last > priorLow) {
    return 'failed_breakout';
  }

  // ---- 2. breakout: final close decisively beyond the prior range ----
  // Gate 3: uses the dedicated BREAKOUT_MARGIN (1.5%) rather than the wider
  // RANGE_BAND, so genuine real-data breakouts that pushed only a little past
  // the prior range are captured instead of falling through to trend/unclassified.
  if (last > priorHigh * (1 + BREAKOUT_MARGIN)) return 'breakout';
  if (last < priorLow * (1 - BREAKOUT_MARGIN)) return 'breakout';

  // ---- 3. reversal: halves trend in opposite directions, both non-trivial ----
  // Gate 3: REVERSAL_SLOPE (2.5%) is lower than TREND_SLOPE so more real turns
  // qualify as reversals.
  const REV = REVERSAL_SLOPE;
  if (
    Math.abs(firstHalfNet) >= REV &&
    Math.abs(secondHalfNet) >= REV &&
    Math.sign(firstHalfNet) !== Math.sign(secondHalfNet)
  ) {
    return 'reversal';
  }

  // ---- 4/5. trends: net move + higher-highs/lows or lower-highs/lows ----
  const firstHalfHigh = maxOf(highs.slice(0, mid));
  const secondHalfHigh = maxOf(highs.slice(mid));
  const firstHalfLow = minOf(lows.slice(0, mid));
  const secondHalfLow = minOf(lows.slice(mid));

  if (netMove >= TREND_SLOPE && secondHalfHigh > firstHalfHigh && secondHalfLow > firstHalfLow) {
    return 'uptrend';
  }
  if (netMove <= -TREND_SLOPE && secondHalfHigh < firstHalfHigh && secondHalfLow < firstHalfLow) {
    return 'downtrend';
  }

  // ---- 6. range: all closes within +/- RANGE_BAND of the mean close ----
  const mean = closes.reduce((s, x) => s + x, 0) / n;
  const within = closes.every((c) => Math.abs((c - mean) / mean) <= RANGE_BAND);
  if (within) return 'range';

  // ---- 7. fallthrough ----
  return 'unclassified';
}

// ===========================================================================
// WHY TEXT — short templated explanation referencing setupType + outcome.
// ===========================================================================

const SETUP_PHRASE: Record<SetupType, string> = {
  uptrend: 'a steady uptrend with rising highs and lows',
  downtrend: 'a steady downtrend with falling highs and lows',
  range: 'a sideways range oscillating around its mean',
  breakout: 'a decisive breakout beyond the prior range',
  failed_breakout: 'a failed breakout that poked past the range then snapped back',
  reversal: 'a reversal where the late trend flipped against the early one',
  unclassified: 'an ambiguous structure with no clean pattern',
};

const OUTCOME_PHRASE: Record<Outcome, string> = {
  very_over: 'the move landed in the top 25% of moves this setup has historically made (much bigger than typical)',
  over: 'the move was bigger than the typical (median) move for this setup',
  under: 'the move was smaller than the typical (median) move for this setup',
  very_under: 'the move landed in the bottom 25% of moves this setup has historically made (much smaller than typical)',
};

function buildWhy(setupType: SetupType, outcome: Outcome): string {
  return (
    `This setup read as ${SETUP_PHRASE[setupType]}; ` +
    `over the next ${FUTURE_WINDOW} candles, ${OUTCOME_PHRASE[outcome]}.`
  );
}

// ===========================================================================
// ASSEMBLY
// ===========================================================================

/** Stable id: FNV hash of the source tag + every candle's OHLC, as a string. */
function challengeId(source: string, setup: Candle[], future: Candle[]): string {
  const all = [...setup, ...future];
  const payload =
    source +
    '|' +
    all.map((c) => `${c.o},${c.h},${c.l},${c.c}`).join(';');
  return hashString(payload).toString(36);
}

/** Intermediate representation before anchors are computed */
interface PreChallenge {
  id: string;
  source: string;
  setup: Candle[];
  future: Candle[];
  setupType: SetupType;
  rawMove: number;
}

function buildPreChallengeFromWindow(source: string, win: RawWindow): PreChallenge | null {
  // Guard against degenerate windows (e.g. a zero/negative anchor).
  if (win.setup.length !== SETUP_WINDOW || win.future.length !== FUTURE_WINDOW) return null;
  const cutoffIndex = win.setup.length - 1;
  if (!win.setup[cutoffIndex] || win.setup[cutoffIndex].c <= 0) return null;

  const { setup, future } = normalizeWindow(win);
  const setupType = classify(setup);
  const rawMove = computeRawMove(setup, future);
  const id = challengeId(source, setup, future);

  return {
    id,
    source,
    setup,
    future,
    setupType,
    rawMove,
  };
}

function finalizeChallenges(
  preChallenges: PreChallenge[],
  quartiles: Record<SetupType, Quartiles>,
): Challenge[] {
  const zero: Quartiles = { q1: 0, q2: 0, q3: 0 };
  return preChallenges.map((pre) => {
    const q = quartiles[pre.setupType] ?? zero;
    const outcome = labelOutcome(pre.rawMove, q);
    const why = buildWhy(pre.setupType, outcome);

    return {
      id: pre.id,
      baseTimeframe: BASE_INTERVAL,
      timeframes: {
        [BASE_INTERVAL]: { setup: pre.setup, future: pre.future },
      },
      outcome,
      setupType: pre.setupType,
      why,
      curated: false,
      rawMove: pre.rawMove,
      anchor: q.q2, // "typical" move = median
    };
  });
}

/**
 * Compute the quartile thresholds (Q1/Q2/Q3) of the rawMove distribution for
 * EACH setupType. These thresholds define the four outcome buckets, so every
 * bucket ends up holding ≈25% of that setup's real history.
 */
function computeQuartiles(preChallenges: PreChallenge[]): Record<SetupType, Quartiles> {
  const moves: Record<string, number[]> = {};
  for (const pre of preChallenges) {
    (moves[pre.setupType] ??= []).push(pre.rawMove);
  }

  const out: Record<string, Quartiles> = {};
  for (const [setupType, arr] of Object.entries(moves)) {
    const sorted = [...arr].sort((a, b) => a - b);
    out[setupType] = {
      q1: round4(quantileSorted(sorted, 0.25)),
      q2: round4(quantileSorted(sorted, 0.5)),
      q3: round4(quantileSorted(sorted, 0.75)),
    };
  }
  return out as Record<SetupType, Quartiles>;
}

function computeBaseRates(challenges: Challenge[], quartiles: Record<SetupType, Quartiles>): BaseRates {
  // Tally the realized per-bucket frequencies per setupType (≈25% each since the
  // buckets ARE the quartiles — but ties at thresholds can nudge them).
  const tally: Record<string, { very_over: number; over: number; under: number; very_under: number; n: number }> = {};
  for (const ch of challenges) {
    const t = (tally[ch.setupType] ??= { very_over: 0, over: 0, under: 0, very_under: 0, n: 0 });
    t[ch.outcome]++;
    t.n++;
  }

  const rates: BaseRates = {};
  for (const [setupType, t] of Object.entries(tally)) {
    const n = t.n;
    const q = quartiles[setupType as SetupType] ?? { q1: 0, q2: 0, q3: 0 };
    const rate: BaseRate = {
      n,
      anchor: q.q2, // typical move = median
      q1: q.q1,
      q2: q.q2,
      q3: q.q3,
      freq: {
        very_under: round4(t.very_under / n),
        under: round4(t.under / n),
        over: round4(t.over / n),
        very_over: round4(t.very_over / n),
      },
    };
    rates[setupType as SetupType] = rate;
  }
  return rates;
}

// ===========================================================================
// MAIN
// ===========================================================================

function main(): void {
  console.log('ChartSense build:data — assembling challenge library');

  // 1. Load series — real if available, else deterministic synthetic.
  let series = loadRealSeries();
  let dataSource: 'binance' | 'synthetic';
  if (series.length > 0) {
    dataSource = 'binance';
    const totalCandles = series.reduce((s, r) => s + r.candles.length, 0);
    console.log(
      `Using REAL Binance data: ${series.length} series, ${totalCandles} candles total.`,
    );
  } else {
    dataSource = 'synthetic';
    series = buildSyntheticSeries();
    const totalCandles = series.reduce((s, r) => s + r.candles.length, 0);
    console.log(
      `No raw CSVs found — using DETERMINISTIC SYNTHETIC data: ` +
        `${series.length} series, ${totalCandles} candles total.`,
    );
  }

  // 2/3/4/5/6. Slice -> normalize -> classify -> compute anchors -> label -> assemble.
  // First pass: build pre-challenges with raw moves.
  const preChallenges: PreChallenge[] = [];
  const seenIds = new Set<string>();
  for (const s of series) {
    const windows = sliceWindows(s.candles);
    for (const win of windows) {
      const pre = buildPreChallengeFromWindow(s.source, win);
      if (!pre) continue;
      if (seenIds.has(pre.id)) continue; // de-dupe identical windows
      seenIds.add(pre.id);
      preChallenges.push(pre);
    }
  }

  console.log(`Built ${preChallenges.length} unique pre-challenges.`);

  // Setup-type counts (pre-bucketing) — the §2 classifier sanity check.
  const typeCounts: Record<string, number> = {};
  for (const pre of preChallenges) typeCounts[pre.setupType] = (typeCounts[pre.setupType] ?? 0) + 1;
  console.log('\nSetup-type counts:');
  for (const [t, c] of Object.entries(typeCounts)) console.log(`  ${t.padEnd(16)} ${c}`);

  // Compute per-setupType quartile thresholds of the rawMove distribution.
  const quartiles = computeQuartiles(preChallenges);
  console.log('\nQuartile thresholds (% move) per setupType:');
  for (const [setupType, q] of Object.entries(quartiles)) {
    console.log(
      `  ${setupType.padEnd(16)} q1=${q.q1.toFixed(4)}  q2=${q.q2.toFixed(4)}  q3=${q.q3.toFixed(4)}`,
    );
  }

  // Second pass: apply outcome bucketing using the quartile thresholds.
  const challenges = finalizeChallenges(preChallenges, quartiles);

  console.log(`\nFinalized ${challenges.length} challenges with 4-bucket outcomes.`);

  if (challenges.length < MIN_CHALLENGES) {
    // Hard failure: the acceptance criteria require >=500. With the synthetic
    // fallback sized as it is, this should not happen — surface loudly if it does.
    throw new Error(
      `Only ${challenges.length} challenges (< MIN_CHALLENGES=${MIN_CHALLENGES}). ` +
        `Increase series count/length or lower the stride.`,
    );
  }

  // 7. Emit.
  const baseRates = computeBaseRates(challenges, quartiles);

  const challengesPath = join(OUT_DIR, 'challenges.json');
  const baseRatesPath = join(OUT_DIR, 'baseRates.json');
  writeFileSync(challengesPath, JSON.stringify(challenges));
  writeFileSync(baseRatesPath, JSON.stringify(baseRates, null, 2));

  console.log(`Wrote ${challengesPath} (${challenges.length} challenges).`);
  console.log(`Wrote ${baseRatesPath}.`);

  // Distribution summary (handy sanity check).
  console.log('\nOutcome distribution:');
  const outc: Record<string, number> = { very_over: 0, over: 0, under: 0, very_under: 0 };
  for (const c of challenges) outc[c.outcome]++;
  console.log(`  very_over=${outc.very_over}  over=${outc.over}  under=${outc.under}  very_under=${outc.very_under}`);
  console.log('\nPer-setup bucket frequencies (should each be ≈25%):');
  for (const [t, r] of Object.entries(baseRates)) {
    const f = r!.freq;
    console.log(
      `  ${t.padEnd(16)} n=${String(r!.n).padStart(4)}  ` +
        `vu=${(f.very_under * 100).toFixed(1)}%  u=${(f.under * 100).toFixed(1)}%  ` +
        `o=${(f.over * 100).toFixed(1)}%  vo=${(f.very_over * 100).toFixed(1)}%  ` +
        `(median=${r!.anchor.toFixed(3)}%)`,
    );
  }
  console.log(`\nData source: ${dataSource}.`);
}

// Only run when executed directly (not when imported by the test suite).
// import.meta.url vs argv[1] comparison is the standard ESM "main module" check.
const isMain = (() => {
  try {
    const invoked = process.argv[1] ? new URL(`file://${process.argv[1]}`).pathname : '';
    return import.meta.url.endsWith('build.ts') && invoked.endsWith('build.ts');
  } catch {
    return false;
  }
})();

if (isMain) {
  main();
}
