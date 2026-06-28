// RevealPanel shows the post-answer verdict and the REAL ODDS (Gate 3): a small
// distribution bar of the four quartile buckets (each ≈25% of this setup's real
// history) with the actual outcome highlighted and the player's pick marked,
// the typical (median) move vs the actual move, how often moves "this big or
// bigger" happen, the plain-language "why", and the persistent disclaimer.

import { DISCLAIMER, OUTCOME_LABELS, OUTCOME_QUARTILE, OUTCOMES } from '@/lib/constants';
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
  const freq = baseRate.freq;

  // "This big or bigger": cumulative frequency from the actual bucket upward
  // through very_over (buckets are ordered smallest -> largest move).
  const order = OUTCOMES as readonly Outcome[];
  const actualIdx = order.indexOf(outcome);
  const thisBigOrBigger = order
    .slice(actualIdx)
    .reduce((sum, b) => sum + (freq[b] ?? 0), 0);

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
          <span className="reveal-metric-label">Typical move (median):</span>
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

      {/* Distribution: four quartile buckets, each ≈25% of real history. The
          actual outcome is highlighted; the player's pick is tagged. */}
      <div className="reveal-dist" role="img" aria-label="Historical outcome distribution">
        {order.map((b) => {
          const f = freq[b] ?? 0;
          const isActual = b === outcome;
          const isGuess = b === guess;
          return (
            <div
              key={b}
              className={`reveal-dist-col${isActual ? ' reveal-dist-col--actual' : ''}`}
            >
              <span className="reveal-dist-pct">{pct(f)}%</span>
              <div className="reveal-dist-bar-track">
                <div
                  className="reveal-dist-bar"
                  style={{ height: `${Math.max(pct(f) * 2, 4)}px` }}
                />
              </div>
              <span className="reveal-dist-label">{OUTCOME_LABELS[b]}</span>
              <span className="reveal-dist-quartile">{OUTCOME_QUARTILE[b]}</span>
              {isActual && <span className="reveal-dist-tag reveal-dist-tag--actual">actual</span>}
              {isGuess && !isActual && (
                <span className="reveal-dist-tag reveal-dist-tag--guess">you</span>
              )}
            </div>
          );
        })}
      </div>

      <p className="reveal-baserate">
        Across n={baseRate.n} historical cases of this setup, the four bars are the
        quartiles of real moves (≈25% each). Moves <strong>this big or bigger</strong>{' '}
        happen ~{pct(thisBigOrBigger)}% of the time.
      </p>

      <p className="reveal-why">{why}</p>

      <p className="disclaimer">{DISCLAIMER}</p>
    </section>
  );
}
