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
    fireEvent.click(screen.getByRole('button', { name: /Predict Over/ }));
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
    outcome: 'very_over',
    future: [],
    baseRate: {
      n: 312,
      anchor: 2.5,
      q1: -1.4,
      q2: 2.5,
      q3: 6.1,
      freq: { very_under: 0.25, under: 0.25, over: 0.25, very_over: 0.25 },
    },
    why: 'Momentum continued past the cutoff.',
    anchor: 2.5,
    rawMove: 10.2,
  };

  it('shows the disclaimer, typical move, rawMove, distribution, verdict, and why', () => {
    render(<RevealPanel guess="very_over" result={result} />);
    expect(screen.getByText(DISCLAIMER)).toBeInTheDocument();
    // Typical (median) move + actual move display
    expect(screen.getByText(/Typical move \(median\):/i)).toBeInTheDocument();
    expect(screen.getByText(/Actual move:/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\+2\.50%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/\+10\.20%/)).toBeInTheDocument();
    // Distribution / base-rate copy with n and the "this big or bigger" odds
    expect(screen.getByText(/n=312/i)).toBeInTheDocument();
    expect(screen.getByText(/this big or bigger/i)).toBeInTheDocument();
    expect(screen.getByText(/Correct/)).toBeInTheDocument();
    expect(screen.getByText(result.why)).toBeInTheDocument();
  });

  it('shows incorrect verdict when the guess is wrong', () => {
    render(<RevealPanel guess="very_under" result={{ ...result, correct: false }} />);
    expect(screen.getByText(/Incorrect/)).toBeInTheDocument();
  });

  it('still surfaces the disclaimer pre-answer', () => {
    render(<RevealPanel guess={null} result={null} />);
    expect(screen.getByText(DISCLAIMER)).toBeInTheDocument();
  });
});
