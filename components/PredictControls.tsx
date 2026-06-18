// PredictControls renders the three prediction buttons (Up / Sideways / Down)
// driven by the shared OUTCOMES list + OUTCOME_LABELS so copy never drifts.

import { OUTCOMES, OUTCOME_LABELS } from '@/lib/constants';
import type { Outcome } from '@/lib/challenge';

interface PredictControlsProps {
  onPredict: (guess: Outcome) => void;
  disabled?: boolean;
}

export default function PredictControls({ onPredict, disabled }: PredictControlsProps) {
  return (
    <div
      className="predict-controls"
      role="group"
      aria-label="Predict what happens next"
    >
      {OUTCOMES.map((outcome) => (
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
  );
}
