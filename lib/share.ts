// lib/share.ts
// Pure, testable helpers for the shareable result card (spec §4, §8).
// NO React/Next imports — unit-testable.
//
// SPOILER-SAFETY (the non-negotiable rule for this phase): the share URL must
// NEVER carry the chart's answer. This module is the single source of truth for
// what goes into the share URL, and BY CONSTRUCTION it only ever serializes the
// USER'S result/streak/accuracy — there is no code path here that can serialize
// `outcome`, `future`, a challenge `id`, a `guess`, or an `answer`. When in
// doubt, leave it out.

/**
 * The only data the share card carries:
 *  - correct:  whether the USER got their last challenge right (their result,
 *              NOT the chart's answer — correct/incorrect reveals nothing about
 *              which direction the chart went).
 *  - streak:   current consecutive-correct streak (>= 0).
 *  - accuracy: running accuracy as an integer percent (0..100).
 */
export interface ShareStats {
  correct: boolean;
  streak: number;
  accuracy: number;
}

// The exact, exhaustive set of query keys the share URL may ever contain.
// Keeping these named constants (and asserting on them in tests) makes the
// spoiler-safety guarantee mechanical rather than aspirational.
export const SHARE_PARAM_KEYS = ['correct', 'streak', 'accuracy'] as const;

/** Clamp a value into [min, max], coercing non-finite input to `min`. */
function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Normalize raw stats into safe, in-range values. */
function sanitize(stats: ShareStats): ShareStats {
  return {
    correct: Boolean(stats.correct),
    streak: Math.floor(clamp(stats.streak, 0, Number.MAX_SAFE_INTEGER)),
    accuracy: Math.round(clamp(stats.accuracy, 0, 100)),
  };
}

/**
 * Build the query params for the share image URL.
 *
 * This is the chokepoint: it reads ONLY the three result/streak/accuracy fields
 * off `ShareStats`. Even if a caller passed a wider object, nothing else can
 * leak — we never iterate the input, we name each safe field explicitly.
 */
export function buildShareParams(stats: ShareStats): URLSearchParams {
  const safe = sanitize(stats);
  const params = new URLSearchParams();
  params.set('correct', safe.correct ? '1' : '0');
  params.set('streak', String(safe.streak));
  params.set('accuracy', String(safe.accuracy));
  return params;
}

/** Accept the various shapes Next/route handlers hand us for search params. */
type SearchParamsInput =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function readParam(
  input: SearchParamsInput,
  key: string,
): string | undefined {
  if (input instanceof URLSearchParams) {
    return input.get(key) ?? undefined;
  }
  const raw = input[key];
  return Array.isArray(raw) ? raw[0] : raw;
}

/**
 * Parse + validate share params back into `ShareStats`, clamping to safe ranges
 * (accuracy 0..100, streak >= 0, correct boolean). Garbage/missing input falls
 * back to sensible defaults — never throws.
 */
export function parseShareParams(input: SearchParamsInput): ShareStats {
  const correctRaw = readParam(input, 'correct');
  const streakRaw = readParam(input, 'streak');
  const accuracyRaw = readParam(input, 'accuracy');

  return sanitize({
    correct: correctRaw === '1' || correctRaw === 'true',
    streak: Number.parseInt(streakRaw ?? '', 10) || 0,
    accuracy: Number.parseInt(accuracyRaw ?? '', 10) || 0,
  });
}

/**
 * Build the share IMAGE url (the OG image endpoint). `baseUrl` is optional — when
 * omitted the result is a root-relative path, which is what `<meta og:image>`
 * and a "Download image" link both want in the browser. Pass an absolute origin
 * when you need a fully-qualified URL (e.g. server-side metadata).
 */
export function shareImageUrl(stats: ShareStats, baseUrl?: string): string {
  const query = buildShareParams(stats).toString();
  const path = `/api/share?${query}`;
  if (!baseUrl) return path;
  // Trim a trailing slash so we don't produce `//api/share`.
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}
