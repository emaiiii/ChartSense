// lib/library.ts
// Server-only data access for the committed challenge library. Loads
// challenges.json + baseRates.json ONCE at module scope (Node caches the JSON
// import) and exposes typed lookups. This file must never be imported into a
// client component — it pulls the full library (including future/outcome) into
// the bundle, which is exactly what the API route is here to gate.

import challengesJson from '@/pipeline/challenges.json';
import baseRatesJson from '@/pipeline/baseRates.json';
import { dailyIndex } from '@/lib/challenge';
import type { Challenge, BaseRates, BaseRate, SetupType } from '@/lib/challenge';

// Cast the imported JSON to the shared contract. The pipeline emits exactly this
// shape; the cast keeps the JSON contract and the TS types from drifting.
const LIBRARY = challengesJson as unknown as Challenge[];
const BASE_RATES = baseRatesJson as unknown as BaseRates;

// id -> Challenge index for O(1) POST lookups.
const BY_ID = new Map<string, Challenge>(LIBRARY.map((c) => [c.id, c]));

/** The full in-memory library (server-side only). */
export function getLibrary(): Challenge[] {
  return LIBRARY;
}

/** Look up a challenge by its stable id, or undefined if unknown. */
export function getById(id: string): Challenge | undefined {
  return BY_ID.get(id);
}

/**
 * Base rate for a setup type. Falls back to a flat 25%-per-bucket split (n=0)
 * with zeroed quartile thresholds if the pipeline produced no entry for that
 * type, so the reveal/benchmark always have something to render.
 */
export function getBaseRate(setupType: SetupType): BaseRate {
  return (
    BASE_RATES[setupType] ?? {
      n: 0,
      anchor: 0,
      q1: 0,
      q2: 0,
      q3: 0,
      freq: { very_under: 0.25, under: 0.25, over: 0.25, very_over: 0.25 },
    }
  );
}

/**
 * Filter challenges by setup type.
 */
export function filterBySetupType(
  challenges: Challenge[],
  setupType: SetupType
): Challenge[] {
  return challenges.filter((c) => c.setupType === setupType);
}

/**
 * Filter challenges by curation status.
 */
export function filterByCurated(
  challenges: Challenge[],
  curated: boolean
): Challenge[] {
  return challenges.filter((c) => c.curated === curated);
}

/**
 * Get challenges for drill mode: filtered by setup type and randomized.
 * Uses a deterministic seed based on setup type for consistency.
 */
export function getDrillChallenges(
  challenges: Challenge[],
  setupType: SetupType,
  count: number
): Challenge[] {
  const filtered = filterBySetupType(challenges, setupType);
  if (filtered.length === 0) return [];

  // Deterministic shuffle using setup type as seed
  const seeded = [...filtered];
  const seed = dailyIndex(setupType, 1000000); // Use hashString via dailyIndex

  // Fisher-Yates shuffle with seeded random
  for (let i = seeded.length - 1; i > 0; i--) {
    const j = ((seed + i) * 0x01000193) % (i + 1);
    [seeded[i], seeded[j]] = [seeded[j], seeded[i]];
  }

  return seeded.slice(0, count);
}

/**
 * Count available challenges per setup type across the given library, plus a
 * `total`. Powers the Problems page category cards (each card shows how many
 * charts back it). Setup types with no challenges are present with count 0.
 */
export function getCategoryCounts(
  challenges: Challenge[]
): Record<SetupType, number> & { total: number } {
  const counts = {
    uptrend: 0,
    downtrend: 0,
    range: 0,
    breakout: 0,
    failed_breakout: 0,
    reversal: 0,
    unclassified: 0,
    total: challenges.length,
  } as Record<SetupType, number> & { total: number };

  for (const c of challenges) counts[c.setupType]++;
  return counts;
}

/**
 * Get a random challenge for practice mode, optionally filtered by setup type.
 */
export function getPracticeChallenge(
  challenges: Challenge[],
  setupType?: SetupType
): Challenge | null {
  const filtered = setupType
    ? filterBySetupType(challenges, setupType)
    : challenges;

  if (filtered.length === 0) return null;

  // Use Math.random for truly random practice selection
  const randomIndex = Math.floor(Math.random() * filtered.length);
  return filtered[randomIndex];
}
