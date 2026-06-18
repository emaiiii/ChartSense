// lib/curation.ts
// Curation storage and merge logic for v1.1 migration.
// Allows manual review and classification override of auto-generated challenges.

import type { SetupType, Challenge } from './challenge';

export interface Curation {
  setupType: SetupType;  // may override auto-classification
  curated: boolean;      // true = manually verified
  timestamp: number;     // when curated
}

export type Curations = Record<string, Curation>;  // keyed by challenge ID

/**
 * Merges a curation record into a challenge, overriding the setupType and
 * curated flag if a curation exists.
 *
 * @param challenge The base challenge from challenges.json
 * @param curation The optional curation override
 * @returns A new challenge object with curation applied (does not mutate input)
 */
export function mergeCuration(challenge: Challenge, curation?: Curation): Challenge {
  if (!curation) {
    return challenge;
  }

  return {
    ...challenge,
    setupType: curation.setupType,
    curated: curation.curated,
  };
}

/**
 * Applies curations to an array of challenges.
 *
 * @param challenges Array of base challenges
 * @param curations Map of curations by challenge ID
 * @returns New array of challenges with curations applied
 */
export function mergeCurations(
  challenges: Challenge[],
  curations: Curations
): Challenge[] {
  return challenges.map((challenge) =>
    mergeCuration(challenge, curations[challenge.id])
  );
}
