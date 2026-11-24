import type { Category, Item } from '../lib/types';

export const CATEGORY_ORDER = [
  'ugc',
  'product',
  'portrait',
  'asmr',
  'wildlife',
  'other',
] as const satisfies readonly Category[];

function compareCodePoints(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}

function compareLatest(left: Item, right: Item): number {
  const leftTime = Date.parse(left.publishedAt);
  const rightTime = Date.parse(right.publishedAt);
  return rightTime - leftTime || compareCodePoints(left.id, right.id);
}

export function filterAndSort(
  items: Item[],
  opts: { category: Category | 'all'; sort: 'latest' | 'views' },
): Item[] {
  return items
    .filter((item) => !item.hidden && (opts.category === 'all' || item.category === opts.category))
    .sort((left, right) => {
      if (opts.sort === 'views') return right.views - left.views || compareLatest(left, right);
      return compareLatest(left, right);
    });
}
