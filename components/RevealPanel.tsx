// RevealPanel shows the post-answer verdict: correct/incorrect (color-coded),
// the anchor (expected % move), actual rawMove, outcome bucket, base rates,
// the plain-language "why", and the persistent educational disclaimer.
// Renders nothing meaningful pre-answer.

import { DISCLAIMER, OUTCOME_LABELS } from '@/lib/constants';
import type { AnswerResult, Outcome } from '@/lib/challenge';

interface RevealPanelProps {
  guess: Outcome | null;
  result: AnswerResult | null;
}

function pct(fraction: number): number {
  return Math.round(fraction * 100);
}

function formatPercent(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export default function RevealPanel({ guess, result }: RevealPanelProps) {
  // Pre-answer: still surface the disclaimer so it is genuinely persistent.
  if (!guess || !result) {
    return (
      <section className="reveal-panel reveal-panel--empty" aria-live="polite">
        <p className="disclaimer">{DISCLAIMER}</p>
      </section>
    );
  }

  const { correct, outcome, baseRate, why, anchor, rawMove } = result;

  return (
    <section
      className={`reveal-panel ${correct ? 'reveal-panel--correct' : 'reveal-panel--incorrect'}`}
      aria-live="polite"
    >
      <p className="reveal-verdict" role="status">
        {correct ? 'Correct' : 'Incorrect'} — you guessed{' '}
        <strong>{OUTCOME_LABELS[guess]}</strong>, it resolved{' '}
        <strong>{OUTCOME_LABELS[outcome]}</strong>.
      </p>

      <div className="reveal-comparison">
        <div className="reveal-metric">
          <span className="reveal-metric-label">Expected (anchor):</span>
          <span className="reveal-metric-value">{formatPercent(anchor)}</span>
        </div>
        <div className="reveal-metric">
          <span className="reveal-metric-label">Actual move:</span>
          <span
            className="reveal-metric-value"
            style={{ color: rawMove >= 0 ? 'var(--up)' : 'var(--down)' }}
          >
            {formatPercent(rawMove)}
          </span>
        </div>
      </div>

      <p className="reveal-baserate">
        Across n={baseRate.n} historical cases of this setup type, the average move
        was {formatPercent(anchor)}.
      </p>

      <p className="reveal-why">{why}</p>

      <p className="disclaimer">{DISCLAIMER}</p>
    </section>
  );
}
