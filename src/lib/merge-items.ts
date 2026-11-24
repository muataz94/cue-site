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

function publishedTime(item: Item): number | null {
  const value = Date.parse(item.publishedAt);
  return Number.isFinite(value) ? value : null;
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
  const oldestIncoming = incoming.reduce<number | null>((oldest, item) => {
    const time = publishedTime(item);
    if (time === null) return oldest;
    return oldest === null || time < oldest ? time : oldest;
  }, null);

  const result = existing.map((stored) => {
    const fresh = incomingById.get(stored.id);
    if (fresh !== undefined) {
      incomingById.delete(stored.id);
      return mergeExisting(stored, fresh);
    }

    const storedTime = publishedTime(stored);
    if (oldestIncoming !== null && storedTime !== null && storedTime >= oldestIncoming) {
      return { ...stored, hidden: true };
    }
    return { ...stored };
  });

  for (const fresh of incomingById.values()) result.push({ ...fresh });

  return result.sort((left, right) => {
    const leftTime = publishedTime(left) ?? Number.NEGATIVE_INFINITY;
    const rightTime = publishedTime(right) ?? Number.NEGATIVE_INFINITY;
    return rightTime - leftTime || compareCodePoints(left.id, right.id);
  });
}
