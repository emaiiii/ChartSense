'use client';

// Admin curation page for reviewing and curating challenges.
// Displays the full chart (setup + future) and allows admins to confirm or
// override the auto-assigned setupType, then mark as curated.

import { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import type { Challenge, SetupType } from '@/lib/challenge';

const ChartView = dynamic(() => import('@/components/ChartView'), { ssr: false });

const SETUP_TYPES: SetupType[] = [
  'uptrend',
  'downtrend',
  'range',
  'breakout',
  'failed_breakout',
  'reversal',
  'unclassified',
];

const SETUP_TYPE_LABELS: Record<SetupType, string> = {
  uptrend: 'Uptrend',
  downtrend: 'Downtrend',
  range: 'Range',
  breakout: 'Breakout',
  failed_breakout: 'Failed Breakout',
  reversal: 'Reversal',
  unclassified: 'Unclassified',
};

export default function CuratePage() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [setupTypeFilter, setSetupTypeFilter] = useState<string>('all');
  const [curatedFilter, setCuratedFilter] = useState<string>('uncurated');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overrideType, setOverrideType] = useState<SetupType | null>(null);

  // Fetch challenges based on filters
  const fetchChallenges = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (setupTypeFilter !== 'all') {
        params.set('setupType', setupTypeFilter);
      }
      if (curatedFilter !== 'all') {
        params.set('curated', curatedFilter === 'curated' ? 'true' : 'false');
      }
      const res = await fetch(`/api/challenges?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setChallenges(Array.isArray(data) ? data : []);
      setCurrentIndex(0);
      setOverrideType(null);
    } catch (err) {
      setError('Failed to load challenges');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [setupTypeFilter, curatedFilter]);

  useEffect(() => {
    void fetchChallenges();
  }, [fetchChallenges]);

  const currentChallenge = challenges[currentIndex] || null;

  const handleNext = () => {
    if (currentIndex < challenges.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setOverrideType(null);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setOverrideType(null);
    }
  };

  const handleConfirm = async () => {
    if (!currentChallenge) return;
    await saveCuration(currentChallenge.id, true, currentChallenge.setupType);
  };

  const handleOverride = async () => {
    if (!currentChallenge || !overrideType) return;
    await saveCuration(currentChallenge.id, true, overrideType);
  };

  const handleSkip = () => {
    handleNext();
  };

  const saveCuration = async (
    id: string,
    curated: boolean,
    setupType: SetupType
  ) => {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/curate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: id, curated, setupType }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      // Update the local challenge list
      setChallenges((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, curated, setupType } : c
        )
      );

      // Move to next challenge
      handleNext();
    } catch (err) {
      setError('Failed to save curation');
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const setup = currentChallenge?.timeframes[currentChallenge.baseTimeframe]?.setup ?? [];
  const future = currentChallenge?.timeframes[currentChallenge.baseTimeframe]?.future ?? [];

  const uncuratedCount = challenges.filter((c) => !c.curated).length;
  const totalCount = challenges.length;

  return (
    <div className="curate-page">
      <div className="curate-header">
        <h1 className="curate-title">Challenge Curation</h1>

        <div className="curate-filters">
          <div className="filter-group">
            <label htmlFor="setupType-filter" className="filter-label">
              Setup Type:
            </label>
            <select
              id="setupType-filter"
              className="filter-select"
              value={setupTypeFilter}
              onChange={(e) => setSetupTypeFilter(e.target.value)}
              disabled={loading}
            >
              <option value="all">All</option>
              {SETUP_TYPES.map((type) => (
                <option key={type} value={type}>
                  {SETUP_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <label htmlFor="curated-filter" className="filter-label">
              Status:
            </label>
            <select
              id="curated-filter"
              className="filter-select"
              value={curatedFilter}
              onChange={(e) => setCuratedFilter(e.target.value)}
              disabled={loading}
            >
              <option value="all">All</option>
              <option value="curated">Curated</option>
              <option value="uncurated">Uncurated</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="loading">Loading challenges...</p>
      ) : challenges.length === 0 ? (
        <p className="empty-state">No challenges found with current filters.</p>
      ) : (
        <div className="curate-workbench">
          <div className="curate-chart-pane">
            <ChartView setup={setup} future={future} revealed={true} />
          </div>

          <div className="curate-controls-pane">
            <div className="curate-nav">
              <button
                type="button"
                className="nav-btn"
                onClick={handlePrev}
                disabled={currentIndex === 0 || saving}
              >
                Previous
              </button>
              <span className="nav-count">
                {currentIndex + 1} / {totalCount}
              </span>
              <button
                type="button"
                className="nav-btn"
                onClick={handleNext}
                disabled={currentIndex === challenges.length - 1 || saving}
              >
                Next
              </button>
            </div>

            {currentChallenge && (
              <>
                <div className="challenge-info">
                  <div className="info-row">
                    <span className="info-label">Challenge ID:</span>
                    <span className="info-value mono">{currentChallenge.id}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Auto-assigned Type:</span>
                    <span className="info-value">
                      {SETUP_TYPE_LABELS[currentChallenge.setupType]}
                    </span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Outcome:</span>
                    <span className="info-value">{currentChallenge.outcome}</span>
                  </div>
                  <div className="info-row">
                    <span className="info-label">Status:</span>
                    <span
                      className={`badge ${
                        currentChallenge.curated ? 'badge-curated' : 'badge-uncurated'
                      }`}
                    >
                      {currentChallenge.curated ? 'Curated' : 'Uncurated'}
                    </span>
                  </div>
                </div>

                <div className="curate-actions">
                  <button
                    type="button"
                    className="action-btn action-btn--confirm"
                    onClick={handleConfirm}
                    disabled={saving}
                  >
                    {saving ? 'Saving...' : 'Confirm'}
                  </button>

                  <div className="override-group">
                    <select
                      className="override-select"
                      value={overrideType || ''}
                      onChange={(e) =>
                        setOverrideType((e.target.value as SetupType) || null)
                      }
                      disabled={saving}
                    >
                      <option value="">Select override type...</option>
                      {SETUP_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {SETUP_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="action-btn action-btn--override"
                      onClick={handleOverride}
                      disabled={!overrideType || saving}
                    >
                      {saving ? 'Saving...' : 'Override'}
                    </button>
                  </div>

                  <button
                    type="button"
                    className="action-btn action-btn--skip"
                    onClick={handleSkip}
                    disabled={saving}
                  >
                    Skip
                  </button>
                </div>

                <div className="progress-info">
                  <p className="progress-text">
                    {uncuratedCount} uncurated{' '}
                    {setupTypeFilter !== 'all'
                      ? SETUP_TYPE_LABELS[setupTypeFilter as SetupType].toLowerCase() + 's'
                      : 'challenges'}{' '}
                    remaining
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <style jsx>{`
        .curate-page {
          padding: 20px 0;
          height: 100%;
          display: flex;
          flex-direction: column;
        }

        .curate-header {
          margin-bottom: 20px;
        }

        .curate-title {
          margin: 0 0 16px;
          font-size: 24px;
          font-weight: 700;
        }

        .curate-filters {
          display: flex;
          gap: 20px;
          flex-wrap: wrap;
        }

        .filter-group {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .filter-label {
          font-size: 14px;
          font-weight: 600;
          color: var(--text-dim);
        }

        .filter-select,
        .override-select {
          font: inherit;
          font-size: 14px;
          padding: 6px 10px;
          border: 1px solid var(--border);
          border-radius: 6px;
          background: var(--panel);
          color: var(--text);
          cursor: pointer;
        }

        .filter-select:disabled,
        .override-select:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .error {
          color: var(--incorrect);
          margin: 12px 0;
        }

        .loading,
        .empty-state {
          color: var(--text-dim);
          padding: 20px 0;
        }

        .curate-workbench {
          display: flex;
          gap: 16px;
          flex: 1;
          min-height: 0;
        }

        .curate-chart-pane {
          flex: 1.5;
          min-width: 0;
          border: 1px solid var(--border);
          border-radius: 8px;
          background: #0e1117;
          padding: 14px;
          overflow: hidden;
        }

        .curate-controls-pane {
          flex: 1;
          min-width: 320px;
          border: 1px solid var(--border);
          border-radius: 8px;
          background: var(--panel);
          padding: 16px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .curate-nav {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 8px 12px;
          border: 1px solid var(--border);
          border-radius: 8px;
          background: var(--panel-2);
        }

        .nav-btn {
          font: inherit;
          font-size: 13px;
          padding: 6px 12px;
          border: 1px solid var(--border);
          border-radius: 6px;
          background: transparent;
          color: var(--text);
          cursor: pointer;
        }

        .nav-btn:hover:not(:disabled) {
          border-color: var(--accent);
        }

        .nav-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .nav-count {
          font-size: 14px;
          color: var(--text-dim);
          font-variant-numeric: tabular-nums;
        }

        .challenge-info {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 12px;
          border: 1px solid var(--border);
          border-radius: 8px;
          background: var(--panel-2);
        }

        .info-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }

        .info-label {
          font-size: 13px;
          color: var(--text-dim);
          font-weight: 600;
        }

        .info-value {
          font-size: 13px;
          color: var(--text);
        }

        .mono {
          font-family: ui-monospace, monospace;
          font-size: 12px;
        }

        .badge {
          font-size: 11px;
          font-weight: 700;
          padding: 3px 8px;
          border-radius: 6px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .badge-curated {
          background: var(--correct);
          color: var(--bg);
        }

        .badge-uncurated {
          background: var(--text-dim);
          color: var(--bg);
        }

        .curate-actions {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .action-btn {
          font: inherit;
          font-size: 14px;
          font-weight: 600;
          padding: 10px 16px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--panel-2);
          color: var(--text);
          cursor: pointer;
          transition: all 0.1s ease;
        }

        .action-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .action-btn--confirm {
          background: var(--correct);
          border-color: var(--correct);
          color: var(--bg);
        }

        .action-btn--confirm:hover:not(:disabled) {
          filter: brightness(1.1);
        }

        .override-group {
          display: flex;
          gap: 8px;
        }

        .override-select {
          flex: 1;
        }

        .action-btn--override {
          background: var(--accent);
          border-color: var(--accent);
          color: var(--bg);
        }

        .action-btn--override:hover:not(:disabled) {
          filter: brightness(1.1);
        }

        .action-btn--skip:hover:not(:disabled) {
          border-color: var(--text-dim);
        }

        .progress-info {
          padding-top: 16px;
          border-top: 1px solid var(--border);
          margin-top: auto;
        }

        .progress-text {
          margin: 0;
          font-size: 13px;
          color: var(--text-dim);
          text-align: center;
        }

        @media (max-width: 1024px) {
          .curate-workbench {
            flex-direction: column;
          }

          .curate-chart-pane {
            min-height: 400px;
          }

          .curate-controls-pane {
            min-width: 0;
          }
        }
      `}</style>
    </div>
  );
}
