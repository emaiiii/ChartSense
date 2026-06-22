'use client';

// Primary header navigation. Split out as a client component so it can mark the
// active route (usePathname) — the rest of the header stays in the server layout.
// Visual language matches the trading-terminal aesthetic: display face, an accent
// underline that grows in on the active/hovered link.

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/daily', label: 'Daily' },
  { href: '/problems', label: 'Problems' },
  { href: '/practice', label: 'Practice' },
  { href: '/journal', label: 'Journal' },
  { href: '/admin/curate', label: 'Admin' },
];

export default function HeaderNav() {
  const pathname = usePathname();

  return (
    <nav className="app-nav" aria-label="Primary">
      {LINKS.map(({ href, label }) => {
        // Active when on the route or any nested path beneath it.
        const active = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            className={`app-nav-link${active ? ' is-active' : ''}`}
            aria-current={active ? 'page' : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
