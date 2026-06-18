// ProblemNav — compact Prev / counter / Next bar that evokes LeetCode's
// "‹ Problem List ›" but in the dark theme. Owned by the practice page (it holds
// the challenge/session state); NOT a global header control. Stateless: the page
// passes navigation handlers + whether Prev is possible + the 1-based count of
// problems seen this session.

interface ProblemNavProps {
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  index: number; // 1-based count of problems seen this session
}

export default function ProblemNav({ onPrev, onNext, canPrev, index }: ProblemNavProps) {
  return (
    <nav className="problem-nav" aria-label="Problem navigation">
      <button
        type="button"
        className="problem-nav-btn"
        onClick={onPrev}
        disabled={!canPrev}
        aria-label="Previous problem"
      >
        ‹ Prev
      </button>
      <span className="problem-nav-count" aria-live="polite">
        Problem {index}
      </span>
      <button
        type="button"
        className="problem-nav-btn"
        onClick={onNext}
        aria-label="Next problem"
      >
        Next ›
      </button>
    </nav>
  );
}
