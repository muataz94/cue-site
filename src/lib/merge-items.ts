import type { Item } from './types';

const editableFields = [
  'title',
  'prompt',
  'model',
  'category',
  'views',
  'hidden',
] as const satisfies readonly (keyof Item)[];

function compareCodePoints(left: string, right: string): number {
  if (left < right) return -1;
  return left > right ? 1 : 0;
}

function mergeExisting(existing: Item, incoming: Item): Item {
  const merged = { ...existing };
  for (const field of editableFields) {
    Object.assign(merged, { [field]: incoming[field] });
  }
  return merged;
}

export function mergeItems(
  existing: Item[],
  incoming: Item[],
  opts: { feedOk: boolean },
): Item[] {
  if (!opts.feedOk) return existing.map((item) => ({ ...item }));

  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const oldestIncoming = incoming.reduce<string | null>(
    (oldest, item) =>
      oldest === null || item.publishedAt < oldest ? item.publishedAt : oldest,
    null,
  );

  const result = existing.map((stored) => {
    const fresh = incomingById.get(stored.id);
    if (fresh !== undefined) {
      incomingById.delete(stored.id);
      return mergeExisting(stored, fresh);
    }

    if (oldestIncoming !== null && stored.publishedAt >= oldestIncoming) {
      return { ...stored, hidden: true };
    }
    return { ...stored };
  });

  for (const fresh of incomingById.values()) result.push({ ...fresh });

  return result.sort(
    (left, right) =>
      compareCodePoints(right.publishedAt, left.publishedAt) || compareCodePoints(left.id, right.id),
  );
}
