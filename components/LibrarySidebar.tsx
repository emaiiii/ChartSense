// components/LibrarySidebar.tsx
// Left rail for the practice library (Problems page). Two roles:
//   1. Browse — a compact, always-visible list of every category with its live
//      count, linking straight into that drill. Functional today.
//   2. Filters — Difficulty / Status scaffolding. Rendered disabled and tagged
//      "Soon"; these are the controls we'll wire up to filter the grid later.
//
// Presentational: the page passes the resolved categories in (same data the grid
// uses) so the rail and the cards can never drift.
//
// Client component so the Browse rail can fire the `category_selected` funnel
// event (Gate 2 left this step uninstrumented). The category KEY is not the
// hidden per-challenge setupType — it's the user's chosen drill category, so
// tagging it here does not violate the no-leak rule.

'use client';

import Link from 'next/link';
import { capture } from '@/lib/analytics';
import type { CategoryCardData } from '@/lib/categories';

const FILTER_GROUPS: { label: string; options: string[] }[] = [
  { label: 'Difficulty', options: ['Easy', 'Medium', 'Hard'] },
  { label: 'Status', options: ['Unattempted', 'Attempted', 'Mastered'] },
];

export default function LibrarySidebar({ categories }: { categories: CategoryCardData[] }) {
  return (
    <aside className="library-sidebar" aria-label="Library navigation">
      <div className="library-rail">
        <section className="rail-section">
          <p className="rail-heading">Browse</p>
          <ul className="rail-nav">
            {categories.map((card) => (
              <li key={card.type}>
                <Link
                  href={card.href}
                  className="rail-link"
                  onClick={() => capture('category_selected', { category: card.type, source: 'sidebar' })}
                >
                  <span className="rail-link-label">{card.title}</span>
                  <span className="rail-link-count">{card.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {FILTER_GROUPS.map((group) => (
          <section className="rail-section" key={group.label}>
            <p className="rail-heading">
              {group.label}
              <span className="rail-soon">Soon</span>
            </p>
            <div className="rail-chips">
              {group.options.map((opt) => (
                <button key={opt} type="button" className="rail-chip" disabled>
                  {opt}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </aside>
  );
}
