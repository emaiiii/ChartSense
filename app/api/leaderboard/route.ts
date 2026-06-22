// app/api/leaderboard/route.ts
// Anonymous daily leaderboard endpoint (spec §5).
//
//   GET  /api/leaderboard?date=YYYY-MM-DD[&answered=1&score=<n>&label=<s>]
//        -> { board: [{rank, displayLabel, score}], totalPlayers, you? }
//   POST /api/leaderboard { date?, challengeId, score, displayLabel? }
//        -> { ok: true }  (records an anonymous daily result)
//
// SPOILER GATE (spec §5): scores reveal the answer, so the board is served ONLY
// after the requester has answered today. "Answered today" is tracked
// client-side (localStorage) and proven to the server by passing `answered=1`
// (plus the client's own score/label so `you` can be ranked). The server cannot
// strongly enforce this for an anonymous visitor — it does a best-effort soft
// check and withholds the board when no proof is present.
//
// NO-LEAK: the response carries ONLY rank/displayLabel/score (+ you.rank/score).
// It NEVER contains guess/outcome/future/bucket/challengeId — see lib/leaderboard.

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { utcDateKey } from '@/lib/challenge';
import { isSupabaseConfigured } from '@/lib/supabaseClient';
import { getLeaderboardStore, type DailyResult } from '@/lib/leaderboard';

// A valid score is one of the values computeScore can return.
const VALID_SCORES = new Set([-2, 0, 2, 3]);

function parseScore(v: string | null): number | undefined {
  if (v === null) return undefined;
  const n = Number(v);
  return Number.isFinite(n) && VALID_SCORES.has(n) ? n : undefined;
}

function sanitizeLabel(v: string | null | undefined): string {
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, 24) : 'Anonymous';
}

async function storeForRequest() {
  // Only build a cookie store when Supabase is configured (the SupabaseStore
  // needs it); otherwise the LocalStore is used and no cookies are read.
  const cookieStore = isSupabaseConfigured() ? await cookies() : undefined;
  return getLeaderboardStore(cookieStore);
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const dateKey = params.get('date') ?? utcDateKey(new Date());

  // ---- Spoiler gate (client-flow + server soft-check) ----------------------
  // The client signals it has answered today via `answered=1`. Without that
  // proof the board is withheld so a score (which reveals the answer) is never
  // served before the user has played.
  //
  // TODO(decision): this is a soft gate — an anonymous client can forge
  // `answered=1`. Hardening (a signed, server-issued answer token minted by the
  // POST /api/challenge daily submit and required here) is deferred to the
  // accounts sprint, where authenticated submissions make the board enforceable.
  const answered = params.get('answered') === '1';
  if (!answered) {
    return NextResponse.json(
      { error: 'answer today before viewing the board', gated: true },
      { status: 403 },
    );
  }

  // The requester's own result (resolved client-side) so `you` reflects true
  // ranking. Score is optional/validated; an absent or invalid score yields a
  // board with no `you`.
  const selfScore = parseScore(params.get('score'));
  const self: DailyResult | undefined =
    selfScore !== undefined
      ? {
          dateKey,
          challengeId: params.get('challengeId') ?? 'self',
          score: selfScore,
          displayLabel: sanitizeLabel(params.get('label')),
          // Real submissions sort AFTER same-score synthetic entries on tie-break.
          createdAt: Date.now(),
        }
      : undefined;

  const store = await storeForRequest();
  const board = await store.getBoard(dateKey, self);
  return NextResponse.json(board);
}

// POST /api/leaderboard — record an anonymous daily result. This mirrors the
// daily-submit write in POST /api/challenge and exists so the board can be fed
// independently. Best-effort; never reveals answer fields.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as
    | { date?: unknown; challengeId?: unknown; score?: unknown; displayLabel?: unknown }
    | null;

  const challengeId = typeof body?.challengeId === 'string' ? body.challengeId : undefined;
  const score = typeof body?.score === 'number' ? body.score : undefined;

  if (!challengeId || score === undefined || !VALID_SCORES.has(score)) {
    return NextResponse.json(
      { error: 'challengeId and a valid score are required' },
      { status: 400 },
    );
  }

  const dateKey =
    typeof body?.date === 'string' && body.date ? body.date : utcDateKey(new Date());
  const displayLabel = sanitizeLabel(
    typeof body?.displayLabel === 'string' ? body.displayLabel : undefined,
  );

  const store = await storeForRequest();
  await store.recordResult({
    dateKey,
    challengeId,
    score,
    displayLabel,
    createdAt: Date.now(),
  });

  return NextResponse.json({ ok: true });
}
