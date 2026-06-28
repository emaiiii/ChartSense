'use client';

// First-run explainer for the practice page. Explains the mental model in a
// couple of sentences: you're predicting whether the move will be bigger or
// smaller than TYPICAL for this (hidden) setup, and the four choices are
// quartiles of real history. Dismissal persists in localStorage so returning
// users are never nagged. Renders nothing once dismissed (or during SSR).

import { useEffect, useState } from 'react';

const STORAGE_KEY = 'chartsense.onboarded.v1';

export default function OnboardingOverlay() {
  // Start hidden; reveal only after we confirm (client-side) it hasn't been
  // dismissed. This avoids an SSR/first-paint flash for returning users.
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(STORAGE_KEY) !== '1') setShow(true);
    } catch {
      setShow(true); // storage blocked — still explain once this session
    }
  }, []);

  if (!show) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      /* ignore — at worst it shows again next visit */
    }
    setShow(false);
  };

  return (
    <div className="onboard-overlay" role="dialog" aria-modal="true" aria-labelledby="onboard-title">
      <div className="onboard-card">
        <h2 id="onboard-title" className="onboard-title">How ChartSense works</h2>
        <p className="onboard-body">
          You&apos;re shown a real (anonymized) chart up to a hidden cutoff. The chart
          belongs to a hidden setup type — predict whether its next move will be{' '}
          <strong>bigger or smaller than TYPICAL</strong> for that setup.
        </p>
        <p className="onboard-body">
          The four choices are <strong>quartiles of real history</strong>: each bucket is
          how ~25% of past moves for this setup actually turned out. The dashed line marks
          the typical (median) move you&apos;re betting against. Answer, then see the real odds.
        </p>
        <button type="button" className="onboard-btn" onClick={dismiss}>
          Got it
        </button>
      </div>
    </div>
  );
}
