// Behavior-focused component tests (Vitest + React Testing Library).
// We exercise the pure presentational components; ChartView (canvas/DOM) is not
// rendered here.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import PredictControls from '@/components/PredictControls';
import StatsBar from '@/components/StatsBar';
import RevealPanel from '@/components/RevealPanel';
import { OUTCOMES, OUTCOME_LABELS, DISCLAIMER } from '@/lib/constants';
import type { AnswerResult } from '@/lib/challenge';
import type { Stats } from '@/lib/scoring';

describe('PredictControls', () => {
  it('fires onPredict with the matching outcome for each button', () => {
    const onPredict = vi.fn();
    render(<PredictControls onPredict={onPredict} />);

    for (const outcome of OUTCOMES) {
      const btn = screen.getByRole('button', {
        name: `Predict ${OUTCOME_LABELS[outcome]}`,
      });
      fireEvent.click(btn);
      expect(onPredict).toHaveBeenLastCalledWith(outcome);
    }
    expect(onPredict).toHaveBeenCalledTimes(OUTCOMES.length);
  });

  it('does not fire when disabled', () => {
    const onPredict = vi.fn();
    render(<PredictControls onPredict={onPredict} disabled />);
    fireEvent.click(screen.getByRole('button', { name: /Predict Up/ }));
    expect(onPredict).not.toHaveBeenCalled();
  });
});

describe('StatsBar', () => {
  it('shows score, streak, and accuracy', () => {
    const stats: Stats = { total: 5, correct: 3, streak: 2, accuracy: 60 };
    render(<StatsBar stats={stats} />);
    expect(screen.getByTestId('stat-score')).toHaveTextContent('3/5');
    expect(screen.getByTestId('stat-streak')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-accuracy')).toHaveTextContent('60%');
  });
});

describe('RevealPanel', () => {
  const result: AnswerResult = {
    correct: true,
    outcome: 'up',
    future: [],
    baseRate: { up: 0.54, sideways: 0.28, down: 0.18, n: 312 },
    why: 'Momentum continued past the cutoff.',
  };

  it('shows the disclaimer, base rate, verdict, and why after an answer', () => {
    render(<RevealPanel guess="up" result={result} />);
    expect(screen.getByText(DISCLAIMER)).toBeInTheDocument();
    // Base rate copy with the n and percentages.
    expect(
      screen.getByText(/up 54% \/ sideways 28% \/ down 18% across n=312/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Correct/)).toBeInTheDocument();
    expect(screen.getByText(result.why)).toBeInTheDocument();
  });

  it('shows incorrect verdict when the guess is wrong', () => {
    render(<RevealPanel guess="down" result={{ ...result, correct: false }} />);
    expect(screen.getByText(/Incorrect/)).toBeInTheDocument();
  });

  it('still surfaces the disclaimer pre-answer', () => {
    render(<RevealPanel guess={null} result={null} />);
    expect(screen.getByText(DISCLAIMER)).toBeInTheDocument();
  });
});
