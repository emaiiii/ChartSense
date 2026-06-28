'use client';

// TrackView — fires a single analytics event once on mount. Lets server
// components (e.g. app/problems/page.tsx) record a view without becoming client
// components themselves. capture() is a no-op when analytics is unconfigured.

import { useEffect } from 'react';
import { capture, type AnalyticsEvent } from '@/lib/analytics';

export default function TrackView({ event }: { event: AnalyticsEvent }) {
  useEffect(() => {
    capture(event);
    // Mount-only: a view should fire once per navigation, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
