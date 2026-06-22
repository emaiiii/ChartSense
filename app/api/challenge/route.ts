// app/api/challenge/route.ts
// The server boundary that enforces non-negotiable rule #1 (spec §0): the
// pre-answer payload carries setup candles only. GET projects through toPublic
// (the single chokepoint that strips future/outcome); POST is the ONLY endpoint
// that ever returns future/outcome.

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { toPublic, utcDateKey } from '@/lib/challenge';
import { isCorrect, computeScore } from '@/lib/scoring';
import {
  getById,
  getBaseRate,
  getPracticeChallenge,
  getLibrary,
  getDailyChallenge,
} from '@/lib/library';
import type { Outcome, AnswerResult, SetupType } from '@/lib/challenge';
import { OUTCOMES, SETUP_TYPE_LABELS } from '@/lib/constants';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabaseClient';
import { recordAttempt } from '@/lib/stats';
import { getLeaderboardStore } from '@/lib/leaderboard';

function isOutcome(v: unknown): v is Outcome {
  return typeof v === 'string' && (OUTCOMES as readonly string[]).includes(v);
}

function isSetupType(v: string | null): v is SetupType {
  return v !== null && v in SETUP_TYPE_LABELS;
}

// GET /api/challenge?mode=daily            -> today's deterministic curated chart
// GET /api/challenge?mode=practice[&setupType=breakout] -> a practice chart
// Both return ChallengePublic (setup only). The daily is drawn from the curated
// pool and is identical for all users on a given UTC date; practice draws from
// the whole library (optionally filtered to one setup type).
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const mode = params.get('mode');

  if (mode === 'daily') {
    let challenge;
    try {
      challenge = getDailyChallenge(utcDateKey(new Date()));
    } catch {
      // Empty curated pool (misconfigured seed) — surface as unavailable rather
      // than leaking a non-curated chart.
      return NextResponse.json({ error: 'no daily challenge available' }, { status: 404 });
    }
    // toPublic is the projection that guarantees no future/outcome/setupType leak.
    return NextResponse.json(toPublic(challenge));
  }

  const setupTypeParam = params.get('setupType');
  const setupType = isSetupType(setupTypeParam) ? setupTypeParam : undefined;

  const challenge = getPracticeChallenge(getLibrary(), setupType);
  if (!challenge) {
    return NextResponse.json({ error: 'no challenge available' }, { status: 404 });
  }

  // toPublic is the projection that guarantees no future/outcome/setupType leak.
  return NextResponse.json(toPublic(challenge));
}

// POST /api/challenge { id, guess, mode?, displayLabel? } -> AnswerResult
// (the only future/outcome path). When mode === 'daily', the result is also
// recorded to the anonymous leaderboard store (no user_id this sprint).
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { id?: unknown; guess?: unknown; mode?: unknown; displayLabel?: unknown }
    | null;

  const id = typeof body?.id === 'string' ? body.id : undefined;
  const guess = body?.guess;
  const isDaily = body?.mode === 'daily';
  const displayLabel =
    typeof body?.displayLabel === 'string' && body.displayLabel.trim()
      ? body.displayLabel.trim().slice(0, 24)
      : 'Anonymous';

  if (!isOutcome(guess)) {
    // The model is the 4-bucket over/under system, not the legacy up|sideways|down.
    return NextResponse.json(
      { error: 'guess must be one of very_under | under | over | very_over' },
      { status: 400 },
    );
  }
  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  const challenge = getById(id);
  if (!challenge) {
    return NextResponse.json({ error: 'challenge not found' }, { status: 404 });
  }

  const result: AnswerResult = {
    correct: isCorrect(guess, challenge.outcome),
    outcome: challenge.outcome,
    future: challenge.timeframes[challenge.baseTimeframe].future,
    baseRate: getBaseRate(challenge.setupType),
    why: challenge.why,
    anchor: challenge.anchor,
    rawMove: challenge.rawMove,
    score: computeScore(guess, challenge.outcome),
  };

  // Best-effort persistence (spec §8): if Supabase is configured AND a user is
  // signed in, record this attempt. This is wrapped so that a DB failure, an
  // anonymous visitor, or missing config NEVER blocks returning the result and
  // never changes the response shape.
  await recordAttemptBestEffort(id, guess, result.correct);

  // Anonymous daily leaderboard write (spec §4): record { date_key, challenge_id,
  // score, display_label } to the store on a daily submit. Independent of the
  // `attempts` table (no user_id this sprint). Best-effort — never blocks.
  if (isDaily) {
    await recordDailyResultBestEffort(id, result.score, displayLabel);
  }

  return NextResponse.json(result);
}

/**
 * Record the attempt for a signed-in user without ever throwing into the
 * request path. No-ops silently when Supabase is unconfigured or anonymous.
 */
async function recordAttemptBestEffort(
  challengeId: string,
  guess: Outcome,
  correct: boolean,
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const cookieStore = await cookies();
    const supabase = createServerClient(cookieStore);
    if (!supabase) return;
    const { data } = await supabase.auth.getUser();
    const userId = data.user?.id;
    if (!userId) return; // anonymous — nothing to persist.
    await recordAttempt(supabase, { userId, challengeId, guess, correct });
  } catch {
    // Any failure here is non-fatal: the user already has their grade.
  }
}

/**
 * Record an anonymous daily result to the active leaderboard store. Best-effort:
 * a store/DB failure must never block returning the grade.
 */
async function recordDailyResultBestEffort(
  challengeId: string,
  score: number,
  displayLabel: string,
): Promise<void> {
  try {
    const cookieStore = isSupabaseConfigured() ? await cookies() : undefined;
    const store = getLeaderboardStore(cookieStore);
    await store.recordResult({
      dateKey: utcDateKey(new Date()),
      challengeId,
      score,
      displayLabel,
      createdAt: Date.now(),
    });
  } catch {
    // non-fatal
  }
}
