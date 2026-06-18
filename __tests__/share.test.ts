// __tests__/share.test.ts
// Spoiler-safety + round-trip tests for the share-card param helpers (spec §4,
// §8). The headline test is the spoiler guard: the share URL must carry ONLY
// result/streak/accuracy and NEVER the chart's answer.

import { describe, it, expect } from 'vitest';
import {
  buildShareParams,
  parseShareParams,
  shareImageUrl,
  SHARE_PARAM_KEYS,
  type ShareStats,
} from '@/lib/share';

const SPOILER_KEYS = [
  'outcome',
  'future',
  'id',
  'challengeId',
  'guess',
  'answer',
  'setupType',
  'why',
];

describe('buildShareParams — spoiler safety', () => {
  it('emits ONLY result/streak/accuracy keys', () => {
    const params = buildShareParams({ correct: true, streak: 5, accuracy: 72 });
    const keys = [...params.keys()].sort();
    expect(keys).toEqual([...SHARE_PARAM_KEYS].sort());
  });

  it('contains NONE of the spoiler keys', () => {
    const params = buildShareParams({ correct: true, streak: 9, accuracy: 80 });
    const serialized = params.toString();
    for (const key of SPOILER_KEYS) {
      expect(params.has(key)).toBe(false);
      // Also guard against the key sneaking in as a substring of the query.
      expect(serialized).not.toContain(key);
    }
  });

  it('ignores extra fields on the input object (only safe fields are read)', () => {
    // Even if a caller hands us a wider object, nothing extra can leak.
    const dirty = {
      correct: false,
      streak: 3,
      accuracy: 50,
      outcome: 'up',
      future: [1, 2, 3],
      id: 'abc123',
      guess: 'down',
    } as unknown as ShareStats;
    const params = buildShareParams(dirty);
    expect([...params.keys()].sort()).toEqual([...SHARE_PARAM_KEYS].sort());
    expect(params.toString()).not.toContain('up');
    expect(params.toString()).not.toContain('abc123');
  });
});

describe('round-trip parse(build(x)) with clamping', () => {
  it('round-trips clean values exactly', () => {
    const x: ShareStats = { correct: true, streak: 7, accuracy: 64 };
    expect(parseShareParams(buildShareParams(x))).toEqual(x);
  });

  it('round-trips the incorrect/zero case', () => {
    const x: ShareStats = { correct: false, streak: 0, accuracy: 0 };
    expect(parseShareParams(buildShareParams(x))).toEqual(x);
  });

  it('clamps accuracy above 100 down to 100', () => {
    const out = parseShareParams(
      buildShareParams({ correct: true, streak: 1, accuracy: 150 }),
    );
    expect(out.accuracy).toBe(100);
  });

  it('clamps negative streak up to 0', () => {
    const out = parseShareParams(
      buildShareParams({ correct: true, streak: -5, accuracy: 30 }),
    );
    expect(out.streak).toBe(0);
  });

  it('clamps negative accuracy up to 0', () => {
    const out = parseShareParams(
      buildShareParams({ correct: false, streak: 2, accuracy: -20 }),
    );
    expect(out.accuracy).toBe(0);
  });

  it('floors fractional streak and rounds accuracy', () => {
    const params = buildShareParams({
      correct: true,
      streak: 4.9,
      accuracy: 72.6,
    });
    expect(params.get('streak')).toBe('4');
    expect(params.get('accuracy')).toBe('73');
  });
});

describe('parseShareParams — garbage tolerance', () => {
  it('falls back to safe defaults for empty params', () => {
    expect(parseShareParams(new URLSearchParams())).toEqual({
      correct: false,
      streak: 0,
      accuracy: 0,
    });
  });

  it('handles garbage values without throwing', () => {
    const params = new URLSearchParams({
      correct: 'banana',
      streak: 'NaN',
      accuracy: 'xyz',
    });
    expect(parseShareParams(params)).toEqual({
      correct: false,
      streak: 0,
      accuracy: 0,
    });
  });

  it('accepts a plain record (Next searchParams shape)', () => {
    const out = parseShareParams({
      correct: '1',
      streak: '6',
      accuracy: '88',
    });
    expect(out).toEqual({ correct: true, streak: 6, accuracy: 88 });
  });

  it('reads the first value when a record key is an array', () => {
    const out = parseShareParams({
      correct: ['1'],
      streak: ['3'],
      accuracy: ['40'],
    });
    expect(out).toEqual({ correct: true, streak: 3, accuracy: 40 });
  });
});

describe('shareImageUrl', () => {
  it('points at /api/share and carries the params', () => {
    const url = shareImageUrl({ correct: true, streak: 5, accuracy: 72 });
    expect(url.startsWith('/api/share?')).toBe(true);
    const query = new URLSearchParams(url.split('?')[1]);
    expect(query.get('correct')).toBe('1');
    expect(query.get('streak')).toBe('5');
    expect(query.get('accuracy')).toBe('72');
  });

  it('carries no spoiler keys', () => {
    const url = shareImageUrl({ correct: false, streak: 2, accuracy: 33 });
    for (const key of SPOILER_KEYS) {
      expect(url).not.toContain(key);
    }
  });

  it('prefixes an absolute baseUrl without double slashes', () => {
    const url = shareImageUrl(
      { correct: true, streak: 1, accuracy: 10 },
      'https://chartsense.app/',
    );
    expect(url.startsWith('https://chartsense.app/api/share?')).toBe(true);
    expect(url).not.toContain('//api/share');
  });
});
