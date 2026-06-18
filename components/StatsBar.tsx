// StatsBar shows the running score (correct/total), current streak, and accuracy.
// Reads a Stats object produced by lib/scoring.ts — no scoring logic lives here.

import type { Stats } from '@/lib/scoring';

interface StatsBarProps {
  stats: Stats;
}

export default function StatsBar({ stats }: StatsBarProps) {
  return (
    <div className="stats-bar" role="status" aria-label="Your stats">
      <div className="stat">
        <span className="stat-label">Score</span>
        <span className="stat-value" data-testid="stat-score">
          {stats.correct}/{stats.total}
        </span>
      </div>
      <div className="stat">
        <span className="stat-label">Streak</span>
        <span className="stat-value" data-testid="stat-streak">
          {stats.streak}
        </span>
      </div>
      <div className="stat">
        <span className="stat-label">Accuracy</span>
        <span className="stat-value" data-testid="stat-accuracy">
          {stats.accuracy}%
        </span>
      </div>
    </div>
  );
}
