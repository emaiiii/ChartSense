'use client';

// Journal review page — read-only list of locally-saved reasoning notes
// (Option A: localStorage only, no server). Most-recent-first. Each entry shows
// your guess, a correct/wrong badge (when answered), the resolved outcome, the
// reasoning text, and a formatted date. Notes saved before answering simply show
// no verdict yet.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { readJournal, type JournalEntry } from '@/lib/journal';
import { OUTCOME_LABELS } from '@/lib/constants';

// localStorage is browser-only — read after mount to stay SSR-safe.
export default function JournalPage() {
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);

  useEffect(() => {
    // Newest first by caller-supplied timestamp.
    setEntries([...readJournal()].sort((a, b) => b.ts - a.ts));
  }, []);

  return (
    <div className="journal">
      <h2 style={{ marginBottom: 4 }}>Journal</h2>
      <p style={{ color: 'var(--text-dim)', fontSize: 13, marginTop: 0 }}>
        Your saved reasoning notes (stored on this device).
      </p>

      {entries === null ? (
        <p className="loading" style={{ color: 'var(--text-dim)' }}>
          Loading notes…
        </p>
      ) : entries.length === 0 ? (
        <p className="journal-empty">
          No saved notes yet — add reasoning on a{' '}
          <Link href="/practice">practice challenge</Link>.
        </p>
      ) : (
        <ul className="journal-list">
          {entries.map((e) => (
            <li key={`${e.challengeId}-${e.ts}`} className="journal-entry">
              <div className="journal-entry-head">
                {e.correct === null ? (
                  <span className="journal-badge journal-badge--pending">No answer yet</span>
                ) : e.correct ? (
                  <span className="journal-badge journal-badge--correct">Correct</span>
                ) : (
                  <span className="journal-badge journal-badge--incorrect">Wrong</span>
                )}
                <span className="journal-meta">
                  {e.guess ? `Guessed ${OUTCOME_LABELS[e.guess]}` : 'No guess'}
                  {e.outcome ? ` · Resolved ${OUTCOME_LABELS[e.outcome]}` : ''}
                </span>
                <span className="journal-date">{new Date(e.ts).toLocaleString()}</span>
              </div>
              <p className="journal-reasoning">{e.reasoning || <em>(no text)</em>}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
