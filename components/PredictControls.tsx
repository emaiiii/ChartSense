// PredictControls renders the four prediction buttons (Very Under / Under / Over / Very Over)
// with visual grouping to distinguish "Under" vs "Over" sides. Driven by the shared
// OUTCOMES list + OUTCOME_LABELS so copy never drifts. Shows the prediction window.

import { OUTCOMES, OUTCOME_LABELS, FUTURE_WINDOW } from '@/lib/constants';
import type { Outcome } from '@/lib/challenge';

interface PredictControlsProps {
  onPredict: (guess: Outcome) => void;
  disabled?: boolean;
}

export default function PredictControls({ onPredict, disabled }: PredictControlsProps) {
  // Split outcomes into "under" and "over" groups for visual grouping
  const underOutcomes: Outcome[] = ['very_under', 'under'];
  const overOutcomes: Outcome[] = ['over', 'very_over'];

  return (
    <div className="predict-container">
      <p className="predict-hint">Over the next {FUTURE_WINDOW} candles</p>

      <div
        className="predict-controls"
        role="group"
        aria-label="Predict what happens next"
      >
        <div className="predict-group predict-group--under">
          {underOutcomes.map((outcome) => (
            <button
              key={outcome}
              type="button"
              className={`predict-btn predict-btn--${outcome}`}
              onClick={() => onPredict(outcome)}
              disabled={disabled}
              aria-label={`Predict ${OUTCOME_LABELS[outcome]}`}
            >
              {OUTCOME_LABELS[outcome]}
            </button>
          ))}
        </div>

        <div className="predict-group predict-group--over">
          {overOutcomes.map((outcome) => (
            <button
              key={outcome}
              type="button"
              className={`predict-btn predict-btn--${outcome}`}
              onClick={() => onPredict(outcome)}
              disabled={disabled}
              aria-label={`Predict ${OUTCOME_LABELS[outcome]}`}
            >
              {OUTCOME_LABELS[outcome]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
