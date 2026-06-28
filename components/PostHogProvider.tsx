'use client';

// PostHogProvider — initializes analytics once, app-wide, from the root layout.
// Init is env-gated inside lib/analytics (initAnalytics no-ops without the key),
// so wiring this in is safe with zero config: anonymous play is unaffected.
// It renders children unchanged (no context needed — callers use capture()).

import { useEffect, type ReactNode } from 'react';
import { initAnalytics } from '@/lib/analytics';

export default function PostHogProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    initAnalytics();
  }, []);
  return <>{children}</>;
}
