import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { visibleItems } from '../src/lib/visible-items';
import type { Item } from '../src/lib/types';

const repositoryRoot = resolve(import.meta.dirname, '..');
const itemsPath = join(repositoryRoot, 'data', 'items.json');
const itemKeys = [
  'id',
  'title',
  'prompt',
  'model',
  'category',
  'views',
  'publishedAt',
  'url',
  'thumb',
  'hidden',
];

function readItems(): Item[] {
  return JSON.parse(readFileSync(itemsPath, 'utf8')) as Item[];
}

function filesBelow(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(path) : [path];
  });
}

describe('hidden archive items', () => {
  it('contains only normalized public Item records with unique ids', () => {
    const items = readItems();

    expect(items.length).toBeGreaterThan(0);
    expect(new Set(items.map(({ id }) => id)).size).toBe(items.length);
    for (const item of items) {
      expect(Object.keys(item)).toEqual(itemKeys);
      expect(item.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(item.url).toBe(`https://www.youtube.com/watch?v=${item.id}`);
      expect(item.thumb).toBe(`https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`);
      expect(typeof item.hidden).toBe('boolean');
      if (item.prompt === '') expect(item.hidden).toBe(true);
    }
  });

  it('filters every hidden record before page use without mutating the archive', () => {
    const items = readItems();
    const before = JSON.stringify(items);

    expect(visibleItems(items)).toEqual(items.filter(({ hidden }) => !hidden));
    expect(JSON.stringify(items)).toBe(before);
  });

  it('drops hidden records and keeps visible ones in order', () => {
    const [first] = readItems();
    const sample = [
      { ...first, id: 'visible0001', hidden: false },
      { ...first, id: 'hidden00001', hidden: true },
      { ...first, id: 'visible0002', hidden: false },
    ];

    expect(visibleItems(sample).map(({ id }) => id)).toEqual(['visible0001', 'visible0002']);
  });

  it(
    'does not emit any hidden video ID into a page or other dist asset',
    () => {
      const astroCli = join(repositoryRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
      const build = spawnSync(process.execPath, [astroCli, 'build'], {
        cwd: repositoryRoot,
        encoding: 'utf8',
      });
      const buildDetails = [
        'site build must succeed before scanning dist',
        `spawn: ${JSON.stringify([process.execPath, astroCli, 'build'])}`,
        `node: ${process.version}`,
        `error: ${build.error?.message ?? 'none'}`,
        `stdout: ${build.stdout}`,
        `stderr: ${build.stderr}`,
      ].join('\n');
      expect(build.status, buildDetails).toBe(0);

      const generatedText = filesBelow(join(repositoryRoot, 'dist'))
        .map((path) => readFileSync(path, 'utf8'))
        .join('\n');
      for (const item of readItems().filter(({ hidden }) => hidden)) {
        expect(generatedText).not.toContain(item.id);
      }
    },
    30_000,
  );
});
