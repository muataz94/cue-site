import { LANGS, type Lang } from '../i18n';
import { CATEGORY_ORDER, filterAndSort } from '../scripts/library';
import { slugFor } from './slug';
import type { Category, Item } from './types';

// Pure route builders for the prompt and category pages. Each one filters hidden
// items itself (filterAndSort drops them), works on copies and never mutates input.

function latest(items: readonly Item[], category: Category | 'all' = 'all'): Item[] {
  return filterAndSort([...items], { category, sort: 'latest' });
}

export function presentCategories(items: readonly Item[]): Category[] {
  const visible = latest(items);
  return CATEGORY_ORDER.filter((category) => visible.some((item) => item.category === category));
}

export function relatedItems(item: Item, items: readonly Item[], limit = 4): Item[] {
  return latest(items, item.category)
    .filter((other) => other.id !== item.id)
    .slice(0, Math.max(0, limit));
}

export function promptRoutes(items: readonly Item[]): {
  params: { lang: Lang; slug: string };
  props: { lang: Lang; item: Item; related: Item[] };
}[] {
  const visible = latest(items);
  const seen = new Map<string, string>();
  for (const item of visible) {
    const key = slugFor(item).toLowerCase();
    const previous = seen.get(key);
    if (previous !== undefined) {
      throw new Error(`duplicate prompt slug (case-insensitive): ${previous}, ${item.id}`);
    }
    seen.set(key, item.id);
  }
  return LANGS.flatMap((lang) =>
    visible.map((item) => ({
      params: { lang, slug: slugFor(item) },
      props: { lang, item, related: relatedItems(item, visible) },
    })),
  );
}

export function categoryRoutes(items: readonly Item[]): {
  params: { lang: Lang; category: Category };
  props: { lang: Lang; category: Category; items: Item[]; categories: Category[] };
}[] {
  const categories = presentCategories(items);
  return LANGS.flatMap((lang) =>
    categories.map((category) => ({
      params: { lang, category },
      props: { lang, category, items: latest(items, category), categories: [...categories] },
    })),
  );
}
