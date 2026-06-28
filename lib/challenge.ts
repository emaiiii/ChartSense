// lib/challenge.ts
// SHARED CONTRACT between the offline pipeline and the Next.js app.
// Keeping these types in one place means the JSON the pipeline emits and the
// JSON the app consumes can never drift. Do NOT duplicate these definitions.

export type Outcome = 'very_under' | 'under' | 'over' | 'very_over';

export type SetupType =
  | 'uptrend'
  | 'downtrend'
  | 'range'
  | 'breakout'
  | 'failed_breakout'
  | 'reversal'
  | 'unclassified';

export interface Candle {
  t: number; // relative index 0..N, NOT a real timestamp
  o: number;
  h: number;
  l: number;
  c: number;
}

export interface TimeframeSeries {
  setup: Candle[]; // shown before answer
  future: Candle[]; // revealed AFTER answer only
}

export interface Challenge {
  id: string; // stable hash; used for daily determinism
  baseTimeframe: '1h'; // v1 always '1h'
  timeframes: {
    // v1: only the base key present, but schema is multi-timeframe-ready
    [tf: string]: TimeframeSeries;
  };
  outcome: Outcome; // computed; NEVER sent pre-answer
  setupType: SetupType; // for base-rate grouping
  why: string; // short generated/templated explanation
  curated: boolean; // whether this challenge has been manually verified
  rawMove: number; // the raw % move from cutoff to end of future window
  anchor: number; // the "typical" move for this setupType (= median / Q2)
}

// Per-bucket historical frequencies for a setup type. Each ≈ 0.25 because the
// buckets ARE the quartiles of that setup's real move distribution.
export interface BucketFreq {
  very_under: number;
  under: number;
  over: number;
  very_over: number;
}

/**
 * The benchmark shown to the player BEFORE they answer (rule #1 safe). It is a
 * HISTORICAL AGGREGATE over the setup type — the typical (median) move and the
 * quartile thresholds — NOT this challenge's actual move. Crucially it carries
 * NO setupType label, NO future, and NO outcome: just anonymized numbers, so it
 * cannot reveal what THIS chart does or which named pattern it is.
 */
export interface Benchmark {
  window: number; // how many future candles the move is measured over
  median: number; // typical move % for this setup (= Q2)
  q1: number; // 25th percentile move %
  q3: number; // 75th percentile move %
  freq: BucketFreq; // ≈25% each, by construction
}

// What the browser receives BEFORE answering — no future, no outcome,
// no setupType label. The benchmark (aggregate stats) is allowed.
export interface ChallengePublic {
  id: string;
  baseTimeframe: string;
  timeframes: { [tf: string]: { setup: Candle[] } };
  benchmark?: Benchmark; // historical aggregate for the (hidden) setup type
  setupType?: never; // withheld pre-answer
}

// Base rates computed across the whole library per setupType. The four buckets
// are quartiles of the setup's real rawMove distribution, so `freq` is ≈25%
// each and the q1/q2/q3 thresholds define the buckets.
export interface BaseRate {
  n: number;
  anchor: number; // typical move = median (Q2)
  q1: number; // quartile thresholds of rawMove for this setup type
  q2: number;
  q3: number;
  freq: BucketFreq; // per-bucket historical frequency (≈0.25 each)
}
export type BaseRates = { [setupType in SetupType]?: BaseRate };

// The response from POST /api/challenge — the ONLY place future/outcome appear.
export interface AnswerResult {
  correct: boolean;
  outcome: Outcome;
  future: Candle[];
  baseRate: BaseRate;
  why: string;
  anchor: number; // shown at reveal
  rawMove: number; // actual % move shown at reveal
}

// ---------------------------------------------------------------------------
// Helpers shared by pipeline + app. Pure functions only (no React/Next imports).
// ---------------------------------------------------------------------------

/**
 * Strip a full Challenge down to the public, pre-answer payload.
 * This is the single chokepoint that guarantees rule #1 (no future/outcome
 * leaks to the client). Both the local-import path and the API route MUST
 * use this — never hand-roll the projection.
 *
 * `benchmark` is an OPTIONAL aggregate-stats object for the challenge's setup
 * type (median + quartile thresholds). It is computed from the per-setupType
 * base rates, NOT from this challenge's own future, so passing it through here
 * cannot leak the answer: it carries no setupType label, no future, no outcome.
 */
export function toPublic(c: Challenge, benchmark?: Benchmark): ChallengePublic {
  const timeframes: ChallengePublic['timeframes'] = {};
  for (const [tf, series] of Object.entries(c.timeframes)) {
    timeframes[tf] = { setup: series.setup };
  }
  const out: ChallengePublic = {
    id: c.id,
    baseTimeframe: c.baseTimeframe,
    timeframes,
  };
  if (benchmark) out.benchmark = benchmark;
  return out;
}

/**
 * Build the pre-answer Benchmark from a setup type's BaseRate. Pure projection
 * of aggregate stats — independent of any single challenge's outcome.
 */
export function buildBenchmark(rate: BaseRate, window: number): Benchmark {
  return {
    window,
    median: rate.q2,
    q1: rate.q1,
    q3: rate.q3,
    freq: rate.freq,
  };
}

/**
 * Deterministic 32-bit FNV-1a hash of a string -> non-negative integer.
 * Used for stable challenge ids and daily-by-date selection so the result is
 * identical across server restarts and machines (Math.random is NOT allowed).
 */
export function hashString(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0; // force unsigned 32-bit
}

/** Current UTC date as YYYY-MM-DD (the daily-challenge key). */
export function utcDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Pick the daily challenge index deterministically from the UTC date so every
 * user gets the same chart and it's stable until UTC midnight.
 *
 * TODO(decision): `% libraryLength` has slight modulo bias (the top of the
 * 2^32 hash range doesn't divide evenly). Negligible for a once-a-day pick over
 * ~hundreds of challenges; revisit only if daily-distribution fairness matters.
 */
export function dailyIndex(dateKey: string, libraryLength: number): number {
  if (libraryLength <= 0) return 0;
  return hashString(dateKey) % libraryLength;
}
