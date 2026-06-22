// lib/leaderboard.ts
// Anonymous daily leaderboard storage (spec §4–§7). Two interchangeable
// backends sit behind ONE interface so the route never branches on storage:
//   - LocalStore  — the DEFAULT this sprint. Supabase is NOT connected, so a
//     real board would be empty and untestable. LocalStore therefore generates a
//     DETERMINISTIC synthetic field of demo players seeded per UTC date (reusing
//     hashString — NO Math.random, so it is stable all day and reproducible in
//     tests) and merges the requester's own real result in for true ranking.
//   - SupabaseStore — dormant this sprint. When isSupabaseConfigured() becomes
//     true (accounts sprint), the factory swaps it in with ZERO caller changes:
//     it reads/writes the `daily_results` table and the synthetic field is gone.
//
// The board NEVER carries answer-revealing fields (guess/outcome/future/bucket).
// Only { rank, displayLabel, score } leaves this module — the no-leak invariant
// (rule #1) extended to the leaderboard payload.

import { hashString } from '@/lib/challenge';
import {
  SCORE_EXACT_VERY,
  SCORE_EXACT_INNER,
  SCORE_ADJACENT,
  SCORE_OPPOSITE_EXTREME,
} from '@/lib/scoring';
import { isSupabaseConfigured, type CookieStore } from '@/lib/supabaseClient';
import { createServerClient } from '@/lib/supabaseClient';

// One anonymous daily result. `createdAt` is an epoch-ms timestamp used ONLY for
// tie-breaking (earliest wins on equal score) — never surfaced to the client.
export interface DailyResult {
  dateKey: string;
  challengeId: string;
  score: number;
  displayLabel: string;
  createdAt: number;
}

// A single, spoiler-free board row. This is the ONLY shape that reaches the
// client — it deliberately omits guess/outcome/future/bucket/challengeId.
export interface BoardEntry {
  rank: number;
  displayLabel: string;
  score: number;
}

// The aggregated board for a date, plus the requester's own placement if known.
export interface Board {
  board: BoardEntry[];
  totalPlayers: number;
  you?: { rank: number; score: number };
}

/**
 * Storage abstraction for the anonymous daily board. Both backends implement it;
 * the route only ever sees this interface.
 */
export interface LeaderboardStore {
  /**
   * Record one anonymous daily result (on submit). Best-effort: must never throw
   * into the request path. For LocalStore this also makes the result part of the
   * board for `you` ranking within the same process.
   */
  recordResult(result: DailyResult): Promise<void>;
  /**
   * Build the board for a UTC date key. `self` (the requester's own result,
   * resolved client-side and echoed to the server) is merged into the field so
   * the returned `you` reflects true ranking against everyone else.
   */
  getBoard(dateKey: string, self?: DailyResult): Promise<Board>;
}

// ---------------------------------------------------------------------------
// Synthetic field (LocalStore only)
// ---------------------------------------------------------------------------

// The valid score values a guess can produce (lib/scoring.ts). The synthetic
// field is sampled from these so a demo board matches real ranking semantics.
const SCORE_VALUES = [
  SCORE_OPPOSITE_EXTREME, // -2
  SCORE_ADJACENT, //  0
  SCORE_EXACT_INNER, // +2
  SCORE_EXACT_VERY, // +3
] as const;

// Cumulative weights for a realistic-ish distribution: most players land mid,
// fewer ace it, a tail get the opposite extreme. Sums to 100.
//   -2: 12%   0: 33%   +2: 35%   +3: 20%
const SCORE_CUMULATIVE: Array<{ ceil: number; score: number }> = [
  { ceil: 12, score: SCORE_OPPOSITE_EXTREME },
  { ceil: 45, score: SCORE_ADJACENT },
  { ceil: 80, score: SCORE_EXACT_INNER },
  { ceil: 100, score: SCORE_EXACT_VERY },
];

// Field size bounds (spec: ~hundreds to ~1200 entries).
const FIELD_MIN = 400;
const FIELD_MAX = 1200;

/**
 * A small, deterministic PRNG (mulberry32) seeded from an integer. Pure and
 * stable across machines/restarts — the whole point is that "today's board" is
 * identical for everyone and reproducible in tests without Math.random.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Map a uniform [0,1) draw to a score using the weighted distribution. */
function pickScore(u: number): number {
  const r = u * 100;
  for (const { ceil, score } of SCORE_CUMULATIVE) {
    if (r < ceil) return score;
  }
  return SCORE_EXACT_VERY;
}

/**
 * Generate the deterministic synthetic field of demo results for a UTC date.
 * Seeded purely from `hashString(dateKey)` so it is stable all day and identical
 * in every process/test run. Display labels are generic demo handles (never a
 * real user, never answer-revealing).
 *
 * Exported so tests can assert determinism directly.
 */
export function syntheticField(dateKey: string): DailyResult[] {
  const seed = hashString(dateKey);
  const rand = mulberry32(seed);
  const span = FIELD_MAX - FIELD_MIN;
  const size = FIELD_MIN + Math.floor(rand() * (span + 1));

  const field: DailyResult[] = [];
  for (let i = 0; i < size; i++) {
    const score = pickScore(rand());
    field.push({
      dateKey,
      challengeId: 'synthetic',
      score,
      displayLabel: `Player ${i + 1}`,
      // Spread synthetic createdAt across the day so ties break deterministically
      // and a real (later) submission never accidentally out-ranks an equal
      // synthetic score on tie-break.
      createdAt: i,
    });
  }
  return field;
}

// ---------------------------------------------------------------------------
// Ranking
// ---------------------------------------------------------------------------

/**
 * Rank a field of results by score DESC, tie-broken by earliest createdAt
 * (spec §7). Returns the spoiler-free board rows plus the requester's placement
 * when `selfRef` (object identity) is present in the field.
 *
 * Pure and exported so ranking + tie-break can be unit-tested in isolation.
 */
export function rankField(field: DailyResult[], selfRef?: DailyResult): Board {
  const sorted = [...field].sort(
    (a, b) => b.score - a.score || a.createdAt - b.createdAt,
  );

  const board: BoardEntry[] = sorted.map((r, i) => ({
    rank: i + 1,
    displayLabel: r.displayLabel,
    score: r.score,
  }));

  let you: Board['you'];
  if (selfRef) {
    const idx = sorted.indexOf(selfRef);
    if (idx >= 0) you = { rank: idx + 1, score: selfRef.score };
  }

  return { board, totalPlayers: sorted.length, you };
}

// ---------------------------------------------------------------------------
// LocalStore — synthetic field + merged own result (DEFAULT this sprint)
// ---------------------------------------------------------------------------

export class LocalStore implements LeaderboardStore {
  // Results recorded in-process this run (e.g. via POST). Kept per date key.
  // Ephemeral by design (spec §6) — lost on restart, which is acceptable since
  // the synthetic field re-seeds identically and the requester's own result is
  // the client-side source of truth merged in at read time.
  private recorded = new Map<string, DailyResult[]>();

  async recordResult(result: DailyResult): Promise<void> {
    const list = this.recorded.get(result.dateKey) ?? [];
    list.push(result);
    this.recorded.set(result.dateKey, list);
  }

  async getBoard(dateKey: string, self?: DailyResult): Promise<Board> {
    const field = syntheticField(dateKey);
    // Fold in any in-process recorded results for this date (excluding `self`,
    // which we add explicitly below so we can hold its reference for `you`).
    for (const r of this.recorded.get(dateKey) ?? []) {
      if (r !== self) field.push(r);
    }
    if (self) field.push(self);
    return rankField(field, self);
  }
}

// ---------------------------------------------------------------------------
// SupabaseStore — dormant this sprint; activates when Supabase is configured
// ---------------------------------------------------------------------------

// Row shape of the `daily_results` table (see supabase/schema.sql). RLS exposes
// ONLY these columns on select — never guess/outcome/future/bucket.
interface DailyResultRow {
  date_key: string;
  challenge_id: string;
  score: number;
  display_label: string;
  created_at: string;
}

export class SupabaseStore implements LeaderboardStore {
  constructor(private cookieStore: CookieStore) {}

  async recordResult(result: DailyResult): Promise<void> {
    // Degrade-safe per the null-client pattern: a missing client or DB error
    // must never block the user (they already have their grade).
    try {
      const supabase = createServerClient(this.cookieStore);
      if (!supabase) return;
      await supabase.from('daily_results').insert({
        date_key: result.dateKey,
        challenge_id: result.challengeId,
        score: result.score,
        display_label: result.displayLabel,
      });
    } catch {
      // non-fatal
    }
  }

  async getBoard(dateKey: string, self?: DailyResult): Promise<Board> {
    try {
      const supabase = createServerClient(this.cookieStore);
      if (!supabase) return { board: [], totalPlayers: 0, you: undefined };
      const { data, error } = await supabase
        .from('daily_results')
        .select('date_key, challenge_id, score, display_label, created_at')
        .eq('date_key', dateKey);
      if (error || !data) return { board: [], totalPlayers: 0, you: undefined };

      const field: DailyResult[] = (data as DailyResultRow[]).map((r) => ({
        dateKey: r.date_key,
        challengeId: r.challenge_id,
        score: r.score,
        displayLabel: r.display_label,
        createdAt: Date.parse(r.created_at) || 0,
      }));
      // The requester's own result is resolved client-side and echoed in so the
      // `you` placement is correct even before the insert is visible on read.
      if (self) field.push(self);
      return rankField(field, self);
    } catch {
      return { board: [], totalPlayers: 0, you: undefined };
    }
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

// Single LocalStore instance so in-process recorded results persist across
// requests within a server run (the synthetic field is stateless anyway).
const localStoreSingleton = new LocalStore();

/**
 * Pick the active backend. SupabaseStore when Supabase is configured (accounts
 * sprint), otherwise the LocalStore synthetic field (default this sprint).
 *
 * TODO(decision): when accounts land, SupabaseStore replaces the synthetic field
 * entirely — no caller change. The synthetic field is demo-only scaffolding to
 * make the retention loop testable before any real submissions exist.
 */
export function getLeaderboardStore(cookieStore?: CookieStore): LeaderboardStore {
  if (isSupabaseConfigured() && cookieStore) {
    return new SupabaseStore(cookieStore);
  }
  return localStoreSingleton;
}
