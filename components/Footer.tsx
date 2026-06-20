// components/Footer.tsx
// Landing-page footer that melts into the dark page background — no hard top
// rule or boxed surface, just a soft gradient fade. Brand, a few real nav
// links, and the educational disclaimer (sourced from lib/constants).

import Link from 'next/link';
import { DISCLAIMER } from '@/lib/constants';

export default function Footer() {
  return (
    <footer className="site-footer" aria-label="Site footer">
      <div className="site-footer-inner">
        <div className="site-footer-top">
          <div className="site-footer-brand">
            <span className="site-footer-mark" aria-hidden="true" />
            ChartSense
          </div>
          <nav className="site-footer-nav" aria-label="Footer">
            <Link href="/problems">Problems</Link>
            <Link href="/practice">Practice</Link>
            <Link href="/journal">Journal</Link>
          </nav>
        </div>
        <p className="site-footer-disclaimer">{DISCLAIMER}</p>
        <p className="site-footer-fine">Not financial advice · Past performance does not predict future results.</p>
      </div>
    </footer>
  );
}
