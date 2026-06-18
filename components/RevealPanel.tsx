// RevealPanel shows the post-answer verdict: correct/incorrect (color-coded),
// the historical base rate for the setup type, the plain-language "why", and the
// persistent educational disclaimer. Renders nothing meaningful pre-answer.

import { DISCLAIMER, OUTCOME_LABELS } from '@/lib/constants';
import type { AnswerResult, Outcome } from '@/lib/challenge';

interface RevealPanelProps {
  guess: Outcome | null;
  result: AnswerResult | null;
}

function pct(fraction: number): number {
  return Math.round(fraction * 100);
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

  const { correct, outcome, baseRate, why } = result;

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

      <p className="reveal-baserate">
        This setup resolved up {pct(baseRate.up)}% / sideways{' '}
        {pct(baseRate.sideways)}% / down {pct(baseRate.down)}% across n=
        {baseRate.n} historical cases.
      </p>

      <p className="reveal-why">{why}</p>

      <p className="disclaimer">{DISCLAIMER}</p>
    </section>
  );
}
