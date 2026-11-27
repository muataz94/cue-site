import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import itemsData from '../data/items.json';
import { siteUrl } from '../src/lib/site-url.mjs';
import type { Item } from '../src/lib/types';

// A full Astro build can be slow on Windows under load. This timeout applies only to the build hook.
const BUILD_TIMEOUT_MS = 120_000;

const repositoryRoot = resolve(import.meta.dirname, '..');
const distRoot = join(repositoryRoot, 'dist');
const site = siteUrl(process.env.SITE_URL);
const hiddenIds = (itemsData as Item[]).filter(({ hidden }) => hidden).map(({ id }) => id);

function filesBelow(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(path) : [path];
  });
}

function read(path: string): string {
  return readFileSync(join(distRoot, path), 'utf8');
}

// "/en/p/x/" -> true when dist/en/p/x/index.html exists.
function pageExists(pathname: string): boolean {
  if (!pathname.startsWith('/') || !pathname.endsWith('/')) return false;
  const file = join(distRoot, pathname.slice(1), 'index.html');
  return existsSync(file) && statSync(file).isFile();
}

function localPath(url: string): string {
  expect(url.startsWith(`${site}/`), url).toBe(true);
  return url.slice(site.length);
}

function languagePages(): string[] {
  return filesBelow(distRoot)
    .filter((file) => extname(file) === '.html')
    .map((file) => `/${relative(distRoot, file).replaceAll('\\', '/')}`)
    .filter((path) => /^\/(?:en|ar)\//u.test(path))
    .map((path) => path.replace(/index\.html$/u, ''))
    .sort();
}

beforeAll(() => {
  const astroCli = join(repositoryRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
  const args = [astroCli, 'build'];
  const build = spawnSync(process.execPath, args, { cwd: repositoryRoot, encoding: 'utf8' });
  const details = [
    'site build must succeed before SEO dist checks',
    `error: ${build.error?.message ?? 'none'}`,
    `stdout: ${build.stdout}`,
    `stderr: ${build.stderr}`,
  ].join('\n');
  expect(build.status, details).toBe(0);
}, BUILD_TIMEOUT_MS);

describe('robots.txt', () => {
  it('allows crawling and points at the sitemap index on the configured site', () => {
    expect(read('robots.txt')).toBe(`User-agent: *\nAllow: /\nSitemap: ${site}/sitemap-index.xml\n`);
  });
});

describe('sitemap', () => {
  const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1]);

  it('has an index that lists the sitemap file', () => {
    const index = read('sitemap-index.xml');
    expect(locs(index)).toEqual([`${site}/sitemap-0.xml`]);
    expect(existsSync(join(distRoot, 'sitemap-0.xml'))).toBe(true);
  });

  it('lists every language page exactly once, both languages, never the root redirect', () => {
    const xml = read('sitemap-0.xml');
    const paths = locs(xml).map(localPath);
    expect(paths).toContain('/en/');
    expect(paths).toContain('/ar/');
    expect(paths).not.toContain('/');
    expect(new Set(paths).size).toBe(paths.length);
    expect([...paths].sort()).toEqual(languagePages());
    for (const path of paths) expect(pageExists(path), path).toBe(true);
  });

  it('gives every entry English and Arabic alternates that exist', () => {
    const xml = read('sitemap-0.xml');
    const entries = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/gu)].map((match) => match[1]);
    expect(entries.length).toBeGreaterThanOrEqual(2);
    for (const entry of entries) {
      const alternates = [...entry.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/gu)].map(
        (match) => [match[1], localPath(match[2])] as const,
      );
      expect(alternates.map(([lang]) => lang).sort(), entry).toEqual(['ar', 'en']);
      for (const [lang, path] of alternates) {
        expect(path.startsWith(`/${lang}/`), path).toBe(true);
        expect(pageExists(path), path).toBe(true);
      }
    }
  });
});

describe('built head links', () => {
  it('gives every language page a canonical to itself and hreflang links that exist', () => {
    const pages = languagePages();
    expect(pages.length).toBeGreaterThanOrEqual(2);
    for (const path of pages) {
      const html = read(`${path.slice(1)}index.html`);
      const canonical = [...html.matchAll(/<link rel="canonical" href="([^"]+)"/gu)].map((match) => match[1]);
      expect(canonical, path).toEqual([`${site}${path}`]);
      const alternates = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/gu)];
      expect(alternates.map((match) => match[1]), path).toEqual(['en', 'ar', 'x-default']);
      const pair = path.replace(/^\/(?:en|ar)\//u, '/');
      expect(alternates.map((match) => localPath(match[2])), path).toEqual([`/en${pair}`, `/ar${pair}`, `/en${pair}`]);
      for (const match of alternates) expect(pageExists(localPath(match[2])), `${path}: ${match[2]}`).toBe(true);
      expect(html.match(/property="og:url" content="([^"]+)"/u)?.[1], path).toBe(`${site}${path}`);
      expect(html.match(/property="og:image" content="([^"]+)"/u)?.[1], path).toBe(`${site}/og-default.png`);
      const jsonLd = html.match(/<script type="application\/ld\+json">/gu)?.length ?? 0;
      expect(jsonLd, path).toBe(/^\/(?:en|ar)\/p\//u.test(path) ? 1 : 0);
    }
  });

  it('keeps the root redirect free of Open Graph, hreflang and JSON-LD', () => {
    const root = read('index.html');
    expect(root).not.toMatch(/og:|hreflang|application\/ld\+json|twitter:/u);
  });

  it('puts no hidden video ID into any built file', () => {
    for (const file of filesBelow(distRoot)) {
      if (['.png', '.woff2', '.svg'].includes(extname(file))) continue;
      const text = readFileSync(file, 'utf8');
      for (const id of hiddenIds) expect(text.includes(id), relative(distRoot, file)).toBe(false);
    }
  });
});

describe('Open Graph image', () => {
  it('ships a 1200x630 PNG under 100 KB', () => {
    const path = join(distRoot, 'og-default.png');
    expect(existsSync(path)).toBe(true);
    const bytes = readFileSync(path);
    expect(bytes.length).toBeLessThan(100 * 1024);
    expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(bytes.subarray(12, 16).toString('ascii')).toBe('IHDR');
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
  });
});
