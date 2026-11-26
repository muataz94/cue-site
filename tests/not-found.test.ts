import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import itemsData from '../data/items.json';
import type { Item } from '../src/lib/types';

const repositoryRoot = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const distRoot = join(repositoryRoot, 'dist');
const hiddenIds = (itemsData as Item[]).filter(({ hidden }) => hidden).map(({ id }) => id);

beforeAll(() => {
  const astroCli = join(repositoryRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
  const args = [astroCli, 'build'];
  const build = spawnSync(process.execPath, args, {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  const details = [
    'site build must succeed before 404 checks',
    `spawn: ${JSON.stringify([process.execPath, ...args])}`,
    `node: ${process.version}`,
    `error: ${build.error?.message ?? 'none'}`,
    `stdout: ${build.stdout}`,
    `stderr: ${build.stderr}`,
  ].join('\n');
  expect(build.status, details).toBe(0);
}, 60_000);

describe('bilingual not-found page', () => {
  it('builds one noindex page with both languages and one ember action', () => {
    const path = join(distRoot, '404.html');
    expect(existsSync(path)).toBe(true);
    const html = readFileSync(path, 'utf8');
    expect(html).toMatch(/<html\b(?=[^>]*\blang="en")[^>]*>/iu);
    expect(html).toMatch(/<section\b(?=[^>]*\blang="ar")(?=[^>]*\bdir="rtl")[^>]*>/iu);
    expect(html).toMatch(/<meta\b(?=[^>]*\bname="robots")(?=[^>]*\bcontent="noindex")[^>]*>/iu);
    expect(html).toContain('href="/en/"');
    expect(html).toContain('href="/ar/"');
    expect(html.match(/\bbtn-ember\b/gu)?.length ?? 0).toBe(1);
  });

  it('does not publish discovery or social metadata', () => {
    const html = readFileSync(join(distRoot, '404.html'), 'utf8');
    expect(html).not.toMatch(/rel="canonical"/iu);
    expect(html).not.toMatch(/hreflang=/iu);
    expect(html).not.toMatch(/(?:property|name)="og:/iu);
    expect(html).not.toMatch(/application\/ld\+json/iu);
  });

  it('contains no hidden item and is absent from the sitemap', () => {
    const html = readFileSync(join(distRoot, '404.html'), 'utf8');
    for (const id of hiddenIds) expect(html).not.toContain(id);
    const sitemap = readFileSync(join(distRoot, 'sitemap-0.xml'), 'utf8');
    expect(sitemap).not.toMatch(/\/404(?:\/|<)/u);
  });
});
