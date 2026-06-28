// PredictControls renders the four prediction buttons, framed RELATIVE TO the
// typical (median) move for the hidden setup. The four buckets are quartiles of
// real history: very_under/under (smaller than typical) vs over/very_over
// (bigger than typical). Driven by the shared OUTCOMES list + label maps so copy
// never drifts. When a benchmark is supplied it shows the "typical move" the
// player is betting against.

import { OUTCOMES, OUTCOME_LABELS, OUTCOME_SUBLABELS, FUTURE_WINDOW } from '@/lib/constants';
import type { Outcome, Benchmark } from '@/lib/challenge';

interface PredictControlsProps {
  onPredict: (guess: Outcome) => void;
  disabled?: boolean;
  benchmark?: Benchmark;
}

function formatPercent(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(2)}%`;
}

export default function PredictControls({ onPredict, disabled, benchmark }: PredictControlsProps) {
  // Split outcomes into "under" and "over" groups for visual grouping
  const underOutcomes: Outcome[] = ['very_under', 'under'];
  const overOutcomes: Outcome[] = ['over', 'very_over'];

  const window = benchmark?.window ?? FUTURE_WINDOW;

  const renderButton = (outcome: Outcome) => (
    <button
      key={outcome}
      type="button"
      className={`predict-btn predict-btn--${outcome}`}
      onClick={() => onPredict(outcome)}
      disabled={disabled}
      aria-label={`Predict ${OUTCOME_LABELS[outcome]}`}
    >
      <span className="predict-btn-label">{OUTCOME_LABELS[outcome]}</span>
      <span className="predict-btn-sub">{OUTCOME_SUBLABELS[outcome]}</span>
    </button>
  );

  return (
    <div className="predict-container">
      <p className="predict-hint">
        Will the move over the next {window} candles be bigger or smaller than typical?
      </p>
      {benchmark && (
        <p className="predict-benchmark">
          Typical move for this setup:{' '}
          <strong>{formatPercent(benchmark.median)}</strong>{' '}
          <span className="predict-benchmark-range">
            (middle 50%: {formatPercent(benchmark.q1)} to {formatPercent(benchmark.q3)})
          </span>
        </p>
      )}

      <div
        className="predict-controls"
        role="group"
        aria-label="Predict what happens next"
      >
        <div className="predict-group predict-group--under">
          {underOutcomes.map(renderButton)}
        </div>

        <div className="predict-group predict-group--over">
          {overOutcomes.map(renderButton)}
        </div>
      </div>
    </div>
  );
}
