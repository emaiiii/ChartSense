// components/CategoryGrid.tsx
// Responsive grid of category cards for the Problems page. The page (a server
// component) computes live counts and passes the resolved cards in; this layer
// is purely presentational.
//
// Contract (imported by app/problems/page.tsx):
//   import CategoryGrid from '@/components/CategoryGrid';
//   <CategoryGrid categories={cards} />   // cards: CategoryCardData[]

import type { CategoryCardData } from '@/lib/categories';
import CategoryCard from '@/components/CategoryCard';

export default function CategoryGrid({ categories }: { categories: CategoryCardData[] }) {
  return (
    <div className="category-grid">
      {categories.map((card) => (
        <CategoryCard key={card.type} card={card} />
      ))}
    </div>
  );
}
