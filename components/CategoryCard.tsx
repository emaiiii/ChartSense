'use client';

// components/CategoryCard.tsx
// One category tile on the Problems page. Renders a single CategoryCardData as a
// navigable card (Link -> /practice[?category=...]) with a per-pattern glyph,
// copy, and the count of available charts. Hover/focus motion lives in
// globals.css (.category-card). Client component so picking a card can record a
// `category_selected` funnel event (the user's own selection — not a leak).

import Link from 'next/link';
import type { CategoryCardData } from '@/lib/categories';
import PatternGlyph from '@/components/visuals/PatternGlyph';
import { capture } from '@/lib/analytics';

export default function CategoryCard({ card }: { card: CategoryCardData }) {
  return (
    <Link
      href={card.href}
      className="category-card"
      data-type={card.type}
      onClick={() => capture('category_selected', { category: card.type })}
    >
      <span className="category-card-glow" aria-hidden="true" />
      <div className="category-card-visual">
        <PatternGlyph type={card.type} />
      </div>
      <div className="category-card-body">
        <div className="category-card-head">
          <h3 className="category-card-title">{card.title}</h3>
          <span className="category-card-count">{card.count} charts</span>
        </div>
        <p className="category-card-desc">{card.description}</p>
        <span className="category-card-cta" aria-hidden="true">
          Start drill <span className="category-card-arrow">→</span>
        </span>
      </div>
    </Link>
  );
}
