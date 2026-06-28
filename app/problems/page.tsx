// app/problems/page.tsx
// The category picker — entry point into practice. Server component: it reads the
// library (server-only) to attach a live count to each category, then hands a
// plain CategoryCardData[] to the presentational CategoryGrid. No challenge data
// (future/outcome) crosses into the client here; only per-category counts do.

import type { Metadata } from 'next';
import CategoryGrid from '@/components/CategoryGrid';
import LibrarySidebar from '@/components/LibrarySidebar';
import TrackView from '@/components/TrackView';
import { CATEGORY_META, categoryHref, type CategoryCardData } from '@/lib/categories';
import { getCategoryCounts, getLibrary } from '@/lib/library';

export const metadata: Metadata = {
  title: 'Problems — ChartSense',
  description: 'Pick a setup type to drill, or take a mixed draw across the whole library.',
};

export default function ProblemsPage() {
  const counts = getCategoryCounts(getLibrary());

  const categories: CategoryCardData[] = CATEGORY_META.map((meta) => ({
    ...meta,
    count: meta.type === 'mixed' ? counts.total : counts[meta.type],
    href: categoryHref(meta.type),
  }));

  return (
    <div className="problems-page">
      <TrackView event="problems_viewed" />
      <div className="library-layout">
        <LibrarySidebar categories={categories} />

        <div className="library-main">
          <header className="problems-head">
            <p className="problems-eyebrow">Practice library</p>
            <h1 className="problems-title">Problems</h1>
            <p className="problems-sub">
              Pick a setup type to drill, or take a mixed draw across the whole library.
            </p>
          </header>

          <CategoryGrid categories={categories} />
        </div>
      </div>
    </div>
  );
}
