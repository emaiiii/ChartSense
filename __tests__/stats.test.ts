// __tests__/stats.test.ts
// Phase 5 unit tests. Two concerns, no live DB:
//   1. lib/stats.ts maps DB-shaped rows -> Attempt[] (chronological) and, when
//      passed through computeStats (lib/scoring.ts), yields the right streak +
//      accuracy. We verify the transformation with a FAKE supabase object.
//   2. isSupabaseConfigured() is false when the env vars are unset.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { computeStats } from '@/lib/scoring';
import { rowsToAttempts, loadAttempts, recordAttempt, type AttemptRow } from '@/lib/stats';

// Out-of-order rows on purpose: rowsToAttempts/loadAttempts must sort by created_at.
const ROWS: AttemptRow[] = [
  { challenge_id: 'c2', guess: 'very_under', correct: false, created_at: '2026-06-02T00:00:00Z' },
  { challenge_id: 'c1', guess: 'very_over', correct: true, created_at: '2026-06-01T00:00:00Z' },
  { challenge_id: 'c4', guess: 'over', correct: true, created_at: '2026-06-04T00:00:00Z' },
  { challenge_id: 'c3', guess: 'under', correct: true, created_at: '2026-06-03T00:00:00Z' },
];
// Chronological order is c1(✓) c2(✗) c3(✓) c4(✓):
//   total=4, correct=3, accuracy=75, current streak (from end) = 2 (c4, c3).

describe('rowsToAttempts', () => {
  it('orders oldest -> newest and preserves guess/correct', () => {
    const attempts = rowsToAttempts(ROWS);
    expect(attempts).toEqual([
      { guess: 'very_over', correct: true },
      { guess: 'very_under', correct: false },
      { guess: 'under', correct: true },
      { guess: 'over', correct: true },
    ]);
  });

  it('produces correct streak/accuracy via computeStats', () => {
    const stats = computeStats(rowsToAttempts(ROWS));
    expect(stats).toEqual({ total: 4, correct: 3, streak: 2, accuracy: 75 });
  });

  it('defends against an invalid guess value', () => {
    const bad: AttemptRow[] = [
      { challenge_id: 'x', guess: 'banana', correct: true, created_at: '2026-06-01T00:00:00Z' },
    ];
    expect(rowsToAttempts(bad)).toEqual([{ guess: 'under', correct: true }]);
  });
});

describe('loadAttempts (fake supabase)', () => {
  // Minimal fake mimicking the chained query builder we call.
  function fakeClient(rows: AttemptRow[], error: unknown = null) {
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      order: vi.fn(() => Promise.resolve({ data: rows, error })),
    };
    return {
      from: vi.fn(() => builder),
      _builder: builder,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any;
  }

  it('reads the user rows and folds them into correct stats', async () => {
    const client = fakeClient(ROWS);
    const attempts = await loadAttempts(client, 'user-123');
    expect(client.from).toHaveBeenCalledWith('attempts');
    expect(client._builder.eq).toHaveBeenCalledWith('user_id', 'user-123');
    expect(computeStats(attempts)).toEqual({ total: 4, correct: 3, streak: 2, accuracy: 75 });
  });

  it('returns [] for a null client (anonymous / unconfigured)', async () => {
    expect(await loadAttempts(null, 'u')).toEqual([]);
  });

  it('returns [] when the query errors', async () => {
    const client = fakeClient([], { message: 'boom' });
    expect(await loadAttempts(client, 'u')).toEqual([]);
  });
});

describe('recordAttempt (fake supabase)', () => {
  it('inserts the expected row shape and reports success', async () => {
    const insert = vi.fn(() => Promise.resolve({ error: null }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const client = { from: vi.fn(() => ({ insert })) } as any;
    const ok = await recordAttempt(client, {
      userId: 'u1',
      challengeId: 'c1',
      guess: 'very_over',
      correct: true,
    });
    expect(ok).toBe(true);
    expect(insert).toHaveBeenCalledWith({
      user_id: 'u1',
      challenge_id: 'c1',
      guess: 'very_over',
      correct: true,
    });
  });

  it('returns false for a null client', async () => {
    expect(
      await recordAttempt(null, { userId: 'u', challengeId: 'c', guess: 'very_over', correct: true }),
    ).toBe(false);
  });

  it('returns false when insert errors (never throws)', async () => {
    const insert = vi.fn(() => Promise.resolve({ error: { message: 'rls' } }));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const client = { from: vi.fn(() => ({ insert })) } as any;
    expect(
      await recordAttempt(client, { userId: 'u', challengeId: 'c', guess: 'very_under', correct: false }),
    ).toBe(false);
  });
});

describe('isSupabaseConfigured', () => {
  const PREV_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const PREV_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.resetModules();
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  });
  afterEach(() => {
    if (PREV_URL === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = PREV_URL;
    if (PREV_KEY === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = PREV_KEY;
  });

  it('is false when env vars are unset', async () => {
    // Re-import after clearing env so the module reads the empty values.
    const mod = await import('@/lib/supabaseClient');
    expect(mod.isSupabaseConfigured()).toBe(false);
  });

  it('is true when both env vars are present', async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://x.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
    const mod = await import('@/lib/supabaseClient');
    expect(mod.isSupabaseConfigured()).toBe(true);
  });
});
