// __tests__/curation.test.ts
// Tests for curation merge utility and API endpoints

import { describe, it, expect, beforeEach, afterEach, afterAll } from 'vitest';
import { promises as fs } from 'fs';
import path from 'path';
import { mergeCuration, mergeCurations } from '@/lib/curation';
import { GET as getCurations } from '@/app/api/curations/route';
import { POST as postCurate } from '@/app/api/curate/route';
import { GET as getChallenges } from '@/app/api/challenges/route';
import seedCurations from '@/public/data/curations.json';
import type { Challenge } from '@/lib/challenge';
import type { Curation } from '@/lib/curation';

const TEST_CURATIONS_PATH = path.join(process.cwd(), 'public', 'data', 'curations.json');

// These suites write/delete the shared curations.json as a fixture. Restore the
// committed curated seed afterwards so the working tree (and the daily pool that
// depends on it) is left intact for build and the front-end.
afterAll(async () => {
  await fs.mkdir(path.dirname(TEST_CURATIONS_PATH), { recursive: true });
  await fs.writeFile(TEST_CURATIONS_PATH, JSON.stringify(seedCurations, null, 2), 'utf-8');
});

// Sample challenge for testing
const SAMPLE_CHALLENGE: Challenge = {
  id: 'test123',
  baseTimeframe: '1h',
  timeframes: {
    '1h': {
      setup: [{ t: 0, o: 100, h: 101, l: 99, c: 100 }],
      future: [{ t: 1, o: 100, h: 102, l: 98, c: 101 }],
    },
  },
  outcome: 'over',
  setupType: 'uptrend',
  why: 'Test challenge',
  curated: false,
  rawMove: 1.5,
  anchor: 2.2,
};

describe('mergeCuration utility', () => {
  it('returns the original challenge when no curation is provided', () => {
    const result = mergeCuration(SAMPLE_CHALLENGE);
    expect(result).toEqual(SAMPLE_CHALLENGE);
  });

  it('overrides setupType and curated when curation is provided', () => {
    const curation: Curation = {
      setupType: 'breakout',
      curated: true,
      timestamp: Date.now(),
    };

    const result = mergeCuration(SAMPLE_CHALLENGE, curation);

    expect(result.setupType).toBe('breakout');
    expect(result.curated).toBe(true);
    expect(result.id).toBe(SAMPLE_CHALLENGE.id);
    expect(result.outcome).toBe(SAMPLE_CHALLENGE.outcome);
  });

  it('does not mutate the original challenge', () => {
    const curation: Curation = {
      setupType: 'reversal',
      curated: true,
      timestamp: Date.now(),
    };

    const original = { ...SAMPLE_CHALLENGE };
    mergeCuration(SAMPLE_CHALLENGE, curation);

    expect(SAMPLE_CHALLENGE).toEqual(original);
  });
});

describe('mergeCurations utility', () => {
  it('merges curations for multiple challenges', () => {
    const challenges: Challenge[] = [
      { ...SAMPLE_CHALLENGE, id: 'ch1' },
      { ...SAMPLE_CHALLENGE, id: 'ch2' },
      { ...SAMPLE_CHALLENGE, id: 'ch3' },
    ];

    const curations = {
      ch1: { setupType: 'breakout' as const, curated: true, timestamp: Date.now() },
      ch3: { setupType: 'reversal' as const, curated: true, timestamp: Date.now() },
    };

    const result = mergeCurations(challenges, curations);

    expect(result[0].setupType).toBe('breakout');
    expect(result[0].curated).toBe(true);
    expect(result[1].setupType).toBe('uptrend'); // No curation for ch2
    expect(result[1].curated).toBe(false);
    expect(result[2].setupType).toBe('reversal');
    expect(result[2].curated).toBe(true);
  });

  it('returns unchanged challenges when curations object is empty', () => {
    const challenges: Challenge[] = [{ ...SAMPLE_CHALLENGE }];
    const result = mergeCurations(challenges, {});
    expect(result).toEqual(challenges);
  });
});

describe('GET /api/curations', () => {
  beforeEach(async () => {
    // Create a test curations file
    const testCurations = {
      test1: { setupType: 'breakout', curated: true, timestamp: 123456 },
      test2: { setupType: 'reversal', curated: false, timestamp: 789012 },
    };
    await fs.writeFile(TEST_CURATIONS_PATH, JSON.stringify(testCurations, null, 2), 'utf-8');
  });

  afterEach(async () => {
    // Clean up test file
    try {
      await fs.unlink(TEST_CURATIONS_PATH);
    } catch {
      // Ignore if file doesn't exist
    }
  });

  it('returns curations from the file', async () => {
    const res = await getCurations();
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toHaveProperty('test1');
    expect(body.test1.setupType).toBe('breakout');
    expect(body.test1.curated).toBe(true);
    expect(body).toHaveProperty('test2');
  });

  it('returns empty object when file does not exist', async () => {
    // Remove the file first
    await fs.unlink(TEST_CURATIONS_PATH);

    const res = await getCurations();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({});
  });
});

describe('POST /api/curate', () => {
  beforeEach(async () => {
    // Start with empty curations
    await fs.writeFile(TEST_CURATIONS_PATH, '{}', 'utf-8');
  });

  afterEach(async () => {
    // Clean up test file
    try {
      await fs.unlink(TEST_CURATIONS_PATH);
    } catch {
      // Ignore if file doesn't exist
    }
  });

  function post(body: unknown) {
    return postCurate(
      new Request('http://localhost/api/curate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    );
  }

  it('creates a new curation', async () => {
    const res = await post({
      challengeId: 'test-challenge-1',
      setupType: 'breakout',
      curated: true,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.curation.setupType).toBe('breakout');
    expect(body.curation.curated).toBe(true);
    expect(body.curation.timestamp).toBeGreaterThan(0);

    // Verify it was written to file
    const fileContent = await fs.readFile(TEST_CURATIONS_PATH, 'utf-8');
    const curations = JSON.parse(fileContent);
    expect(curations['test-challenge-1']).toBeDefined();
    expect(curations['test-challenge-1'].setupType).toBe('breakout');
  });

  it('updates an existing curation', async () => {
    // Create initial curation
    await post({
      challengeId: 'test-challenge-2',
      setupType: 'uptrend',
      curated: false,
    });

    // Update it
    const res = await post({
      challengeId: 'test-challenge-2',
      setupType: 'downtrend',
      curated: true,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.curation.setupType).toBe('downtrend');
    expect(body.curation.curated).toBe(true);
  });

  it('rejects invalid setupType', async () => {
    const res = await post({
      challengeId: 'test-challenge-3',
      setupType: 'invalid-type',
      curated: true,
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('setupType');
  });

  it('rejects missing challengeId', async () => {
    const res = await post({
      setupType: 'breakout',
      curated: true,
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('challengeId');
  });

  it('rejects invalid curated value', async () => {
    const res = await post({
      challengeId: 'test-challenge-4',
      setupType: 'breakout',
      curated: 'yes',
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('curated');
  });
});

describe('GET /api/challenges', () => {
  beforeEach(async () => {
    // Create a test curations file
    const testCurations = {
      // Assuming these IDs exist in the real challenges.json
      sx2oib: { setupType: 'breakout', curated: true, timestamp: 123456 },
    };
    await fs.writeFile(TEST_CURATIONS_PATH, JSON.stringify(testCurations, null, 2), 'utf-8');
  });

  afterEach(async () => {
    // Clean up test file
    try {
      await fs.unlink(TEST_CURATIONS_PATH);
    } catch {
      // Ignore if file doesn't exist
    }
  });

  it('returns all challenges with curations merged', async () => {
    const res = await getChallenges(
      new Request('http://localhost/api/challenges')
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);

    // Find the curated challenge
    const curated = body.find((c: Challenge) => c.id === 'sx2oib');
    if (curated) {
      expect(curated.setupType).toBe('breakout');
      expect(curated.curated).toBe(true);
    }
  });

  it('filters by setupType', async () => {
    const res = await getChallenges(
      new Request('http://localhost/api/challenges?setupType=uptrend')
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);

    // All challenges should have setupType 'uptrend' (or be curated to it)
    body.forEach((c: Challenge) => {
      expect(c.setupType).toBe('uptrend');
    });
  });

  it('filters by curated status', async () => {
    const res = await getChallenges(
      new Request('http://localhost/api/challenges?curated=true')
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);

    // All challenges should be curated
    body.forEach((c: Challenge) => {
      expect(c.curated).toBe(true);
    });
  });

  it('combines setupType and curated filters', async () => {
    const res = await getChallenges(
      new Request('http://localhost/api/challenges?setupType=breakout&curated=true')
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);

    body.forEach((c: Challenge) => {
      expect(c.setupType).toBe('breakout');
      expect(c.curated).toBe(true);
    });
  });

  it('rejects invalid setupType', async () => {
    const res = await getChallenges(
      new Request('http://localhost/api/challenges?setupType=invalid')
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('setupType');
  });

  it('rejects invalid curated value', async () => {
    const res = await getChallenges(
      new Request('http://localhost/api/challenges?curated=maybe')
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('curated');
  });
});
