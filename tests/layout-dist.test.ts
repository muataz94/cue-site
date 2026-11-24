import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import itemsData from '../data/items.json';
import { t } from '../src/i18n';
import { SOCIAL_LINKS } from '../src/lib/site';
import type { Item } from '../src/lib/types';
import { visibleItems } from '../src/lib/visible-items';
import { expectHtmlPolicy } from './helpers/html-policy';

const repositoryRoot = resolve(import.meta.dirname, '..');
const distRoot = join(repositoryRoot, 'dist');

function filesBelow(directory: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(path) : [path];
  });
}

function html(path: string): string {
  return readFileSync(join(distRoot, path), 'utf8');
}

// The text of every module a page loads: its external <script src> files plus the
// same-folder chunks they import (Vite moves shared modules into their own chunk).
function pageScripts(page: string): string {
  const seen = new Set<string>();
  const queue = [...page.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/giu)].map((match) => match[1].replace(/^\//u, ''));
  const texts: string[] = [];
  while (queue.length > 0) {
    const path = queue.shift() as string;
    if (seen.has(path)) continue;
    seen.add(path);
    const source = readFileSync(join(distRoot, path), 'utf8');
    texts.push(source);
    for (const match of source.matchAll(/(?:\bimport\s*|\bfrom\s*)["'`]\.\/([^"'`]+\.js)["'`]/gu)) {
      queue.push(join(dirname(path), match[1]).replaceAll('\\', '/'));
    }
  }
  return texts.join('\n');
}

beforeAll(() => {
  const astroCli = join(repositoryRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
  const args = [astroCli, 'build'];
  const build = spawnSync(process.execPath, args, {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  const details = [
    'site build must succeed before layout dist checks',
    `spawn: ${JSON.stringify([process.execPath, ...args])}`,
    `node: ${process.version}`,
    `error: ${build.error?.message ?? 'none'}`,
    `stdout: ${build.stdout}`,
    `stderr: ${build.stderr}`,
  ].join('\n');
  expect(build.status, details).toBe(0);
}, 60_000);

describe('bilingual build output', () => {
  it('builds language and direction attributes for English and Arabic', () => {
    const en = html('en/index.html');
    const ar = html('ar/index.html');
    expect(en).toMatch(/<html\b(?=[^>]*\blang="en")(?=[^>]*\bdir="ltr")[^>]*>/iu);
    expect(ar).toMatch(/<html\b(?=[^>]*\blang="ar")(?=[^>]*\bdir="rtl")[^>]*>/iu);
  });

  it('redirects root to English without script', () => {
    const root = html('index.html');
    expect(root).toMatch(/(?:url=|href=")[^"']*\/en\//iu);
    expect(root).not.toMatch(/<script\b/iu);
  });

  it('links each locale to the other language', () => {
    expect(html('en/index.html')).toMatch(/<a\b(?=[^>]*href="\/ar\/")(?=[^>]*hreflang="ar")[^>]*>/iu);
    expect(html('ar/index.html')).toMatch(/<a\b(?=[^>]*href="\/en\/")(?=[^>]*hreflang="en")[^>]*>/iu);
  });

  it('renders selected interface copy only in the active language', () => {
    const en = html('en/index.html');
    const ar = html('ar/index.html');
    const keys = ['nav.library', 'a11y.skip', 'footer.toTop'] as const;
    for (const key of keys) {
      expect(en).toContain(t('en', key));
      expect(en).not.toContain(t('ar', key));
      expect(ar).toContain(t('ar', key));
      expect(ar).not.toContain(t('en', key));
    }
  });

  it.each(['en/index.html', 'ar/index.html'])('contains accessible shell landmarks in %s', (path) => {
    const page = html(path);
    expect(page).toMatch(/<main\b[^>]*\bid="main"/iu);
    expect(page).toMatch(/\bid="top"/iu);
    expect(page).toMatch(/<a\b[^>]*href="#main"/iu);
    expect(page).toMatch(/<a\b[^>]*href="#top"/iu);
    expect(page).toMatch(/<a\b(?=[^>]*class="[^"]*to-top)(?=[^>]*\bhidden(?:\s|>|=))[^>]*>/iu);
    const target = page.match(/<([a-z][a-z0-9-]*)\b[^>]*\bid="top"[^>]*>/iu);
    expect(target?.[1]).toBeDefined();
    expect(target?.[1]).not.toBe('header');
    expect(target?.[0]).toContain('class="top-target"');
    expect(page.indexOf(target?.[0] ?? 'missing')).toBeLessThan(page.indexOf('class="site-header"'));
    for (const link of SOCIAL_LINKS) expect(page).toContain(`href="${link.url}"`);
  });

  it.each(['en', 'ar'] as const)('lists every social account as a labelled footer icon link in %s', (lang) => {
    const page = html(`${lang}/index.html`);
    const footer = page.match(/<footer\b[\s\S]*?<\/footer>/iu)?.[0] ?? '';
    const anchors = [...footer.matchAll(/<a\b[^>]*class="[^"]*\bsocial-link\b[^"]*"[^>]*>/giu)].map((m) => m[0]);
    expect(anchors).toHaveLength(SOCIAL_LINKS.length);
    SOCIAL_LINKS.forEach((link, index) => {
      expect(anchors[index]).toContain(`href="${link.url}"`);
      expect(anchors[index]).toContain(`aria-label="${t(lang, link.labelKey)}"`);
    });
  });

  it.each(['en', 'ar'] as const)('renders the complete home structure and real-data state in %s', (lang) => {
    const page = html(`${lang}/index.html`);
    const visible = visibleItems(itemsData as Item[]);
    expect(page).toMatch(/\bid="library"/u);
    expect(page).toMatch(/\bid="faq"/u);
    expect(page.match(/<h1\b/gu)).toHaveLength(1);
    expect(page.match(/\bbtn-ember\b/gu)).toHaveLength(1);
    if (visible.length === 0) {
      expect(page).toContain(t(lang, 'library.empty'));
      expect(page).not.toMatch(/<li\b[^>]*class="[^"]*\bcard\b/iu);
    } else {
      expect(page.match(/<li\b[^>]*class="[^"]*\bcard\b/gu)).toHaveLength(visible.length);
    }
  });
});

describe('CSP-safe and self-contained output', () => {
  it('contains no inline style, inline event or inline script in HTML', () => {
    for (const path of filesBelow(distRoot).filter((file) => extname(file) === '.html')) {
      const page = readFileSync(path, 'utf8');
      expect(page).not.toMatch(/<style\b/iu);
      expect(page).not.toMatch(/\sstyle="/iu);
      expect(page).not.toMatch(/\son[a-z]+="/iu);
      expect(page).not.toMatch(/<script\b(?![^>]*\ssrc=)[^>]*>/iu);
    }
  });

  it('applies the shared media and absolute-link policy to every built page', () => {
    for (const path of filesBelow(distRoot).filter((file) => extname(file) === '.html')) {
      expectHtmlPolicy(readFileSync(path, 'utf8'));
    }
  });

  it('keeps linked build assets same-origin', () => {
    const files = filesBelow(distRoot);
    for (const path of files.filter((file) => extname(file) === '.html')) {
      const page = readFileSync(path, 'utf8');
      for (const match of page.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"/giu)) {
        expect(match[1]).toMatch(/^(?:\/(?!\/)|\.\.?\/)/u);
      }
    }
    for (const path of files.filter((file) => extname(file) === '.css')) {
      const css = readFileSync(path, 'utf8');
      for (const match of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/giu)) {
        expect(match[1]).toMatch(/^(?:\/(?!\/)|\.\.?\/)/u);
      }
    }
  });

  it('allows only the no-cookie YouTube origin in built JavaScript', () => {
    for (const path of filesBelow(distRoot).filter((file) => extname(file) === '.js')) {
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(/https?:\/\/[^`'"\s)]+/gu)) {
        expect(new URL(match[0]).origin, path).toBe('https://www.youtube-nocookie.com');
      }
      expect(source, path).not.toMatch(/[`'"]\/\/[A-Za-z0-9.-]+/u);
    }
  });

  it.each(['en/index.html', 'ar/index.html'])('ships external home and back-to-top modules in %s', (path) => {
    const page = html(path);
    const sources = [...page.matchAll(/<script\b[^>]*\bsrc="([^"]+)"[^>]*>/giu)].map((match) => match[1]);
    expect(sources.length).toBeGreaterThanOrEqual(2);
    const scripts = pageScripts(page);
    for (const marker of ['to-top', 'requestAnimationFrame', 'scroll', 'resize', 'data-library', 'data-hero-demo', 'youtube-nocookie']) {
      expect(scripts, marker).toContain(marker);
    }
  });

  it('ships four fonts without banned copy, external font hosts or source maps', () => {
    const files = filesBelow(distRoot);
    const text = files
      .filter((path) => ['.html', '.css', '.js'].includes(extname(path)))
      .map((path) => readFileSync(path, 'utf8'))
      .join('\n');
    expect(text).not.toMatch(/most used|most copied|fonts\.googleapis|fonts\.gstatic/iu);
    expect(files.filter((path) => extname(path) === '.woff2')).toHaveLength(4);
    expect(files.filter((path) => extname(path) === '.map')).toHaveLength(0);
  });
});
