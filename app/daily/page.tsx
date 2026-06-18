'use client';

// Daily page (spec §4, §8) — today's ONE deterministic shared challenge. The
// server picks it by UTC date (GET ?mode=daily), so every user gets the same
// chart all day. Future/outcome stay server-withheld until POST, exactly like
// practice. Difference vs practice: it's one-per-day, so once answered we lock
// it and persist the result locally (anonymous progress) — a reload shows the
// completed state instead of re-rolling. Cross-account persistence is Phase 5.

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import PredictControls from '@/components/PredictControls';
import RevealPanel from '@/components/RevealPanel';
import StatsBar from '@/components/StatsBar';
import ShareButton from '@/components/ShareButton';
import Workbench from '@/components/Workbench';
import ReasoningBox from '@/components/ReasoningBox';
import { computeStats } from '@/lib/scoring';
import { utcDateKey } from '@/lib/challenge';
import { getSupabaseBrowserClient } from '@/lib/supabaseClient';
import { loadAttempts } from '@/lib/stats';
import { upsertEntry, getEntry, enrichEntryWithVerdict } from '@/lib/journal';
import type { ChallengePublic, Outcome, AnswerResult } from '@/lib/challenge';

const ChartView = dynamic(() => import('@/components/ChartView'), { ssr: false });

// Anonymous local history of daily results, keyed by UTC date.
const STORE_KEY = 'chartsense:daily-history';
interface DailyRecord {
  dateKey: string;
  guess: Outcome;
  result: AnswerResult;
}
type DailyHistory = Record<string, DailyRecord>;

function readHistory(): DailyHistory {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORE_KEY) ?? '{}') as DailyHistory;
  } catch {
    return {};
  }
}
function writeHistory(h: DailyHistory) {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(h));
  } catch {
    // localStorage unavailable (private mode / quota) — non-fatal.
  }
}
// Fold the per-day history into Stats via the shared scoring functions. Each day
// is one attempt, ordered chronologically by date key.
// TODO(decision): "streak" here is consecutive correct daily attempts, not
// calendar-gap-aware (a skipped day doesn't break it). Fine for v1.
function statsFromHistory(h: DailyHistory) {
  const attempts = Object.values(h)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((r) => ({ guess: r.guess, correct: r.result.correct }));
  return computeStats(attempts);
}

export default function DailyPage() {
  const [challenge, setChallenge] = useState<ChallengePublic | null>(null);
  const [guess, setGuess] = useState<Outcome | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [stats, setStats] = useState(() => computeStats([]));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reasoning note for today's challenge (controlled) + transient saved feedback.
  const [reasoning, setReasoning] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  // Signed-in user id (null = anonymous). When set, stats come from the
  // `attempts` table; when null we fold the local daily history instead.
  // TODO(decision): anonymous daily progress lives in localStorage and is NOT
  // merged on sign-in (spec §4 simplest path). Signed-in stats are the user's
  // FULL attempt history (daily + practice), per §8 "compute from the table".
  const userIdRef = useRef<string | null>(null);

  const today = utcDateKey(new Date());

  // Re-derive signed-in stats from the authoritative attempts table.
  async function refreshSignedInStats() {
    const supabase = getSupabaseBrowserClient();
    const userId = userIdRef.current;
    if (!supabase || !userId) return;
    const attempts = await loadAttempts(supabase, userId);
    setStats(computeStats(attempts));
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      // Detect a signed-in user; if present, stats derive from Supabase.
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { data } = await supabase.auth.getUser();
        if (!cancelled) userIdRef.current = data.user?.id ?? null;
      }
      // Local daily history is always read (used below to restore the
      // "already completed today" UI for both anonymous and signed-in users).
      const history = readHistory();
      // Anonymous: stats fold the local history. Signed-in: from the table.
      if (userIdRef.current) {
        await refreshSignedInStats();
      } else {
        setStats(statsFromHistory(history));
      }
      try {
        const res = await fetch('/api/challenge?mode=daily');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ChallengePublic;
        if (cancelled) return;
        setChallenge(data);
        // Restore any saved reasoning for today's challenge (Option A storage).
        setReasoning(getEntry(data.id)?.reasoning ?? '');
        // If today's already been answered, restore the completed state.
        const done = history[today];
        if (done) {
          setGuess(done.guess);
          setResult(done.result);
        }
      } catch {
        if (!cancelled) setError("Could not load today's challenge. Try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [today]);

  async function handlePredict(g: Outcome) {
    if (!challenge || result) return;
    setGuess(g);
    try {
      const res = await fetch('/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: challenge.id, guess: g }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const answer = (await res.json()) as AnswerResult;
      setResult(answer);
      // Always record today's result locally so a reload shows the completed
      // state (works for both anonymous and signed-in users).
      const history = readHistory();
      history[today] = { dateKey: today, guess: g, result: answer };
      writeHistory(history);
      // If a note already exists for today, enrich it with the verdict.
      enrichEntryWithVerdict(challenge.id, g, answer.correct, answer.outcome, Date.now());
      if (userIdRef.current) {
        // Signed in: the server already persisted this attempt — derive stats
        // from the authoritative table.
        await refreshSignedInStats();
      } else {
        // Anonymous: fold the local daily history.
        setStats(statsFromHistory(history));
      }
    } catch {
      setError('Could not grade your answer. Try again.');
      setGuess(null);
    }
  }

  // Save today's reasoning to the journal. Capture does NOT require the server
  // result (no-leak rule #1); guess/outcome fold in only if already answered.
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
  const revealed = result !== null;

  const right = (
    <>
      <StatsBar stats={stats} />

      {error && (
        <p className="error" role="alert" style={{ color: 'var(--incorrect)' }}>
          {error}
        </p>
      )}

      {loading || !challenge ? (
        <p className="loading" style={{ color: 'var(--text-dim)' }}>
          Loading today&apos;s challenge…
        </p>
      ) : (
        <>
          {!revealed ? (
            <PredictControls onPredict={handlePredict} disabled={revealed} />
          ) : (
            <p className="done-note" style={{ color: 'var(--text-dim)', marginTop: 12 }}>
              You&apos;ve completed today&apos;s challenge. Come back after UTC midnight
              for a new one — or <Link href="/practice">keep practicing</Link>.
            </p>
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
    <div className="daily">
      <h2 style={{ marginBottom: 4 }}>Daily challenge</h2>
      <p style={{ color: 'var(--text-dim)', fontSize: 13, marginTop: 0 }}>
        One shared chart for {today} (UTC). Everyone gets the same one.
      </p>

      <Workbench
        left={<ChartView setup={setup} future={result?.future} revealed={revealed} />}
        right={right}
      />
    </div>
  );
}
