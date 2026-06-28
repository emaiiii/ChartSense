// lib/analytics.ts
// PostHog analytics for the conversion/retention funnel. CRITICAL: this mirrors
// the Supabase pattern (lib/supabaseClient.ts) — the whole analytics layer is
// gated on NEXT_PUBLIC_POSTHOG_KEY. When the key is absent the app runs fully
// anonymously: every entry point here is a SILENT no-op (no init, no network,
// no console noise). Local dev and anonymous play behave identically with or
// without the key.
//
// This module is the single chokepoint for the no-op guarantee: callers import
// `capture()` from here and NEVER touch `posthog` directly, so the env-gate and
// the "initialized?" check live in exactly one place.
//
// PRIVACY (rule #1): events fired BEFORE the user answers must never carry the
// withheld answer (setupType / future / outcome). Only post-reveal events
// (reveal_viewed) may include outcome-derived data.

import posthog from 'posthog-js';

const KEY = process.env.NEXT_PUBLIC_POSTHOG_KEY;
const HOST = process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';

/** True only when the PostHog public key is present and non-empty. */
export function isAnalyticsConfigured(): boolean {
  return Boolean(KEY);
}

// Becomes true only after a successful client-side init (key present + in the
// browser). `capture()` keys off THIS, so any call before/without init no-ops.
let initialized = false;

/**
 * Initialize PostHog exactly once, client-side, only when configured. Safe to
 * call repeatedly (idempotent) and safe to call when unconfigured (no-op).
 */
export function initAnalytics(): void {
  if (initialized) return;
  if (!isAnalyticsConfigured()) return; // no key -> stay anonymous, never init
  if (typeof window === 'undefined') return; // client-only

  posthog.init(KEY as string, {
    api_host: HOST,
    // Autocapture pageviews + return-visit/retention cohorts are handled by
    // PostHog once initialized (no custom return-visit event needed).
    capture_pageview: true,
    capture_pageleave: true,
    autocapture: true,
    persistence: 'localStorage+cookie',
  });
  initialized = true;
}

/** The funnel events we instrument. Keep names snake_case and stable. */
export type AnalyticsEvent =
  | 'landing_viewed'
  | 'problems_viewed'
  | 'category_selected'
  | 'challenge_viewed'
  | 'prediction_submitted'
  | 'reveal_viewed'
  | 'next_challenge';

/**
 * Typed capture wrapper — the ONE function the app calls. When PostHog isn't
 * initialized (no key, SSR, or pre-init) this is a silent no-op: no throw, no
 * network. This is the single point that enforces the zero-config guarantee.
 */
export function capture(event: AnalyticsEvent, props?: Record<string, unknown>): void {
  if (!initialized) return;
  posthog.capture(event, props);
}
