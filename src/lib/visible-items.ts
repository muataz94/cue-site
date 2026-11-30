import { isUnpulledSeed } from './cp/load';
import type { CpSite } from './cp/site-data';
import type { Item } from './types';

// Without cp, or while cp is the unpulled 13b seed, an item is visible unless it is hidden.
// With a pulled cp, a non-hidden item is also visible only when auto-publish is on or its id is approved in cp.prompts.
// A non-null approved category replaces the item's own category in a new object. The input is never mutated.
export function visibleItems(items: readonly Item[], cp?: CpSite): Item[] {
  const shown = items.filter((item) => !item.hidden);
  if (cp === undefined || isUnpulledSeed(cp)) return shown;
  const approved = new Map(cp.prompts.map((prompt) => [prompt.id, prompt]));
  const result: Item[] = [];
  for (const item of shown) {
    const entry = approved.get(item.id);
    if (!cp.youtube.autoPublish && entry === undefined) continue;
    result.push(entry !== undefined && entry.category !== null ? { ...item, category: entry.category } : item);
  }
  return result;
}
