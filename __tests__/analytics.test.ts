// __tests__/analytics.test.ts
// Guards the zero-config / no-leak contract for analytics (lib/analytics.ts):
// with NO NEXT_PUBLIC_POSTHOG_KEY set (the default in the test env), nothing
// initializes and capture() is a silent no-op — no posthog.init, no
// posthog.capture, no throw. This is the single chokepoint that lets the app
// run fully anonymously.

import { describe, it, expect, vi } from 'vitest';
import posthog from 'posthog-js';
import { capture, initAnalytics, isAnalyticsConfigured } from '@/lib/analytics';

vi.mock('posthog-js', () => ({
  default: { init: vi.fn(), capture: vi.fn() },
}));

describe('analytics no-op without key', () => {
  it('reports unconfigured when NEXT_PUBLIC_POSTHOG_KEY is absent', () => {
    expect(isAnalyticsConfigured()).toBe(false);
  });

  it('initAnalytics does not initialize PostHog without a key', () => {
    initAnalytics();
    expect(posthog.init).not.toHaveBeenCalled();
  });

  it('capture is a silent no-op (no throw, no network call) without a key', () => {
    expect(() => capture('landing_viewed')).not.toThrow();
    expect(() => capture('prediction_submitted', { bucket: 'over' })).not.toThrow();
    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
