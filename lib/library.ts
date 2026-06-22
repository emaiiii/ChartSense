// lib/library.ts
// Server-only data access for the committed challenge library. Loads
// challenges.json + baseRates.json ONCE at module scope (Node caches the JSON
// import) and exposes typed lookups. This file must never be imported into a
// client component — it pulls the full library (including future/outcome) into
// the bundle, which is exactly what the API route is here to gate.

import { readFileSync } from 'fs';
import path from 'path';
import challengesJson from '@/pipeline/challenges.json';
import baseRatesJson from '@/pipeline/baseRates.json';
import { dailyIndex } from '@/lib/challenge';
import { mergeCurations } from '@/lib/curation';
import type { Curations } from '@/lib/curation';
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
 * Base rate for a setup type. Falls back to a flat 1/3 split (n=0) if the
 * pipeline produced no entry for that type, so the reveal always has something.
 */
export function getBaseRate(setupType: SetupType): BaseRate {
  return BASE_RATES[setupType] ?? { up: 1 / 3, sideways: 1 / 3, down: 1 / 3, n: 0, anchor: 0 };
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

// The committed curation overlay (hand-verified ids). Read from disk so the
// daily pool tracks the SAME curations.json the /api/curate admin path writes,
// rather than a second source of truth. Mirrors the fs read in
// app/api/challenges/route.ts — kept synchronous because the daily selection is
// called from request handlers that already do sync JSON imports at module scope.
const CURATIONS_PATH = path.join(process.cwd(), 'public', 'data', 'curations.json');

/**
 * Load the curation overlay from disk. Returns {} if the file is missing or
 * unreadable, matching the graceful-degrade pattern used elsewhere. Never throws.
 */
export function loadCurations(): Curations {
  try {
    return JSON.parse(readFileSync(CURATIONS_PATH, 'utf-8')) as Curations;
  } catch {
    return {};
  }
}

/**
 * The deterministic daily challenge for a UTC date key (YYYY-MM-DD).
 *
 * Selection rules (spec §3):
 *  - The pool is the CURATED set only — `mergeCurations()` applies the overlay,
 *    then `filterByCurated(.., true)` keeps the hand-verified charts. The daily
 *    is the one chart every user shares, so it must be from the verified pool.
 *  - The index is `dailyIndex(dateKey, pool.length)` = `hash(dateKey) % pool.length`,
 *    so the same UTC date yields the same id for everyone and it rolls at UTC
 *    midnight (a new dateKey re-hashes).
 *
 * Throws if the curated pool is empty — that is a misconfiguration (the seed in
 * public/data/curations.json must mark at least one id `curated: true`), and a
 * silent fallback to a non-curated chart would violate the shared-daily contract.
 */
export function getDailyChallenge(dateKey: string): Challenge {
  const curated = filterByCurated(mergeCurations(LIBRARY, loadCurations()), true);
  if (curated.length === 0) {
    throw new Error(
      'Daily challenge pool is empty: no curated challenges. ' +
        'Seed public/data/curations.json with at least one curated:true id.',
    );
  }
  return curated[dailyIndex(dateKey, curated.length)];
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
