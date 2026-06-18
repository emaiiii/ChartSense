// __tests__/journal.test.ts
// Unit tests for the localStorage journal store (lib/journal.ts).
//   1. mergeEntry is PURE: insert (new id appends), update (same id replaces in
//      place, enriching guess/correct/outcome), and never mutates its input.
//   2. Round-trip via upsertEntry/readJournal/getEntry over jsdom localStorage.
//   3. Resilience: malformed JSON / non-array payloads yield [] (never throw),
//      mirroring the read-parse-guard pattern in app/daily/page.tsx.
// localStorage is provided by jsdom (vitest environment: 'jsdom').

import { describe, it, expect, beforeEach } from 'vitest';
import {
  mergeEntry,
  upsertEntry,
  readJournal,
  getEntry,
  type JournalEntry,
} from '@/lib/journal';

const STORE_KEY = 'chartsense:journal';

function entry(over: Partial<JournalEntry> = {}): JournalEntry {
  return {
    challengeId: 'c1',
    guess: null,
    correct: null,
    outcome: null,
    reasoning: 'looks like a breakout',
    ts: 1000,
    ...over,
  };
}

describe('mergeEntry (pure)', () => {
  it('appends a new entry when the challengeId is not present', () => {
    const a = entry({ challengeId: 'c1' });
    const b = entry({ challengeId: 'c2' });
    expect(mergeEntry([a], b)).toEqual([a, b]);
  });

  it('replaces (enriches) the existing entry for the same challengeId, in place', () => {
    const unanswered = entry({ challengeId: 'c1', guess: null, correct: null, outcome: null });
    const other = entry({ challengeId: 'c2' });
    const answered = entry({
      challengeId: 'c1',
      guess: 'very_over',
      correct: true,
      outcome: 'very_over',
      reasoning: 'still a breakout',
      ts: 2000,
    });
    const merged = mergeEntry([unanswered, other], answered);
    expect(merged).toEqual([answered, other]); // replaced at index 0, order preserved
    expect(merged.length).toBe(2);
  });

  it('does not mutate its input array or entries', () => {
    const a = entry({ challengeId: 'c1' });
    const input = [a];
    const frozen = JSON.parse(JSON.stringify(input));
    mergeEntry(input, entry({ challengeId: 'c1', reasoning: 'changed' }));
    expect(input).toEqual(frozen);
  });
});

describe('round-trip via localStorage (upsert / read / get)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('inserts a new entry and reads it back', () => {
    const e = entry({ challengeId: 'c1' });
    upsertEntry(e);
    expect(readJournal()).toEqual([e]);
    expect(getEntry('c1')).toEqual(e);
  });

  it('updates an existing entry rather than duplicating it', () => {
    upsertEntry(entry({ challengeId: 'c1', guess: null, correct: null }));
    upsertEntry(entry({ challengeId: 'c1', guess: 'very_under', correct: false, outcome: 'very_under', ts: 2000 }));
    const all = readJournal();
    expect(all.length).toBe(1);
    expect(getEntry('c1')).toMatchObject({ guess: 'very_under', correct: false, outcome: 'very_under' });
  });

  it('getEntry returns undefined for an unknown id', () => {
    upsertEntry(entry({ challengeId: 'c1' }));
    expect(getEntry('nope')).toBeUndefined();
  });
});

describe('readJournal — resilience', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('returns [] when nothing is stored', () => {
    expect(readJournal()).toEqual([]);
  });

  it('returns [] (does not throw) on malformed JSON', () => {
    window.localStorage.setItem(STORE_KEY, '{not valid json');
    expect(() => readJournal()).not.toThrow();
    expect(readJournal()).toEqual([]);
  });

  it('returns [] when the stored value is valid JSON but not an array', () => {
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ challengeId: 'c1' }));
    expect(readJournal()).toEqual([]);
  });
});
