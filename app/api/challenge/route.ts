// app/api/challenge/route.ts
// The server boundary that enforces non-negotiable rule #1 (spec §0): the
// pre-answer payload carries setup candles only. GET projects through toPublic
// (the single chokepoint that strips future/outcome); POST is the ONLY endpoint
// that ever returns future/outcome.

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { toPublic, buildBenchmark } from '@/lib/challenge';
import { isCorrect } from '@/lib/scoring';
import { getById, getBaseRate, getPracticeChallenge, getLibrary } from '@/lib/library';
import type { Outcome, AnswerResult, SetupType } from '@/lib/challenge';
import { OUTCOMES, SETUP_TYPE_LABELS, FUTURE_WINDOW } from '@/lib/constants';
import { createServerClient, isSupabaseConfigured } from '@/lib/supabaseClient';
import { recordAttempt } from '@/lib/stats';

function isOutcome(v: unknown): v is Outcome {
  return typeof v === 'string' && (OUTCOMES as readonly string[]).includes(v);
}

function isSetupType(v: string | null): v is SetupType {
  return v !== null && v in SETUP_TYPE_LABELS;
}

// GET /api/challenge?mode=practice[&setupType=breakout] -> ChallengePublic
// (setup only). An optional setupType drills a single category; omitted (or
// unknown) draws randomly from the whole library.
export async function GET(req: Request) {
  const setupTypeParam = new URL(req.url).searchParams.get('setupType');
  const setupType = isSetupType(setupTypeParam) ? setupTypeParam : undefined;

  const challenge = getPracticeChallenge(getLibrary(), setupType);
  if (!challenge) {
    return NextResponse.json({ error: 'no challenge available' }, { status: 404 });
  }

  // The pre-answer benchmark is built from the setup type's AGGREGATE base rate
  // (median + quartile thresholds), not from this challenge's future. It lets
  // the UI show "typical move" before betting WITHOUT revealing the setupType
  // label, the future, or this challenge's outcome.
  const benchmark = buildBenchmark(getBaseRate(challenge.setupType), FUTURE_WINDOW);

  // toPublic is the projection that guarantees no future/outcome/setupType leak.
  return NextResponse.json(toPublic(challenge, benchmark));
}

// POST /api/challenge { id, guess } -> AnswerResult (the only future/outcome path).
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { id?: unknown; guess?: unknown }
    | null;

  const id = typeof body?.id === 'string' ? body.id : undefined;
  const guess = body?.guess;

  if (!isOutcome(guess)) {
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
  };

  // Best-effort persistence (spec §8): if Supabase is configured AND a user is
  // signed in, record this attempt. This is wrapped so that a DB failure, an
  // anonymous visitor, or missing config NEVER blocks returning the result and
  // never changes the response shape.
  await recordAttemptBestEffort(id, guess, result.correct);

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
