import './globals.css';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { TAGLINE } from '@/lib/constants';
import AuthStatus from '@/components/AuthStatus';
import HeaderNav from '@/components/HeaderNav';
import Logo from '@/components/Logo';
import PostHogProvider from '@/components/PostHogProvider';

export const metadata: Metadata = {
  title: 'ChartSense — train your eye, learn the odds',
  description: TAGLINE,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PostHogProvider>
        <div className="app-shell">
          {/* Primary menu: brand-left, nav-center, auth-right (LeetCode-style). */}
          <header className="app-header">
            <div className="header-row">
              <Link href="/" className="brand" aria-label="ChartSense home">
                <Logo height={22} color />
              </Link>
              <HeaderNav />
              <AuthStatus />
            </div>
          </header>
          <main className="app-main">{children}</main>
        </div>
        </PostHogProvider>
      </body>
    </html>
  );
}
