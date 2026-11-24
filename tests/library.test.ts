import { describe, expect, it } from 'vitest';
import { CATEGORY_ORDER, filterAndSort } from '../src/scripts/library';
import type { Category, Item } from '../src/lib/types';

function item(overrides: Partial<Item> & Pick<Item, 'id'>): Item {
  return {
    id: overrides.id,
    title: overrides.title ?? overrides.id,
    prompt: overrides.prompt ?? 'Prompt text',
    model: overrides.model ?? null,
    category: overrides.category ?? 'ugc',
    views: overrides.views ?? 0,
    publishedAt: overrides.publishedAt ?? '2026-01-01T00:00:00Z',
    url: overrides.url ?? `https://www.youtube.com/watch?v=${overrides.id}`,
    thumb: overrides.thumb ?? `https://i.ytimg.com/vi/${overrides.id}/hqdefault.jpg`,
    hidden: overrides.hidden ?? false,
  };
}

describe('filterAndSort', () => {
  const items = [
    item({ id: 'other000001', category: 'other', views: 20, publishedAt: '2026-01-03T00:00:00Z' }),
    item({ id: 'ugcitem0001', category: 'ugc', views: 40, publishedAt: '2026-01-02T00:00:00Z' }),
    item({ id: 'proditem001', category: 'product', views: 40, publishedAt: '2026-01-01T00:00:00Z' }),
    item({ id: 'hidden00001', category: 'ugc', views: 999, publishedAt: '2026-01-04T00:00:00Z', hidden: true }),
  ];

  it('publishes the fixed category order', () => {
    expect(CATEGORY_ORDER).toEqual(['ugc', 'product', 'portrait', 'asmr', 'wildlife', 'other']);
  });

  it('returns every non-hidden category, including other, for all', () => {
    expect(filterAndSort(items, { category: 'all', sort: 'latest' }).map(({ id }) => id)).toEqual([
      'other000001',
      'ugcitem0001',
      'proditem001',
    ]);
  });

  it('returns only the selected category and never hidden items', () => {
    expect(filterAndSort(items, { category: 'ugc', sort: 'latest' }).map(({ id }) => id)).toEqual([
      'ugcitem0001',
    ]);
  });

  it('sorts views descending, then by latest instant, then ID code point', () => {
    const tied = [
      item({ id: 'zeta0000001', views: 50, publishedAt: '2026-01-01T00:00:00Z' }),
      item({ id: 'beta0000001', views: 50, publishedAt: '2026-01-02T00:00:00Z' }),
      item({ id: 'Alpha000001', views: 50, publishedAt: '2026-01-02T00:00:00Z' }),
      item({ id: 'most0000001', views: 51, publishedAt: '2025-01-01T00:00:00Z' }),
    ];
    expect(filterAndSort(tied, { category: 'all', sort: 'views' }).map(({ id }) => id)).toEqual([
      'most0000001',
      'Alpha000001',
      'beta0000001',
      'zeta0000001',
    ]);
  });

  it('compares published instants rather than timestamp text', () => {
    const equivalent = [
      item({ id: 'beta0000001', publishedAt: '2026-01-02T03:00:00+03:00' }),
      item({ id: 'Alpha000001', publishedAt: '2026-01-02T00:00:00Z' }),
      item({ id: 'newer000001', publishedAt: '2026-01-02T00:00:01Z' }),
    ];
    expect(filterAndSort(equivalent, { category: 'all', sort: 'latest' }).map(({ id }) => id)).toEqual([
      'newer000001',
      'Alpha000001',
      'beta0000001',
    ]);
  });

  it('breaks ties by ID code point, not by locale order', () => {
    const tied = [
      item({ id: 'alpha000001', views: 5 }),
      item({ id: 'Zeta0000001', views: 5 }),
    ];
    for (const sort of ['latest', 'views'] as const) {
      expect(filterAndSort(tied, { category: 'all', sort }).map(({ id }) => id)).toEqual(['Zeta0000001', 'alpha000001']);
    }
  });

  it('leaves an input array untouched when its order differs from every sort', () => {
    const input = [
      item({ id: 'mid00000001', views: 50, publishedAt: '2026-01-02T00:00:00Z' }),
      item({ id: 'high0000001', views: 90, publishedAt: '2026-01-01T00:00:00Z' }),
      item({ id: 'low00000001', views: 10, publishedAt: '2026-01-03T00:00:00Z' }),
    ];
    const before = input.map(({ id }) => id);
    filterAndSort(input, { category: 'all', sort: 'views' });
    filterAndSort(input, { category: 'all', sort: 'latest' });
    expect(input.map(({ id }) => id)).toEqual(before);
  });

  it('returns an empty new array for empty input', () => {
    const input: Item[] = [];
    const result = filterAndSort(input, { category: 'all', sort: 'latest' });
    expect(result).toEqual([]);
    expect(result).not.toBe(input);
  });

  it('returns an empty new array for hidden-only input', () => {
    const input = [item({ id: 'hidden00001', hidden: true })];
    const result = filterAndSort(input, { category: 'all', sort: 'latest' });
    expect(result).toEqual([]);
    expect(result).not.toBe(input);
  });

  it('does not mutate the input array or its objects', () => {
    const input = items.map((entry) => ({ ...entry }));
    const before = JSON.stringify(input);
    const result = filterAndSort(input, { category: 'all', sort: 'views' });
    expect(JSON.stringify(input)).toBe(before);
    expect(result).not.toBe(input);
    for (const entry of input.filter(({ hidden }) => !hidden)) {
      expect(result.find(({ id }) => id === entry.id)).toBe(entry);
    }
  });

  it('accepts every Category value', () => {
    for (const category of CATEGORY_ORDER as readonly Category[]) {
      expect(() => filterAndSort(items, { category, sort: 'latest' })).not.toThrow();
    }
  });
});
