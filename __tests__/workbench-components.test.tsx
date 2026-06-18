// Behavior-focused tests for the new pre-answer workbench presentational
// components (Vitest + React Testing Library): ReasoningBox + ProblemNav.

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ReasoningBox from '@/components/ReasoningBox';
import ProblemNav from '@/components/ProblemNav';

describe('ReasoningBox', () => {
  it('renders the label tied to a textarea showing the value', () => {
    render(<ReasoningBox value="my thesis" onChange={() => {}} onSave={() => {}} saved={false} />);
    const textarea = screen.getByLabelText('Explain your reasoning');
    expect(textarea).toBeInTheDocument();
    expect(textarea).toHaveValue('my thesis');
  });

  it('calls onChange with the typed text', () => {
    const onChange = vi.fn();
    render(<ReasoningBox value="" onChange={onChange} onSave={() => {}} saved={false} />);
    fireEvent.change(screen.getByLabelText('Explain your reasoning'), {
      target: { value: 'higher highs' },
    });
    expect(onChange).toHaveBeenCalledWith('higher highs');
  });

  it('calls onSave when the Save note button is clicked', () => {
    const onSave = vi.fn();
    render(<ReasoningBox value="x" onChange={() => {}} onSave={onSave} saved={false} />);
    fireEvent.click(screen.getByRole('button', { name: /Save note/ }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('shows "Saved ✓" only when saved is true', () => {
    const { rerender } = render(
      <ReasoningBox value="x" onChange={() => {}} onSave={() => {}} saved={false} />,
    );
    expect(screen.queryByText(/Saved/)).not.toBeInTheDocument();
    rerender(<ReasoningBox value="x" onChange={() => {}} onSave={() => {}} saved />);
    expect(screen.getByText('Saved ✓')).toBeInTheDocument();
  });
});

describe('ProblemNav', () => {
  it('shows the 1-based problem index', () => {
    render(<ProblemNav onPrev={() => {}} onNext={() => {}} canPrev index={3} />);
    expect(screen.getByText('Problem 3')).toBeInTheDocument();
  });

  it('disables Prev when canPrev is false and does not fire onPrev', () => {
    const onPrev = vi.fn();
    render(<ProblemNav onPrev={onPrev} onNext={() => {}} canPrev={false} index={1} />);
    const prev = screen.getByRole('button', { name: 'Previous problem' });
    expect(prev).toBeDisabled();
    fireEvent.click(prev);
    expect(onPrev).not.toHaveBeenCalled();
  });

  it('fires onPrev and onNext when enabled and clicked', () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    render(<ProblemNav onPrev={onPrev} onNext={onNext} canPrev index={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Previous problem' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next problem' }));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
