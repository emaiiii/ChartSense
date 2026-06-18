// __tests__/library-selection.test.ts
// Test suite for challenge selection and filtering functions in lib/library.ts
// Covers: filterBySetupType, filterByCurated, getDrillChallenges,
// getDailyChallenge, and getPracticeChallenge.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  filterBySetupType,
  filterByCurated,
  getDrillChallenges,
  getDailyChallenge,
  getPracticeChallenge,
} from '@/lib/library';
import type { Challenge, SetupType } from '@/lib/challenge';

// Mock challenge data for testing
function createMockChallenge(
  id: string,
  setupType: SetupType,
  curated: boolean
): Challenge {
  return {
    id,
    baseTimeframe: '1h',
    timeframes: {
      '1h': {
        setup: [{ t: 0, o: 100, h: 105, l: 95, c: 102 }],
        future: [{ t: 1, o: 102, h: 110, l: 100, c: 108 }],
      },
    },
    outcome: 'over',
    setupType,
    why: 'Test challenge',
    curated,
    rawMove: 5.88,
    anchor: 3.5,
  };
}

describe('filterBySetupType', () => {
  const challenges = [
    createMockChallenge('1', 'uptrend', true),
    createMockChallenge('2', 'downtrend', true),
    createMockChallenge('3', 'uptrend', false),
    createMockChallenge('4', 'range', true),
    createMockChallenge('5', 'uptrend', true),
  ];

  it('filters challenges by setup type', () => {
    const uptrends = filterBySetupType(challenges, 'uptrend');
    expect(uptrends).toHaveLength(3);
    expect(uptrends.every((c) => c.setupType === 'uptrend')).toBe(true);
  });

  it('returns empty array when no matches', () => {
    const breakouts = filterBySetupType(challenges, 'breakout');
    expect(breakouts).toHaveLength(0);
  });

  it('handles empty input array', () => {
    const result = filterBySetupType([], 'uptrend');
    expect(result).toEqual([]);
  });

  it('filters all setup types correctly', () => {
    const allTypes: SetupType[] = [
      'uptrend',
      'downtrend',
      'range',
      'breakout',
      'failed_breakout',
      'reversal',
      'unclassified',
    ];

    allTypes.forEach((type) => {
      const filtered = filterBySetupType(challenges, type);
      expect(filtered.every((c) => c.setupType === type)).toBe(true);
    });
  });
});

describe('filterByCurated', () => {
  const challenges = [
    createMockChallenge('1', 'uptrend', true),
    createMockChallenge('2', 'downtrend', false),
    createMockChallenge('3', 'range', true),
    createMockChallenge('4', 'breakout', false),
    createMockChallenge('5', 'uptrend', true),
  ];

  it('filters for curated challenges only', () => {
    const curated = filterByCurated(challenges, true);
    expect(curated).toHaveLength(3);
    expect(curated.every((c) => c.curated === true)).toBe(true);
  });

  it('filters for non-curated challenges only', () => {
    const notCurated = filterByCurated(challenges, false);
    expect(notCurated).toHaveLength(2);
    expect(notCurated.every((c) => c.curated === false)).toBe(true);
  });

  it('handles empty input array', () => {
    const result = filterByCurated([], true);
    expect(result).toEqual([]);
  });

  it('returns empty array when no matches', () => {
    const allCurated = [
      createMockChallenge('1', 'uptrend', true),
      createMockChallenge('2', 'downtrend', true),
    ];
    const result = filterByCurated(allCurated, false);
    expect(result).toHaveLength(0);
  });
});

describe('getDrillChallenges', () => {
  const challenges = [
    createMockChallenge('1', 'uptrend', true),
    createMockChallenge('2', 'uptrend', true),
    createMockChallenge('3', 'uptrend', false),
    createMockChallenge('4', 'downtrend', true),
    createMockChallenge('5', 'uptrend', true),
    createMockChallenge('6', 'uptrend', false),
    createMockChallenge('7', 'uptrend', true),
  ];

  it('returns up to count challenges of the specified setup type', () => {
    const drill = getDrillChallenges(challenges, 'uptrend', 3);
    expect(drill).toHaveLength(3);
    expect(drill.every((c) => c.setupType === 'uptrend')).toBe(true);
  });

  it('returns all matching challenges if count exceeds available', () => {
    const drill = getDrillChallenges(challenges, 'downtrend', 10);
    expect(drill).toHaveLength(1);
    expect(drill[0].setupType).toBe('downtrend');
  });

  it('returns empty array when no challenges match setup type', () => {
    const drill = getDrillChallenges(challenges, 'breakout', 5);
    expect(drill).toEqual([]);
  });

  it('returns deterministic results for same setup type', () => {
    const drill1 = getDrillChallenges(challenges, 'uptrend', 5);
    const drill2 = getDrillChallenges(challenges, 'uptrend', 5);
    expect(drill1.map((c) => c.id)).toEqual(drill2.map((c) => c.id));
  });

  it('handles count of 0', () => {
    const drill = getDrillChallenges(challenges, 'uptrend', 0);
    expect(drill).toEqual([]);
  });

  it('handles empty input array', () => {
    const drill = getDrillChallenges([], 'uptrend', 5);
    expect(drill).toEqual([]);
  });

  it('includes both curated and non-curated challenges', () => {
    const drill = getDrillChallenges(challenges, 'uptrend', 10);
    const curatedCount = drill.filter((c) => c.curated).length;
    const notCuratedCount = drill.filter((c) => !c.curated).length;
    expect(curatedCount).toBeGreaterThan(0);
    expect(notCuratedCount).toBeGreaterThan(0);
  });
});

describe('getDailyChallenge', () => {
  const challenges = [
    createMockChallenge('1', 'uptrend', true),
    createMockChallenge('2', 'downtrend', false),
    createMockChallenge('3', 'range', true),
    createMockChallenge('4', 'breakout', false),
    createMockChallenge('5', 'uptrend', true),
  ];

  it('returns a curated challenge deterministically for a date', () => {
    const daily1 = getDailyChallenge(challenges, '2026-06-17');
    const daily2 = getDailyChallenge(challenges, '2026-06-17');
    expect(daily1).not.toBeNull();
    expect(daily2).not.toBeNull();
    expect(daily1?.id).toBe(daily2?.id);
    expect(daily1?.curated).toBe(true);
  });

  it('returns different challenges for different dates', () => {
    const dates = ['2026-06-15', '2026-06-16', '2026-06-17', '2026-06-18', '2026-06-19'];
    const ids = new Set(dates.map((d) => getDailyChallenge(challenges, d)?.id));
    // Should have at least 2 distinct challenges across 5 days
    expect(ids.size).toBeGreaterThan(1);
  });

  it('only selects from curated challenges', () => {
    const dates = Array.from({ length: 20 }, (_, i) => `2026-06-${String(i + 1).padStart(2, '0')}`);
    const dailies = dates.map((d) => getDailyChallenge(challenges, d));
    dailies.forEach((daily) => {
      expect(daily?.curated).toBe(true);
    });
  });

  it('returns null when no curated challenges exist', () => {
    const notCurated = [
      createMockChallenge('1', 'uptrend', false),
      createMockChallenge('2', 'downtrend', false),
    ];
    const daily = getDailyChallenge(notCurated, '2026-06-17');
    expect(daily).toBeNull();
  });

  it('handles empty input array', () => {
    const daily = getDailyChallenge([], '2026-06-17');
    expect(daily).toBeNull();
  });

  it('uses consistent hashing for date keys', () => {
    // Same date should always produce same result
    const results = Array.from({ length: 10 }, () =>
      getDailyChallenge(challenges, '2026-12-25')
    );
    const uniqueIds = new Set(results.map((r) => r?.id));
    expect(uniqueIds.size).toBe(1);
  });
});

describe('getPracticeChallenge', () => {
  const challenges = [
    createMockChallenge('1', 'uptrend', true),
    createMockChallenge('2', 'downtrend', true),
    createMockChallenge('3', 'range', true),
    createMockChallenge('4', 'breakout', false),
    createMockChallenge('5', 'uptrend', true),
  ];

  beforeEach(() => {
    // Reset Math.random mock before each test
    vi.spyOn(Math, 'random').mockRestore();
  });

  it('returns a random challenge from all challenges when no filter', () => {
    const practice = getPracticeChallenge(challenges);
    expect(practice).not.toBeNull();
    expect(challenges.some((c) => c.id === practice?.id)).toBe(true);
  });

  it('returns a random challenge of specified setup type', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const practice = getPracticeChallenge(challenges, 'uptrend');
    expect(practice).not.toBeNull();
    expect(practice?.setupType).toBe('uptrend');
  });

  it('returns null when no challenges match the filter', () => {
    const practice = getPracticeChallenge(challenges, 'failed_breakout');
    expect(practice).toBeNull();
  });

  it('returns null for empty input array', () => {
    const practice = getPracticeChallenge([]);
    expect(practice).toBeNull();
  });

  it('includes both curated and non-curated challenges', () => {
    // With controlled randomness, verify selection from full set
    vi.spyOn(Math, 'random').mockReturnValue(0.75);
    const practice = getPracticeChallenge(challenges);
    expect(practice).not.toBeNull();
    // The 4th challenge (index 3, 0.75 * 5 = 3.75 -> floor = 3) is breakout, not curated
    expect(practice?.id).toBe('4');
    expect(practice?.curated).toBe(false);
  });

  it('uses Math.random for selection (not deterministic like daily)', () => {
    // Test that different random values produce different selections
    vi.spyOn(Math, 'random').mockReturnValueOnce(0);
    const first = getPracticeChallenge(challenges);

    vi.spyOn(Math, 'random').mockReturnValueOnce(0.9);
    const second = getPracticeChallenge(challenges);

    expect(first?.id).not.toBe(second?.id);
  });

  it('filters correctly with optional setupType parameter', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const practice = getPracticeChallenge(challenges, 'downtrend');
    expect(practice).not.toBeNull();
    expect(practice?.setupType).toBe('downtrend');
    expect(practice?.id).toBe('2');
  });
});

describe('integration: combining filters', () => {
  const challenges = [
    createMockChallenge('1', 'uptrend', true),
    createMockChallenge('2', 'uptrend', false),
    createMockChallenge('3', 'downtrend', true),
    createMockChallenge('4', 'range', true),
    createMockChallenge('5', 'uptrend', true),
    createMockChallenge('6', 'breakout', false),
    createMockChallenge('7', 'uptrend', false),
  ];

  it('can chain filters for curated challenges of specific type', () => {
    const curatedUptrends = filterByCurated(
      filterBySetupType(challenges, 'uptrend'),
      true
    );
    expect(curatedUptrends).toHaveLength(2);
    expect(curatedUptrends.every((c) => c.setupType === 'uptrend')).toBe(true);
    expect(curatedUptrends.every((c) => c.curated === true)).toBe(true);
  });

  it('drill mode respects setup type but not curation status', () => {
    const drillUptrends = getDrillChallenges(challenges, 'uptrend', 10);
    expect(drillUptrends).toHaveLength(4); // 2 curated + 2 not curated
    expect(drillUptrends.every((c) => c.setupType === 'uptrend')).toBe(true);
  });

  it('daily mode only uses curated challenges', () => {
    const dates = Array.from({ length: 30 }, (_, i) => `2026-06-${String(i + 1).padStart(2, '0')}`);
    const dailies = dates.map((d) => getDailyChallenge(challenges, d));
    const curatedIds = challenges.filter((c) => c.curated).map((c) => c.id);

    dailies.forEach((daily) => {
      if (daily) {
        expect(curatedIds).toContain(daily.id);
      }
    });
  });
});
