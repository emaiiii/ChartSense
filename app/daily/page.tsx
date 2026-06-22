'use client';

// Daily page (spec §3, §7) — the restored daily challenge on the current
// architecture. Unlike practice, this is ONE deterministic shared chart per UTC
// date: no category param, no Prev/Next session history. The flow mirrors the
// practice workbench (chart left / work right) but is a single fixed challenge:
//   1. GET /api/challenge?mode=daily -> setup-only ChallengePublic (no leak).
//   2. PredictControls -> POST { id, guess, mode:"daily", displayLabel } -> AnswerResult.
//   3. RevealPanel reveals the future/outcome (server is the source of truth).
//   4. LeaderboardPanel surfaces the user's rank on today's anonymous board.
//
// SPOILER-SAFETY (spec §5/§8): the board is NEVER fetched before answering. We
// only ever call /api/leaderboard with `answered=1` AFTER a successful POST. The
// completed state (guess + revealed result + chosen name) is persisted client-
// side (lib/dailyState) so a reload restores the reveal and the user's place.

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import PredictControls from '@/components/PredictControls';
import RevealPanel from '@/components/RevealPanel';
import ShareButton from '@/components/ShareButton';
import Workbench from '@/components/Workbench';
import LeaderboardPanel from '@/components/LeaderboardPanel';
import ReasoningBox from '@/components/ReasoningBox';
import { utcDateKey } from '@/lib/challenge';
import { upsertEntry, getEntry, enrichEntryWithVerdict } from '@/lib/journal';
import { dailyStateFor, writeDailyState } from '@/lib/dailyState';
import type { ChallengePublic, Outcome, AnswerResult } from '@/lib/challenge';
import type { Board } from '@/lib/leaderboard';

// ChartView touches the canvas/DOM and must be client-only; load it without SSR.
const ChartView = dynamic(() => import('@/components/ChartView'), { ssr: false });

const DEFAULT_LABEL = 'Anonymous';

export default function DailyPage() {
  const [challenge, setChallenge] = useState<ChallengePublic | null>(null);
  const [guess, setGuess] = useState<Outcome | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Leaderboard state. `board` is fetched ONLY after answering (spoiler gate).
  const [board, setBoard] = useState<Board | null>(null);
  const [boardLoading, setBoardLoading] = useState(false);

  // The ephemeral display label the user appears under on today's board. Defaults
  // to "Anonymous"; the LeaderboardPanel can change it (re-records + persists).
  const [displayLabel, setDisplayLabel] = useState(DEFAULT_LABEL);

  // Free-text "explain your read" (spec §5): an unscored qualitative note captured
  // BEFORE answering and saved to the journal per challenge. Saving never depends
  // on the server result, so it can't leak the answer. `savedFlag` drives the
  // transient "Saved ✓" confirmation.
  const [reasoning, setReasoning] = useState('');
  const [savedFlag, setSavedFlag] = useState(false);

  // Today's UTC key, captured once so the gate/persistence stay consistent within
  // the session even if the page is left open across midnight.
  const dateKeyRef = useRef(utcDateKey(new Date()));

  // Fetch today's board for the requester who has ALREADY answered (spec §5). The
  // `answered=1` proof + their own score/label let the server rank `you` without
  // ever serving the board pre-answer. Best-effort: a failure leaves the reveal
  // intact and the panel shows a gentle fallback.
  const fetchBoard = useCallback(
    async (score: number, label: string): Promise<Board | null> => {
      const params = new URLSearchParams({
        date: dateKeyRef.current,
        answered: '1',
        score: String(score),
        label,
      });
      try {
        const res = await fetch(`/api/leaderboard?${params.toString()}`);
        if (!res.ok) return null;
        return (await res.json()) as Board;
      } catch {
        return null;
      }
    },
    [],
  );

  // On mount, GET the daily setup, then restore any completed state for today.
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/challenge?mode=daily');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ChallengePublic;
        if (!active) return;
        setChallenge(data);

        // Restore any saved reasoning note for today's daily (spec §5).
        setReasoning(getEntry(data.id)?.reasoning ?? '');

        // Restore today's completed state (spec §6): if this exact daily was
        // already answered this UTC day, replay the reveal + refetch the board so
        // the user's place is shown again. Stale state (yesterday's daily) is
        // ignored by dailyStateFor, so a rolled challenge starts fresh.
        const saved = dailyStateFor(dateKeyRef.current, data.id);
        if (saved) {
          setGuess(saved.guess);
          setResult(saved.result);
          setDisplayLabel(saved.displayLabel);
          setBoardLoading(true);
          const restored = await fetchBoard(saved.result.score, saved.displayLabel);
          if (active) {
            setBoard(restored);
            setBoardLoading(false);
          }
        }
      } catch {
        if (active) setError('Could not load today’s challenge. Try again.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchBoard]);

  // Submit the daily guess. POST returns the AnswerResult (the only future/outcome
  // path); we then persist the completed state and fetch the board (now permitted
  // — the answer is in). Order matters: NO board fetch happens before this POST.
  async function handlePredict(g: Outcome) {
    if (!challenge || result) return;
    setGuess(g);
    try {
      const res = await fetch('/api/challenge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: challenge.id, guess: g, mode: 'daily', displayLabel }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const answer = (await res.json()) as AnswerResult;
      setResult(answer);

      // Persist the completed state so a reload restores the reveal + placement.
      const ts = Date.now();
      writeDailyState({
        dateKey: dateKeyRef.current,
        challengeId: challenge.id,
        guess: g,
        result: answer,
        displayLabel,
        ts,
      });
      // Fold the verdict into any saved journal note for this challenge.
      enrichEntryWithVerdict(challenge.id, g, answer.correct, answer.outcome, ts);

      // Now surface the board (spoiler gate satisfied: we have answered).
      setBoardLoading(true);
      const fetched = await fetchBoard(answer.score, displayLabel);
      setBoard(fetched);
      setBoardLoading(false);
    } catch {
      setError('Could not grade your answer. Try again.');
      setGuess(null);
    }
  }

  // Save the current reasoning to the journal, keyed by the daily challenge id.
  // Note capture does NOT require the server result (no-leak rule #1); the guess/
  // outcome are folded in only if the user has already answered.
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

  // Re-record under a freshly chosen ephemeral name (spec §4). We re-POST the
  // daily result with the new label so the board write picks it up, refetch the
  // board for the updated `you` row, and re-persist the local state. Returns the
  // refreshed board to the panel; null leaves the panel's current board in place.
  const handleRename = useCallback(
    async (label: string): Promise<Board | null> => {
      if (!challenge || !result) return null;
      const next = label.trim().slice(0, 24) || DEFAULT_LABEL;
      setDisplayLabel(next);
      try {
        // Re-record the result under the new label (independent of the attempt
        // table; mirrors the daily POST write path). Best-effort.
        await fetch('/api/challenge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: challenge.id,
            guess,
            mode: 'daily',
            displayLabel: next,
          }),
        });
      } catch {
        // non-fatal — the board still ranks `you` from the echoed score/label.
      }
      // Re-persist with the chosen name so a reload keeps it.
      writeDailyState({
        dateKey: dateKeyRef.current,
        challengeId: challenge.id,
        guess: guess as Outcome,
        result,
        displayLabel: next,
        ts: Date.now(),
      });
      return fetchBoard(result.score, next);
    },
    [challenge, result, guess, fetchBoard],
  );

  const setup = challenge?.timeframes[challenge.baseTimeframe]?.setup ?? [];
  const revealed = result !== null;

  const right = (
    <>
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
            // No "Next" on the daily — it is a single shared chart. A quiet line
            // points the user back tomorrow / to free practice.
            <p className="daily-done-hint">
              That&apos;s today&apos;s daily. A new chart unlocks at UTC midnight —{' '}
              <Link href="/practice">keep practicing</Link> in the meantime.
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
            <>
              <LeaderboardPanel
                score={result.score}
                displayLabel={displayLabel}
                onRename={handleRename}
                initialBoard={board}
                loading={boardLoading}
              />

              <ShareButton
                stats={{
                  correct: result.correct,
                  // The daily is a single chart: streak/accuracy of one attempt.
                  streak: result.correct ? 1 : 0,
                  accuracy: result.correct ? 100 : 0,
                }}
              />
            </>
          )}
        </>
      )}
    </>
  );

  return (
    <div className="daily">
      <header className="daily-head">
        <p className="problems-eyebrow">Daily challenge</p>
        <h1 className="problems-title">Today&apos;s chart</h1>
        <p className="problems-sub">
          One curated setup — the same chart for every player, drawn fresh each UTC
          day. Read the price action, call where it goes against the historical odds,
          then see how your score stacks up on today&apos;s leaderboard.
        </p>
      </header>

      <div className="practice-context">
        <span className="practice-context-label">Daily</span>
        <span className="practice-context-pill">{dateKeyRef.current}</span>
        <span className="daily-context-note">One shared chart · resets at UTC midnight</span>
      </div>

      <Workbench
        left={<ChartView setup={setup} future={result?.future} revealed={revealed} />}
        right={right}
      />
    </div>
  );
}
