import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { TAGLINE } from '@/lib/constants';
import AuthStatus from '@/components/AuthStatus';

export const metadata: Metadata = {
  title: 'ChartSense — train your eye, learn the odds',
  description: TAGLINE,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <header className="app-header">
            <div className="header-row">
              <Link href="/" className="brand">
                ChartSense
              </Link>
              {/* Primary menu: brand-left, nav-center, auth-right (LeetCode-style). */}
              <nav className="app-nav" aria-label="Primary">
                <Link href="/problems">Problems</Link>
                <Link href="/practice">Practice</Link>
                <Link href="/journal">Journal</Link>
                <Link href="/admin/curate">Admin</Link>
              </nav>
              <AuthStatus />
            </div>
            <p className="tagline">{TAGLINE}</p>
          </header>
          <main className="app-main">{children}</main>
        </div>
      </body>
    </html>
  );
}
