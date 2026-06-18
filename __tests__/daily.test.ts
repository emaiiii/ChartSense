// __tests__/daily.test.ts
// Spec §8 acceptance: the daily challenge id is identical across two requests on
// the same UTC date, and changes across dates. The selection is a pure function
// of the date key (pickDaily -> dailyIndex), so we test that determinism here
// plus the live GET ?mode=daily stability within a single UTC day.

import { describe, it, expect } from 'vitest';
import { pickDaily, getDailyChallenge, getLibrary } from '@/lib/library';
import { dailyIndex, utcDateKey } from '@/lib/challenge';
import { GET } from '@/app/api/challenge/route';

describe('daily challenge determinism', () => {
  it('returns the SAME challenge for the same UTC date, every time', () => {
    const a = pickDaily('2026-06-16');
    const b = pickDaily('2026-06-16');
    expect(a.id).toBe(b.id);
  });

  it('is a pure function of the date key (no clock/RNG)', () => {
    // dailyIndex must be stable for a given (dateKey, length).
    expect(dailyIndex('2026-06-16', 784)).toBe(dailyIndex('2026-06-16', 784));
    expect(dailyIndex('2026-01-01', 784)).toBe(dailyIndex('2026-01-01', 784));
  });

  it('varies across dates (not everyone-gets-day-zero)', () => {
    const week = ['2026-06-15', '2026-06-16', '2026-06-17', '2026-06-18', '2026-06-19'];
    const ids = new Set(week.map((d) => pickDaily(d).id));
    // At least two distinct charts across a 5-day window (selection actually moves).
    expect(ids.size).toBeGreaterThan(1);
  });

  it('GET ?mode=daily is stable across two requests in the same UTC day', async () => {
    const today = utcDateKey(new Date());
    const r1 = await GET(new Request('http://localhost/api/challenge?mode=daily'));
    const r2 = await GET(new Request('http://localhost/api/challenge?mode=daily'));
    const d1 = await r1.json();
    const d2 = await r2.json();
    expect(d1.id).toBe(d2.id);
    // And it equals the deterministic pick for today's date.
    expect(d1.id).toBe(pickDaily(today).id);
    // Sanity: still no leak in the daily payload.
    expect(d1).not.toHaveProperty('outcome');
    expect(d1.timeframes['1h']).not.toHaveProperty('future');
  });
});

describe('getDailyChallenge (v1.1 curated-only selection)', () => {
  const library = getLibrary();
  const curatedCount = library.filter((c) => c.curated).length;

  it('returns only curated challenges when they exist', () => {
    const dates = Array.from({ length: 30 }, (_, i) =>
      `2026-06-${String(i + 1).padStart(2, '0')}`
    );

    dates.forEach((date) => {
      const challenge = getDailyChallenge(library, date);
      if (challenge) {
        expect(challenge.curated).toBe(true);
      } else {
        // Should only be null if no curated challenges exist
        expect(curatedCount).toBe(0);
      }
    });
  });

  it('is deterministic for the same date', () => {
    const dateKey = '2026-06-17';
    const c1 = getDailyChallenge(library, dateKey);
    const c2 = getDailyChallenge(library, dateKey);
    expect(c1?.id).toBe(c2?.id);
  });

  it('varies across different dates when multiple curated challenges exist', () => {
    // Generate 30 dates to ensure we see variation if there are multiple curated challenges
    const dates = Array.from({ length: 30 }, (_, i) =>
      `2026-06-${String(i + 1).padStart(2, '0')}`
    );
    const challenges = dates.map((d) => getDailyChallenge(library, d));
    const ids = new Set(challenges.filter((c) => c !== null).map((c) => c?.id));

    // If no curated challenges, all results should be null
    if (curatedCount === 0) {
      expect(ids.size).toBe(0);
      expect(challenges.every((c) => c === null)).toBe(true);
    } else if (curatedCount === 1) {
      // With only 1 curated challenge, it's always the same
      expect(ids.size).toBe(1);
    } else {
      // With multiple curated challenges, we should see variation across 30 days
      expect(ids.size).toBeGreaterThan(1);
    }
  });

  it('returns null if no curated challenges exist', () => {
    const empty = getDailyChallenge([], '2026-06-17');
    expect(empty).toBeNull();
  });
});
