import { describe, expect, it } from 'vitest';
import { LANGS } from '../src/i18n';
import { categoryPath, libraryPath } from '../src/lib/paths';
import { categoryRoutes, presentCategories, promptRoutes, relatedItems } from '../src/lib/routes';
import { slugFor } from '../src/lib/slug';
import type { Item } from '../src/lib/types';
import { CATEGORY_ORDER, filterAndSort } from '../src/scripts/library';
import fixture from './fixtures/items.sample.json';

const items = fixture as Item[];
const visible = filterAndSort([...items], { category: 'all', sort: 'latest' });
const hiddenIds = items.filter(({ hidden }) => hidden).map(({ id }) => id);
const slugPattern = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*-)?[A-Za-z0-9_-]{11}$/u;

function extra(overrides: Partial<Item>): Item {
  const id = overrides.id ?? 'extra000001';
  return {
    ...items[0],
    title: 'Extra item',
    prompt: 'Extra prompt.',
    url: `https://www.youtube.com/watch?v=${id}`,
    thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    hidden: false,
    ...overrides,
    id,
  };
}

function time(item: Item): number {
  return Date.parse(item.publishedAt);
}

describe('promptRoutes', () => {
  const routes = promptRoutes(items);

  it('builds one route per visible item per language, languages outer and latest first inner', () => {
    expect(routes).toHaveLength(visible.length * LANGS.length);
    const expected = LANGS.flatMap((lang) => visible.map((item) => ({ lang, id: item.id })));
    expect(routes.map(({ props }) => ({ lang: props.lang, id: props.item.id }))).toEqual(expected);
    for (const route of routes) {
      expect(route.params.lang).toBe(route.props.lang);
      expect(route.params.slug).toBe(slugFor(route.props.item));
      expect(route.params.slug).toMatch(slugPattern);
    }
  });

  it('gives unique slugs within each language', () => {
    for (const lang of LANGS) {
      const slugs = routes.filter((route) => route.params.lang === lang).map((route) => route.params.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });

  it('never carries a hidden item in params or props', () => {
    const serialized = JSON.stringify(routes);
    for (const id of hiddenIds) expect(serialized).not.toContain(id);
  });

  it('relates up to four other visible items of the same category, latest first', () => {
    for (const { props } of routes) {
      expect(props.related.length).toBeLessThanOrEqual(4);
      const expected = visible.filter((other) => other.category === props.item.category && other.id !== props.item.id);
      expect(props.related.map(({ id }) => id)).toEqual(expected.slice(0, 4).map(({ id }) => id));
      for (const [index, related] of props.related.entries()) {
        expect(related.hidden).toBe(false);
        expect(related.category).toBe(props.item.category);
        expect(related.id).not.toBe(props.item.id);
        if (index > 0) expect(time(props.related[index - 1])).toBeGreaterThanOrEqual(time(related));
      }
    }
  });

  it.each([
    ['empty input', []],
    ['only hidden input', items.filter(({ hidden }) => hidden)],
  ])('returns no route for %s', (_label, input) => {
    expect(promptRoutes(input)).toEqual([]);
  });

  it('does not mutate its input', () => {
    const input = [...items].reverse();
    const before = JSON.stringify(input);
    promptRoutes(input);
    expect(JSON.stringify(input)).toBe(before);
  });

  it('throws with both IDs and no title text when two slugs differ only in case', () => {
    const title = 'Secret colliding title';
    const input = [...items, extra({ id: 'aaaaaaaaaaA', title }), extra({ id: 'aaaaaaaaaaa', title })];
    let message = '';
    try {
      promptRoutes(input);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('duplicate prompt slug (case-insensitive)');
    expect(message).toContain('aaaaaaaaaaA');
    expect(message).toContain('aaaaaaaaaaa');
    expect(message).not.toMatch(/secret|colliding/iu);
  });

  it('ignores a case-only collision with a hidden item', () => {
    const title = 'Same title';
    const input = [extra({ id: 'bbbbbbbbbbB', title }), extra({ id: 'bbbbbbbbbbb', title, hidden: true })];
    expect(promptRoutes(input)).toHaveLength(LANGS.length);
  });
});

describe('relatedItems', () => {
  it('limits to four by default and accepts a smaller limit', () => {
    const ugc = Array.from({ length: 7 }, (_, index) =>
      extra({ id: `ugcextra00${index}`, category: 'ugc', publishedAt: `2026-03-0${index + 1}T00:00:00Z` }));
    expect(relatedItems(ugc[0], ugc).map(({ id }) => id)).toEqual(['ugcextra006', 'ugcextra005', 'ugcextra004', 'ugcextra003']);
    expect(relatedItems(ugc[0], ugc, 2)).toHaveLength(2);
  });

  it('returns nothing for an item that is alone in its category', () => {
    const wildlife = visible.find(({ category }) => category === 'wildlife');
    expect(wildlife).toBeDefined();
    expect(relatedItems(wildlife as Item, items)).toEqual([]);
  });
});

describe('categoryRoutes', () => {
  const routes = categoryRoutes(items);
  const present = CATEGORY_ORDER.filter((category) => visible.some((item) => item.category === category));

  it('builds the present categories in CATEGORY_ORDER for both languages, other included', () => {
    expect(present).toContain('other');
    expect(presentCategories(items)).toEqual(present);
    expect(routes.map(({ params }) => `${params.lang}/${params.category}`)).toEqual(
      LANGS.flatMap((lang) => present.map((category) => `${lang}/${category}`)),
    );
  });

  it('passes only that category, latest first, with no hidden item', () => {
    for (const { params, props } of routes) {
      expect(props.lang).toBe(params.lang);
      expect(props.category).toBe(params.category);
      expect(props.items.map(({ id }) => id)).toEqual(
        visible.filter((item) => item.category === params.category).map(({ id }) => id),
      );
      expect(props.categories).toEqual(present);
    }
    const serialized = JSON.stringify(routes);
    for (const id of hiddenIds) expect(serialized).not.toContain(id);
  });

  it('builds no route for a category whose only items are hidden', () => {
    const input = [
      ...items.filter(({ category }) => category !== 'wildlife'),
      extra({ id: 'hiddnwild01', category: 'wildlife', hidden: true }),
    ];
    expect(presentCategories(input)).not.toContain('wildlife');
    expect(categoryRoutes(input).some(({ params }) => params.category === 'wildlife')).toBe(false);
  });

  it.each([
    ['empty input', []],
    ['only hidden input', items.filter(({ hidden }) => hidden)],
  ])('returns no route for %s', (_label, input) => {
    expect(categoryRoutes(input)).toEqual([]);
    expect(presentCategories(input)).toEqual([]);
  });

  it('does not mutate its input', () => {
    const input = [...items].reverse();
    const before = JSON.stringify(input);
    categoryRoutes(input);
    presentCategories(input);
    relatedItems(input[0], input);
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe('category and library paths', () => {
  it('builds localized trailing-slash category paths and the library anchor', () => {
    expect(categoryPath('ar', 'ugc')).toBe('/ar/c/ugc/');
    expect(categoryPath('en', 'other')).toBe('/en/c/other/');
    expect(libraryPath('en')).toBe('/en/#library');
    expect(libraryPath('ar')).toBe('/ar/#library');
  });
});
