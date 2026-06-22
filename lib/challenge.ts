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
  anchor: number; // the expected % move for this setupType
}

// What the browser receives BEFORE answering — no future, no outcome.
export interface ChallengePublic {
  id: string;
  baseTimeframe: string;
  timeframes: { [tf: string]: { setup: Candle[] } };
  setupType?: never; // withheld pre-answer
}

// Base rates computed across the whole library per setupType.
export interface BaseRate {
  up: number;
  sideways: number;
  down: number;
  n: number;
  anchor: number; // the per-setupType historical average move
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
  score: number; // points earned for this guess (computeScore: +3/+2/0/-2)
}

// ---------------------------------------------------------------------------
// Helpers shared by pipeline + app. Pure functions only (no React/Next imports).
// ---------------------------------------------------------------------------

/**
 * Strip a full Challenge down to the public, pre-answer payload.
 * This is the single chokepoint that guarantees rule #1 (no future/outcome
 * leaks to the client). Both the local-import path and the API route MUST
 * use this — never hand-roll the projection.
 */
export function toPublic(c: Challenge): ChallengePublic {
  const timeframes: ChallengePublic['timeframes'] = {};
  for (const [tf, series] of Object.entries(c.timeframes)) {
    timeframes[tf] = { setup: series.setup };
  }
  return {
    id: c.id,
    baseTimeframe: c.baseTimeframe,
    timeframes,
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
