// lib/categories.ts
// Shared category catalog for the Problems page. This is the single source of
// truth for the set of practice categories, their display order, copy, and the
// route each card links to. Both the server page (which adds live counts) and
// the presentational card components import from here so the list can't drift.
//
// A category is either one of the pipeline `setupType`s or the synthetic
// 'mixed' bucket (a random draw across the whole library).

import type { SetupType } from '@/lib/challenge';

export type CategoryKey = SetupType | 'mixed';

/** Static metadata for a category card (no runtime count). */
export interface CategoryMeta {
  type: CategoryKey;
  title: string;
  description: string;
}

/** A fully-resolved card: metadata + live count + destination href. */
export interface CategoryCardData extends CategoryMeta {
  count: number;
  href: string;
}

// Display order on the Problems page. 'mixed' leads (the default drill), then
// the seven setup types grouped roughly trend -> structure -> turns.
export const CATEGORY_META: CategoryMeta[] = [
  {
    type: 'mixed',
    title: 'Mixed',
    description: 'A random draw from every category. Test your eye across all setups.',
  },
  {
    type: 'uptrend',
    title: 'Uptrend',
    description: 'Higher highs and higher lows. Read whether the trend extends or exhausts.',
  },
  {
    type: 'downtrend',
    title: 'Downtrend',
    description: 'Lower highs and lower lows. Judge if the selling runs on or buyers step in.',
  },
  {
    type: 'range',
    title: 'Range',
    description: 'Price bound between support and resistance. Does it hold the range or break?',
  },
  {
    type: 'breakout',
    title: 'Breakout',
    description: 'Price has pushed past a key level. Does the move follow through or fade?',
  },
  {
    type: 'failed_breakout',
    title: 'Failed breakout',
    description: 'A breakout that snapped back. Read whether the fakeout reverses hard or stalls.',
  },
  {
    type: 'reversal',
    title: 'Reversal',
    description: 'A potential turn after an extended move. Call whether the reversal sticks.',
  },
  {
    type: 'unclassified',
    title: 'Unclassified',
    description: "Mixed structure that doesn't fit a clean pattern. A pure read, no labels.",
  },
];

/** The route a category card links to. 'mixed' drills the whole library. */
export function categoryHref(type: CategoryKey): string {
  return type === 'mixed' ? '/practice' : `/practice?category=${type}`;
}
