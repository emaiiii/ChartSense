'use client';

// components/LeaderboardPanel.tsx
// The post-reveal centerpiece (spec §7 step 4). Shown ONLY after the user has
// answered today's daily — surfacing their standing at the emotional peak right
// below the reveal. It renders:
//   - the user's rank + score line ("You scored +3 — 47th of 1,210 today"),
//   - the top few entries and a window of nearby entries around `you.rank`,
//   - an optional ephemeral arcade-style name entry (spec §4/§7 — NOT an account),
//   - a quiet demo-board caption (spec: the field is synthetic until accounts),
//   - a stubbed, non-functional "save your rank — coming soon" affordance (§6).
//
// SPOILER-SAFETY: the board payload never carries answer fields — it is fetched
// from /api/leaderboard ONLY with `answered=1` (proven by the parent gating this
// component behind a real reveal). This component never fetches before answering.
//
// Visual language reuses the trading-terminal tokens/classes already in
// globals.css (panel/border/accent, display face, tabular-nums) and the
// .reveal/.revealed animation hook used by BaseRateBar so the bars/rows ease in.

import { useEffect, useRef, useState } from 'react';
import type { Board, BoardEntry } from '@/lib/leaderboard';

interface LeaderboardPanelProps {
  // The user's own daily result, already graded + revealed.
  score: number;
  // The ephemeral display label currently in effect (defaults to "Anonymous").
  displayLabel: string;
  // Persist + re-record under a freshly chosen name (parent owns the re-POST so
  // the localStorage daily state stays the single source of truth). Resolves to
  // the board the parent refetched, so the panel can show the updated placement.
  onRename: (label: string) => Promise<Board | null>;
  // Initial board fetched by the parent right after submit (already gated).
  initialBoard: Board | null;
  // True while the parent's initial board fetch is in flight.
  loading: boolean;
}

const DEFAULT_LABEL = 'Anonymous';
const MAX_LABEL = 24; // matches the server's sanitizeLabel cap
const TOP_COUNT = 3; // how many leaders to always show
const NEAR_RADIUS = 2; // entries above/below `you` in the nearby window

function formatScore(score: number): string {
  return score >= 0 ? `+${score}` : `${score}`;
}

// Compact a number with thousands separators for the "of 1,210" copy.
function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

export default function LeaderboardPanel({
  score,
  displayLabel,
  onRename,
  initialBoard,
  loading,
}: LeaderboardPanelProps) {
  const [board, setBoard] = useState<Board | null>(initialBoard);
  const [nameInput, setNameInput] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);

  // Drive the .reveal animation: mount flat, then flip `revealed` next frame so
  // the rows/score-bars ease in (same hook BaseRateBar uses). One-shot per mount.
  const [revealed, setRevealed] = useState(false);
  const rafRef = useRef<number | null>(null);

  // Keep local board in sync when the parent's initial fetch resolves.
  useEffect(() => {
    setBoard(initialBoard);
  }, [initialBoard]);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(() => setRevealed(true));
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nameInput.trim().slice(0, MAX_LABEL);
    if (!trimmed || savingName) return;
    setSavingName(true);
    setNameSaved(false);
    const next = await onRename(trimmed);
    if (next) setBoard(next);
    setSavingName(false);
    setNameSaved(true);
  }

  const you = board?.you;
  const total = board?.totalPlayers ?? 0;
  const rows = board?.board ?? [];

  // Build the displayed slice: the top few, then a contiguous window around the
  // user's rank (deduped so they don't repeat when the user is already in the top).
  const top = rows.slice(0, TOP_COUNT);
  let nearby: BoardEntry[] = [];
  if (you) {
    const start = Math.max(0, you.rank - 1 - NEAR_RADIUS);
    const end = Math.min(rows.length, you.rank + NEAR_RADIUS);
    nearby = rows.slice(start, end);
  }
  // Whether the nearby window already overlaps the top block (no gap to mark).
  const topRanks = new Set(top.map((r) => r.rank));
  const nearbyFiltered = nearby.filter((r) => !topRanks.has(r.rank));
  const showGap =
    nearbyFiltered.length > 0 &&
    nearbyFiltered[0].rank > TOP_COUNT + 1;

  return (
    <section
      className="lb-panel"
      aria-label="Today's leaderboard"
    >
      <header className="lb-head">
        <span className="lb-eyebrow">Today&apos;s board</span>
        <h3 className="lb-title">Where you stand</h3>
      </header>

      {loading ? (
        <p className="lb-loading" role="status">
          Tallying today&apos;s board…
        </p>
      ) : !board ? (
        <p className="lb-loading" role="status">
          The board is taking a moment — your score is still safely yours.
        </p>
      ) : (
        <>
          {/* The headline standing — the emotional payoff (spec §7 step 4). */}
          {you ? (
            <p className="lb-standing" role="status">
              You scored{' '}
              <strong
                className="lb-standing-score"
                style={{ color: score >= 2 ? 'var(--correct)' : score < 0 ? 'var(--incorrect)' : 'var(--side)' }}
              >
                {formatScore(score)}
              </strong>{' '}
              — <strong>{ordinal(you.rank)}</strong> of {formatCount(total)} today
            </p>
          ) : (
            <p className="lb-standing" role="status">
              You scored <strong className="lb-standing-score">{formatScore(score)}</strong> —{' '}
              {formatCount(total)} players today
            </p>
          )}

          {/* The ranked rows: top leaders, then the window around `you`. */}
          <ol className={`lb-rows reveal${revealed ? ' revealed' : ''}`}>
            {top.map((entry) => (
              <LeaderRow
                key={`top-${entry.rank}`}
                entry={entry}
                isYou={!!you && entry.rank === you.rank}
                youLabel={displayLabel}
              />
            ))}

            {showGap && (
              <li className="lb-gap" aria-hidden="true">
                <span>···</span>
              </li>
            )}

            {nearbyFiltered.map((entry) => (
              <LeaderRow
                key={`near-${entry.rank}`}
                entry={entry}
                isYou={!!you && entry.rank === you.rank}
                youLabel={displayLabel}
              />
            ))}
          </ol>

          {/* Demo-board honesty (spec): the field is synthetic until accounts. */}
          <p className="lb-demo-note">
            Demo board — live rankings arrive with accounts.
          </p>

          {/* Ephemeral arcade name entry (spec §4/§7). Not an account. */}
          <form className="lb-name" onSubmit={handleSaveName}>
            <label className="lb-name-label" htmlFor="lb-name-input">
              Pick a name to appear on today&apos;s board
            </label>
            <div className="lb-name-row">
              <input
                id="lb-name-input"
                className="lb-name-input login-input"
                type="text"
                value={nameInput}
                maxLength={MAX_LABEL}
                placeholder={displayLabel || DEFAULT_LABEL}
                autoComplete="off"
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setNameSaved(false);
                }}
                aria-describedby="lb-name-hint"
              />
              <button
                type="submit"
                className="share-btn"
                disabled={savingName || !nameInput.trim()}
              >
                {savingName ? 'Saving…' : 'Set name'}
              </button>
              {nameSaved && (
                <span className="reasoning-saved" role="status">
                  Showing as {displayLabel}
                </span>
              )}
            </div>
            <p className="lb-name-hint" id="lb-name-hint">
              Just for today&apos;s board — this is not a saved account.
            </p>
          </form>

          {/* Stubbed conversion affordance (spec §6). Non-functional placeholder
              — no email capture, no signup; it only reserves the placement. */}
          <div className="lb-save-stub" aria-disabled="true">
            <div className="lb-save-stub-copy">
              <span className="lb-save-stub-title">
                Save your rank &amp; track your streak
              </span>
              <span className="lb-save-stub-sub">
                Accounts let your rank and streak follow you across days.
              </span>
            </div>
            <span className="lb-save-stub-badge">Coming soon</span>
          </div>
        </>
      )}
    </section>
  );
}

// One ranked row. The user's own row is highlighted; synthetic demo handles read
// as plain text. Tabular-nums keep ranks/scores in a clean column.
function LeaderRow({
  entry,
  isYou,
  youLabel,
}: {
  entry: BoardEntry;
  isYou: boolean;
  youLabel: string;
}) {
  return (
    <li className={`lb-row${isYou ? ' lb-row--you' : ''}`}>
      <span className="lb-rank">{ordinal(entry.rank)}</span>
      <span className="lb-name-cell">
        {isYou ? youLabel : entry.displayLabel}
        {isYou && <span className="lb-you-tag">You</span>}
      </span>
      <span className="lb-score">{formatScore(entry.score)}</span>
    </li>
  );
}

// 1 -> "1st", 2 -> "2nd", 47 -> "47th". Plain English ordinal for the rank copy.
function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}
