import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { pullCpExport, visibleCount } from '../scripts/cp-pull';
import { isUnpulledSeed, loadCpSite } from '../src/lib/cp/load';
import { EMPTY_CP_SITE, parseCpSite, serializeCpSite, type CpSite } from '../src/lib/cp/site-data';
import type { Category, Item } from '../src/lib/types';
import { visibleItems } from '../src/lib/visible-items';
import { richSite } from './fixtures/cp/build-site';
import { png } from './helpers/images';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
const temporaryRoots: string[] = [];
afterEach(() => {
  for (const directory of temporaryRoots.splice(0)) rmSync(directory, { recursive: true, force: true });
});

const repositoryRoot = new URL('../', import.meta.url);
const id = (n: number): string => `item${String(n).padStart(7, '0')}`;
const item = (n: number, over: Partial<Item> = {}): Item => ({
  id: id(n), title: `T${n}`, prompt: 'p', model: null, category: 'other', views: n,
  publishedAt: '2026-11-01T00:00:00Z', url: `https://www.youtube.com/watch?v=${id(n)}`,
  thumb: `https://i.ytimg.com/vi/${id(n)}/hqdefault.jpg`, hidden: false, ...over,
});
const deepFreeze = <T>(value: T): T => {
  if (value !== null && typeof value === 'object') {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
};
const cp = (over: { autoPublish?: boolean; prompts?: { id: string; category: Category | null }[] } = {}): CpSite => ({
  version: 1,
  youtube: { autoPublish: over.autoPublish ?? false },
  prompts: (over.prompts ?? []).map((prompt) => ({ ...prompt, rev: 1 })),
  skills: [],
  templates: [],
});
const ids = (items: readonly Item[]): string[] => items.map((entry) => entry.id);

describe('visibleItems(items, cp) gate rules (13i)', () => {
  const items = [item(1), item(2), item(3), item(4, { hidden: true })];

  it('hides an unapproved item and shows an approved one', () => {
    const site = cp({ prompts: [{ id: id(2), category: null }] });
    expect(ids(visibleItems(items, site))).toEqual([id(2)]);
  });

  it('shows every non-hidden item when autoPublish is on', () => {
    expect(ids(visibleItems(items, cp({ autoPublish: true })))).toEqual([id(1), id(2), id(3)]);
  });

  it('lets hidden always win, even for an approved id and under autoPublish', () => {
    const site = cp({ autoPublish: true, prompts: [{ id: id(4), category: 'asmr' }] });
    expect(ids(visibleItems(items, site))).not.toContain(id(4));
    expect(ids(visibleItems(items, cp({ prompts: [{ id: id(4), category: null }] })))).toEqual([]);
  });

  it('replaces the category with a non-null override, in a new object, and keeps the own category for null', () => {
    const frozen = deepFreeze([item(1, { category: 'ugc' }), item(2, { category: 'product' })]);
    const site = cp({ prompts: [{ id: id(1), category: 'asmr' }, { id: id(2), category: null }] });
    const shown = visibleItems(frozen, site);
    expect(shown.map((entry) => entry.category)).toEqual(['asmr', 'product']);
    expect(shown[0]).not.toBe(frozen[0]);
    expect(frozen[0]?.category).toBe('ugc');
  });

  it('applies the override under autoPublish too', () => {
    const shown = visibleItems([item(1, { category: 'ugc' }), item(2)], cp({ autoPublish: true, prompts: [{ id: id(1), category: 'wildlife' }] }));
    expect(shown.map((entry) => entry.category)).toEqual(['wildlife', 'other']);
  });

  it('never mutates its input and keeps the input order', () => {
    const frozen = deepFreeze([item(3), item(1), item(2)]);
    const before = JSON.stringify(frozen);
    const shown = visibleItems(frozen, cp({ autoPublish: true }));
    expect(ids(shown)).toEqual([id(3), id(1), id(2)]);
    expect(JSON.stringify(frozen)).toBe(before);
    expect(shown).not.toBe(frozen);
  });

  it('ignores ids in cp that are not in items', () => {
    const site = cp({ prompts: [{ id: 'zzzzzzzzzzz', category: 'asmr' }, { id: id(1), category: null }] });
    expect(ids(visibleItems(items, site))).toEqual([id(1)]);
  });

  it('keeps visibleItems(items) with no cp exactly as before', () => {
    expect(visibleItems(items)).toEqual(items.filter((entry) => !entry.hidden));
  });
});

describe('the seed guard (P1)', () => {
  const items = [item(1), item(2), item(3, { hidden: true })];

  it('recognises exactly the 13b seed', () => {
    expect(isUnpulledSeed(EMPTY_CP_SITE)).toBe(true);
    expect(isUnpulledSeed(cp())).toBe(true);
    expect(isUnpulledSeed(parseCpSite(readFileSync(new URL('data/cp/site.json', repositoryRoot), 'utf8')))).toBe(true);
  });

  it('turns the gate off for the seed: the result equals visibleItems(items)', () => {
    expect(visibleItems(items, EMPTY_CP_SITE)).toEqual(visibleItems(items));
    expect(visibleItems(items, cp())).toEqual(visibleItems(items));
    expect(ids(visibleItems(items, EMPTY_CP_SITE))).toEqual([id(1), id(2)]);
  });

  it('turns the gate on for any non-seed cp', () => {
    for (const site of [
      cp({ autoPublish: true }),
      cp({ prompts: [{ id: id(1), category: null }] }),
      { ...cp(), skills: richSite({ desktop: `${'a'.repeat(64)}.png`, phone: null }).skills },
      { ...cp(), templates: richSite({ desktop: `${'a'.repeat(64)}.png`, phone: null }).templates },
    ]) {
      expect(isUnpulledSeed(site)).toBe(false);
    }
    const noApprovals: CpSite = { ...cp(), skills: richSite({ desktop: `${'a'.repeat(64)}.png`, phone: null }).skills };
    expect(visibleItems(items, noApprovals)).toEqual([]);
  });

  it('loads the real data/cp/site.json once and it is the seed today', () => {
    const loaded = loadCpSite();
    expect(loaded).toEqual(EMPTY_CP_SITE);
    expect(serializeCpSite(loaded)).toBe(readFileSync(new URL('data/cp/site.json', repositoryRoot), 'utf8'));
    expect(loadCpSite()).toBe(loaded);
  });
});

describe('every importer passes cp (P6)', () => {
  const sourceRoot = new URL('src/', repositoryRoot);
  const walk = (directory: URL): URL[] =>
    readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(new URL(`${entry.name}/`, directory)) : [new URL(entry.name, directory)]);

  it('calls visibleItems( with two arguments in the three localized pages', () => {
    for (const path of ['pages/[lang]/index.astro', 'pages/[lang]/p/[slug].astro', 'pages/[lang]/c/[category].astro']) {
      const source = readFileSync(new URL(path, sourceRoot), 'utf8');
      expect(source, path).toMatch(/visibleItems\(\s*itemsData as Item\[\],\s*loadCpSite\(\)\s*\)/u);
      expect(source, path).toMatch(/import \{ loadCpSite \} from '[./]+\/lib\/cp\/load';/u);
    }
  });

  it('has no one-argument visibleItems( call anywhere under src/', () => {
    for (const file of walk(sourceRoot)) {
      const name = relative(sourceRoot.pathname, file.pathname).replaceAll('\\', '/');
      if (!/\.(?:astro|ts)$/u.test(name) || name === 'lib/visible-items.ts') continue;
      const source = readFileSync(file, 'utf8');
      expect(source, name).not.toMatch(/visibleItems\(\s*[^,()]*\)/u);
    }
  });
});

describe('count parity with the cp-pull counts guard (P1)', () => {
  const sha = createHash('sha256').update(png()).digest('hex');
  const media = { desktop: `${sha}.png`, phone: null };
  const base = richSite(media);

  type Fixture = [string, Item[], CpSite];
  const fixtures: Fixture[] = [
    ['autoPublish with items', [item(1), item(2)], { ...base, youtube: { autoPublish: true }, prompts: [] }],
    ['approved prompt ids only', [item(1), item(2)], { ...base, youtube: { autoPublish: false }, prompts: [{ id: id(2), category: null, rev: 1 }] }],
    ['an approved id that is not in items', [item(1), item(2)], { ...base, youtube: { autoPublish: false }, prompts: [{ id: 'zzzzzzzzzzz', category: null, rev: 1 }] }],
    ['nothing approved', [item(1), item(2)], { ...base, youtube: { autoPublish: false }, prompts: [] }],
    ['approved but hidden', [item(1), item(2, { hidden: true })], { ...base, youtube: { autoPublish: false }, prompts: [{ id: id(2), category: null, rev: 1 }] }],
    ['autoPublish but every item hidden', [item(1, { hidden: true })], { ...base, youtube: { autoPublish: true }, prompts: [] }],
  ];

  for (const [name, items, site] of fixtures) {
    it(`agrees on "${name}"`, async () => {
      const expected = visibleItems(items, site).length;
      expect(visibleCount(items, site)).toBe(expected);
      const root = mkdtempSync(join(tmpdir(), 'cue parity '));
      temporaryRoots.push(root);
      mkdirSync(join(root, 'data', 'cp'), { recursive: true });
      mkdirSync(join(root, 'public', 'media', 'cp'), { recursive: true });
      // The archive is what is visible today under the seed guard: every non-hidden item.
      writeFileSync(join(root, 'data', 'items.json'), `${JSON.stringify(items, null, 2)}\n`);
      writeFileSync(join(root, 'data', 'cp', 'site.json'), serializeCpSite(EMPTY_CP_SITE));
      const text = serializeCpSite(site);
      const fetchFn: typeof fetch = async (input) =>
        String(input).endsWith('site.json')
          ? new Response(text, { headers: { 'Content-Type': 'application/json; charset=utf-8' } })
          : new Response(new Uint8Array(png()), { headers: { 'Content-Type': 'image/png' } });
      const visibleToday = items.filter((entry) => !entry.hidden).length;
      const lines: string[] = [];
      const result = await pullCpExport({ fetchFn, root, log: (line) => lines.push(line) });
      const rejects = visibleToday > 0 && expected === 0;
      expect(result.status === 'rejected' && result.code === 'would_empty_site').toBe(rejects);
      if (!rejects) expect(result.status).toBe('changed');
    });
  }
});
