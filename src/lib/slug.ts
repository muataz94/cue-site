import type { Item } from './types';

export function slugFor(item: Item): string {
  const titlePart = item.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 60)
    .replace(/-+$/gu, '');
  return titlePart.length > 0 ? `${titlePart}-${item.id}` : item.id;
}
