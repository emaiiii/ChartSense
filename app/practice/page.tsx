'use client';

// Practice page — drives the full core loop through the API so future/outcome
// stay server-withheld (spec §8). On mount and on "Next" we GET a setup-only
// ChallengePublic; on predict we POST { id, guess } and use the returned
// AnswerResult to reveal the future, populate RevealPanel, and update stats.
// There is NO local grading or fixture here — the server is the source of truth.
//
// UI: a two-pane workbench (chart left, work area right). The right pane owns
// problem navigation (Prev/Next over a session history of seen challenges) and a
// reasoning box whose notes are saved client-side to localStorage (Option A) —
// captured BEFORE answering so saving never depends on the server result (rule #1).

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { SETUP_TYPE_LABELS } from '@/lib/constants';
import PredictControls from '@/components/PredictControls';
import RevealPanel from '@/components/RevealPanel';
import StatsBar from '@/components/StatsBar';
import ShareButton from '@/components/ShareButton';
import Workbench from '@/components/Workbench';
import ProblemNav from '@/components/ProblemNav';
import ReasoningBox from '@/components/ReasoningBox';
import OnboardingOverlay from '@/components/OnboardingOverlay';
import { EMPTY_STATS, applyAttempt, computeStats } from '@/lib/scoring';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { loadAttempts } from '@/lib/stats';
import { upsertEntry, getEntry, enrichEntryWithVerdict } from '@/lib/journal';
import { capture } from '@/lib/analytics';
import type { ChallengePublic, Outcome, AnswerResult } from '@/lib/challenge';

// ChartView touches the canvas/DOM and must be client-only; load it without SSR.
const ChartView = dynamic(() => import('@/components/ChartView'), { ssr: false });

// useSearchParams must sit under a Suspense boundary (Next.js App Router); the
// real workbench lives in PracticeWorkbench so the page can provide one.
export default function PracticePage() {
  return (
    <Suspense
      fallback={
        <div className="practice">
          <p className="loading" style={{ color: 'var(--text-dim)' }}>
            Loading challenge…
          </p>
        </div>
      }
    >
      <PracticeWorkbench />
    </Suspense>
  );
}

function PracticeWorkbench() {
  // ?category=<setupType> drills a single category; absent = mixed (all setups).
  const searchParams = useSearchParams();
  const category = searchParams.get('category');
  const categoryLabel = category ? SETUP_TYPE_LABELS[category] : undefined;

  const [challenge, setChallenge] = useState<ChallengePublic | null>(null);
  const [guess, setGuess] = useState<Outcome | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reasoning note for the current challenge (controlled), plus transient "saved"
  // feedback. Restored from the journal whenever the active challenge changes.
  const [reasoning, setReasoning] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  // Session history of seen challenges so Prev/Next can walk backwards without a
  // server round-trip. We keep the full ChallengePublic (setup only — no leak)
  // plus any captured guess/result so navigating back restores the prior state.
  interface Seen {
    challenge: ChallengePublic;
    guess: Outcome | null;
    result: AnswerResult | null;
  }
  const historyRef = useRef<Seen[]>([]);
  const [cursor, setCursor] = useState(-1); // index into historyRef.current

  // When the active challenge was first shown — used to derive time-to-answer
  // for the prediction_submitted event. Reset each time a NEW challenge loads.
  const shownAtRef = useRef<number | null>(null);

  // Signed-in user id, or null when anonymous / Supabase unconfigured. When set,
  // stats are derived from the `attempts` table (computeStats); when null we keep
  // the original in-memory behavior.
  // TODO(decision): anonymous progress is in-memory only and is NOT merged into
  // the account on sign-in (spec §4 permits this simplest path). Once signed in,
  // attempts persist server-side and stats load from there.
  const userIdRef = useRef<string | null>(null);

  // Pull the signed-in user's full history from Supabase and fold it into Stats.
  const refreshSignedInStats = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const userId = userIdRef.current;
    if (!supabase || !userId) return;
    const attempts = await loadAttempts(supabase, userId);
    setStats(computeStats(attempts));
  }, []);

  // On mount, detect a signed-in user and seed stats from their attempts.
  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return; // anonymous mode — keep EMPTY_STATS / in-memory.
    let active = true;
    supabase.auth.getUser().then(async ({ data }) => {
      if (!active) return;
      const userId = data.user?.id ?? null;
      userIdRef.current = userId;
      if (userId) await refreshSignedInStats();
    });
    return () => {
      active = false;
    };
  }, [refreshSignedInStats]);

  // Restore the saved note for a challenge when it becomes active (nav or load).
  const loadReasoningFor = useCallback((id: string) => {
    setReasoning(getEntry(id)?.reasoning ?? '');
    setSavedFlag(false);
  }, []);

  // Fetch a fresh practice challenge (setup only) and push it onto the session
  // history, advancing the cursor to the newest problem.
  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setError(null);
    setGuess(null);
    setResult(null);
    setChallenge(null);
    try {
      const url =
        '/api/challenge?mode=practice' +
        (category ? `&setupType=${encodeURIComponent(category)}` : '');
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as ChallengePublic;
      historyRef.current = [
        ...historyRef.current,
        { challenge: data, guess: null, result: null },
      ];
      setCursor(historyRef.current.length - 1);
      setChallenge(data);
      loadReasoningFor(data.id);
      // Funnel: a fresh challenge was shown. NO setupType/future/outcome — the
      // public payload doesn't carry them, and we only tag the chosen category.
      shownAtRef.current = Date.now();
      capture('challenge_viewed', { category: category ?? 'mixed' });
    } catch {
      setError('Could not load a challenge. Try again.');
    } finally {
      setLoading(false);
    }
  }, [loadReasoningFor, category]);

  useEffect(() => {
    void loadChallenge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Navigate to a history index without a server fetch — restores that problem's
  // captured guess/result and its saved reasoning.
  const goTo = useCallback(
    (idx: number) => {
      const seen = historyRef.current[idx];
      if (!seen) return;
      setCursor(idx);
      setChallenge(seen.challenge);
      setGuess(seen.guess);
      setResult(seen.result);
      setError(null);
      // History slots are already loaded — clear any stale loading so the render
      // guard (`loading || !challenge`) doesn't depend on a prior fetch's finally.
      setLoading(false);
      loadReasoningFor(seen.challenge.id);
    },
    [loadReasoningFor],
  );

  // Next: re-show the next already-seen problem if we're browsing back, else
  // fetch a brand-new challenge.
  const handleNext = useCallback(() => {
    // Depth-of-session signal: how many challenges this session has surfaced.
    capture('next_challenge', { session_depth: historyRef.current.length });
    if (cursor < historyRef.current.length - 1) {
      goTo(cursor + 1);
    } else {
      void loadChallenge();
    }
  }, [cursor, goTo, loadChallenge]);

  const handlePrev = useCallback(() => {
    if (cursor > 0) goTo(cursor - 1);
  }, [cursor, goTo]);

  async function handlePredict(g: Outcome) {
    if (!challenge || result) return;
    setGuess(g);
    // Funnel: submission. Fired BEFORE we have the server result, so it can only
    // carry the user's own chosen bucket + category + time-to-answer (no leak).
    capture('prediction_submitted', {
      bucket: g,
      category: category ?? 'mixed',
      time_to_answer_ms: shownAtRef.current ? Date.now() - shownAtRef.current : null,
    });
    try {
      const res = await fetch('/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: challenge.id, guess: g }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const answer = (await res.json()) as AnswerResult;
      setResult(answer);
      // Funnel: reveal. Post-answer, so outcome-derived data is allowed here —
      // chosen vs actual bucket + correctness drive the accuracy/learning view.
      capture('reveal_viewed', {
        correct: answer.correct,
        chosen_bucket: g,
        actual_bucket: answer.outcome,
        category: category ?? 'mixed',
      });
      // Record the answer on the active history slot so nav restores it.
      const slot = historyRef.current[cursor];
      if (slot) {
        slot.guess = g;
        slot.result = answer;
      }
      // If a note already exists for this challenge, enrich it with the verdict.
      enrichEntryWithVerdict(challenge.id, g, answer.correct, answer.outcome, Date.now());
      if (userIdRef.current) {
        // Signed in: the server already recorded this attempt — re-derive stats
        // from the authoritative `attempts` table so streak/accuracy stay exact.
        await refreshSignedInStats();
      } else {
        // Anonymous: keep the simple in-memory incremental update.
        setStats((prev) => applyAttempt(prev, answer.correct));
      }
    } catch {
      setError('Could not grade your answer. Try again.');
      setGuess(null);
    }
  }

  // Save the current reasoning to the journal keyed by the active challenge id.
  // Note capture does NOT require the server result (no-leak rule #1); guess/
  // outcome are folded in only if already known.
  function handleSaveNote() {
    if (!challenge) return;
    upsertEntry({
      challengeId: challenge.id,
      guess,
      correct: result?.correct ?? null,
      outcome: result?.outcome ?? null,
      reasoning,
      ts: Date.now(),
    });
    setSavedFlag(true);
  }

  const setup = challenge?.timeframes[challenge.baseTimeframe]?.setup ?? [];
  const benchmark = challenge?.benchmark;
  const revealed = result !== null;

  const right = (
    <>
      <ProblemNav
        onPrev={handlePrev}
        onNext={handleNext}
        canPrev={cursor > 0}
        index={cursor + 1}
      />

      <StatsBar stats={stats} />

      {error && (
        <p className="error" role="alert" style={{ color: 'var(--incorrect)' }}>
          {error}
        </p>
      )}

      {loading || !challenge ? (
        <p className="loading" style={{ color: 'var(--text-dim)' }}>
          Loading challenge…
        </p>
      ) : (
        <>
          {!revealed ? (
            <PredictControls onPredict={handlePredict} disabled={revealed} benchmark={benchmark} />
          ) : (
            <button type="button" className="next-btn" onClick={handleNext}>
              Next
            </button>
          )}

          <ReasoningBox
            value={reasoning}
            onChange={(v) => {
              setReasoning(v);
              setSavedFlag(false);
            }}
            onSave={handleSaveNote}
            saved={savedFlag}
          />

          <RevealPanel guess={guess} result={result} />

          {revealed && result && (
            <ShareButton
              stats={{
                correct: result.correct,
                streak: stats.streak,
                accuracy: stats.accuracy,
              }}
            />
          )}
        </>
      )}
    </>
  );

  return (
    <div className="practice">
      <OnboardingOverlay />
      <div className="practice-context">
        <span className="practice-context-label">Drilling</span>
        <span className="practice-context-pill">{categoryLabel ?? 'Mixed'}</span>
        <Link href="/problems" className="practice-context-change">
          Change category
        </Link>
      </div>

      <Workbench
        left={<ChartView setup={setup} future={result?.future} revealed={revealed} benchmark={benchmark} />}
        right={right}
      />
    </div>
  );
}
