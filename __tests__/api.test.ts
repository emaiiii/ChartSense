// __tests__/api.test.ts
// Acceptance test for non-negotiable rule #1 (spec §0) and §8: the pre-answer
// GET payload must NOT leak future/outcome/setupType, and POST is the only path
// that returns them. We import the route handlers directly and invoke them with
// plain Request objects (Next 15 handlers are just async functions).

import { describe, it, expect } from 'vitest';
import { GET, POST } from '@/app/api/challenge/route';
import challenges from '@/pipeline/challenges.json';
import type { Challenge } from '@/lib/challenge';

const LIBRARY = challenges as unknown as Challenge[];
const SAMPLE = LIBRARY[0]; // a real challenge with a known id + outcome

// Recursively collect every object key anywhere in a JSON structure.
function allKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const v of value) allKeys(v, out);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      allKeys(v, out);
    }
  }
  return out;
}

describe('GET /api/challenge', () => {
  it('returns a setup-only payload with NO future/outcome/setupType anywhere', async () => {
    const res = await GET(
      new Request('http://localhost/api/challenge?mode=practice'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    // Shape: a setup array exists for the base timeframe.
    expect(body).toHaveProperty('id');
    const series = body.timeframes[body.baseTimeframe];
    expect(Array.isArray(series.setup)).toBe(true);
    expect(series.setup.length).toBeGreaterThan(0);

    // The leak guarantee: none of these keys appear anywhere in the structure,
    // including inside the per-timeframe series.
    const keys = allKeys(body);
    expect(keys.has('future')).toBe(false);
    expect(keys.has('outcome')).toBe(false);
    expect(keys.has('setupType')).toBe(false);

    // And explicitly: the series object has setup but not future.
    expect(series).toHaveProperty('setup');
    expect(series).not.toHaveProperty('future');
  });

  it('a setupType filter still returns a setup-only payload with no leak', async () => {
    const res = await GET(
      new Request('http://localhost/api/challenge?mode=practice&setupType=breakout'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const keys = allKeys(body);
    expect(keys.has('future')).toBe(false);
    expect(keys.has('outcome')).toBe(false);
    expect(keys.has('setupType')).toBe(false);
  });

  it('an unknown setupType falls back to the full library (still 200, no leak)', async () => {
    const res = await GET(
      new Request('http://localhost/api/challenge?mode=practice&setupType=banana'),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('id');
    expect(allKeys(body).has('outcome')).toBe(false);
  });
});

describe('POST /api/challenge', () => {
  function post(body: unknown) {
    return POST(
      new Request('http://localhost/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );
  }

  it('returns future, outcome, baseRate, correct, and why for a valid answer', async () => {
    const res = await post({ id: SAMPLE.id, guess: SAMPLE.outcome });
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body).toHaveProperty('future');
    expect(Array.isArray(body.future)).toBe(true);
    expect(body.future.length).toBeGreaterThan(0);
    expect(body).toHaveProperty('outcome', SAMPLE.outcome);
    expect(body).toHaveProperty('baseRate');
    expect(body).toHaveProperty('why');
    // v1.4: AnswerResult now carries the earned score (computeScore).
    expect(body).toHaveProperty('score');
    expect(typeof body.score).toBe('number');
    // Guessing the true outcome must grade correct.
    expect(body.correct).toBe(true);
  });

  it('accepts a daily submission (mode=daily) and returns a score', async () => {
    const res = await post({ id: SAMPLE.id, guess: SAMPLE.outcome, mode: 'daily', displayLabel: 'tester' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty('score');
    expect([-2, 0, 2, 3]).toContain(body.score);
  });

  it('grades an incorrect guess as correct: false', async () => {
    const wrong = SAMPLE.outcome === 'very_over' ? 'very_under' : 'very_over';
    const body = await (await post({ id: SAMPLE.id, guess: wrong })).json();
    expect(body.correct).toBe(false);
    expect(body.outcome).toBe(SAMPLE.outcome);
  });

  it('rejects an invalid guess with 400', async () => {
    const res = await post({ id: SAMPLE.id, guess: 'banana' });
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown id', async () => {
    const res = await post({ id: 'definitely-not-a-real-id', guess: 'very_over' });
    expect(res.status).toBe(404);
  });
});
