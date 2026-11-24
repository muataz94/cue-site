import type { Item } from './types';

export function visibleItems(items: readonly Item[]): Item[] {
  return items.filter((item) => !item.hidden);
}
