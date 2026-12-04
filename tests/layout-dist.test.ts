import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import itemsData from '../data/items.json';
import { LANGS, otherLang, t } from '../src/i18n';
import { loadCpSite } from '../src/lib/cp/load';
import { skillDetailRoutes, skillsIndexRoutes } from '../src/lib/cp/skill-routes';
import { presentCategories } from '../src/lib/routes';
import { slugFor } from '../src/lib/slug';
import { SOCIAL_LINKS } from '../src/lib/site';
import type { Item } from '../src/lib/types';
import { visibleItems } from '../src/lib/visible-items';
import baseline from './fixtures/cp/dist-baseline.json';
import { expectHtmlPolicy, isSiteMetadataLink } from './helpers/html-policy';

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
    const visible = visibleItems(itemsData as Item[], loadCpSite());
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

describe('prompt and category pages in the build', () => {
  const archive = itemsData as Item[];
  const visible = visibleItems(archive, loadCpSite());
  const hiddenIds = archive.filter(({ hidden }) => hidden).map(({ id }) => id);

  function folders(path: string): string[] {
    const directory = join(distRoot, path);
    if (!existsSync(directory)) return [];
    return readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  }

  it('emits exactly one prompt folder per visible item and one category folder per present category', () => {
    const slugs = visible.map(slugFor).sort();
    const categories = [...presentCategories(archive)].sort();
    for (const lang of LANGS) {
      expect(folders(`${lang}/p`), `${lang}/p`).toEqual(slugs);
      expect(folders(`${lang}/c`), `${lang}/c`).toEqual(categories);
      for (const slug of slugs) expect(existsSync(join(distRoot, lang, 'p', slug, 'index.html')), slug).toBe(true);
      for (const category of categories) expect(existsSync(join(distRoot, lang, 'c', category, 'index.html')), category).toBe(true);
    }
  });

  it('puts no hidden video ID into any dist file or folder path', () => {
    const paths = filesBelow(distRoot).map((path) => relative(distRoot, path).replaceAll('\\', '/'));
    for (const id of hiddenIds) {
      for (const path of paths) expect(path).not.toContain(id);
    }
  });

  it('resolves every same-origin link and fragment in every built page', () => {
    const pages = filesBelow(distRoot).filter((file) => extname(file) === '.html');
    expect(pages.length).toBeGreaterThan(0);
    for (const page of pages) {
      const source = readFileSync(page, 'utf8');
      const here = `/${relative(distRoot, page).replaceAll('\\', '/')}`;
      for (const match of source.matchAll(/<(?:a|link)\b[^>]*\bhref="([^"]+)"/giu)) {
        const href = match[1];
        if (!/^(?:\/(?!\/)|#)/u.test(href)) continue;
        const [beforeHash, fragment = ''] = href.split('#', 2);
        const pathname = beforeHash.split('?')[0];
        let file = here;
        if (pathname !== '') file = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
        const target = join(distRoot, file.replace(/^\//u, ''));
        expect(existsSync(target) && statSync(target).isFile(), `${here}: ${href}`).toBe(true);
        if (fragment !== '') {
          expect(readFileSync(target, 'utf8'), `${here}: ${href}`).toContain(`id="${fragment}"`);
        }
      }
    }
  });

  it('builds each prompt page with one ember copy button, English prompt text and the copy module', () => {
    for (const item of visible) {
      const slug = slugFor(item);
      for (const lang of LANGS) {
        const page = html(`${lang}/p/${slug}/index.html`);
        expect(page.match(/<h1\b/gu), slug).toHaveLength(1);
        expect(page.match(/\bbtn-ember\b/gu), slug).toHaveLength(1);
        expect(page).toMatch(/<pre\b(?=[^>]*\bid="prompt-full")(?=[^>]*\blang="en")(?=[^>]*\bdir="ltr")[^>]*>/u);
        const other = otherLang(lang);
        expect(page).toMatch(new RegExp(`<a\\b(?=[^>]*href="/${other}/p/${slug}/")(?=[^>]*hreflang="${other}")[^>]*>`, 'u'));
        const scripts = pageScripts(page);
        for (const marker of ['clipboard', 'selectAllChildren', 'data-copy-target', 'youtube-nocookie']) {
          expect(scripts, `${slug}: ${marker}`).toContain(marker);
        }
      }
    }
  });

  it('builds each category page without ember or copy code', () => {
    for (const category of presentCategories(archive)) {
      for (const lang of LANGS) {
        const page = html(`${lang}/c/${category}/index.html`);
        expect(page.match(/<h1\b/gu), category).toHaveLength(1);
        expect(page, category).not.toContain('btn-ember');
        const scripts = pageScripts(page);
        for (const marker of ['clipboard', 'selectAllChildren', 'data-copy-target']) expect(scripts, category).not.toContain(marker);
        const other = otherLang(lang);
        expect(page).toContain(`href="/${other}/c/${category}/"`);
      }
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
      // The only inline script is the JSON-LD data block (exact tag); the shared policy checks its content.
      expect(page).not.toMatch(/<script\b(?![^>]*\ssrc=)(?!\s+type="application\/ld\+json">)[^>]*>/iu);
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
      for (const match of page.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"[^>]*>/giu)) {
        if (isSiteMetadataLink(match[0])) continue;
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

describe('the Skills pages in the build (13m)', () => {
  const cp = loadCpSite();
  const built = (): string[] => filesBelow(distRoot)
    .map((path) => relative(distRoot, path).replaceAll('\\', '/'))
    .filter((path) => /^(?:en|ar)\/skills\/.*\.html$/u.test(path))
    .sort();

  it('builds exactly the routed Skills pages and nothing for unplaced or missing skills', () => {
    const expected = [
      ...skillsIndexRoutes(cp).flatMap((route) => [`${route.params.lang}/skills/index.html`, `${route.params.lang}/skills/stars/index.html`]),
      ...skillDetailRoutes(cp).map((route) => `${route.params.lang}/skills/${route.params.slug}/index.html`),
    ].sort();
    expect(built()).toEqual(expected);
  });

  it('keeps Skills pages indexable, frame free and to one ember on a detail page and none on a list', () => {
    for (const path of built()) {
      const page = html(path);
      expect(page, path).not.toMatch(/noindex/iu);
      expect(page, path).not.toMatch(/<(?:iframe|embed|object|frame)\b/iu);
      const embers = page.match(/\bbtn-ember\b/gu)?.length ?? 0;
      expect(embers, path).toBe(/^(?:en|ar)\/skills\/(?:stars\/)?index\.html$/u.test(path) ? 0 : 1);
    }
  });

  it.each(LANGS)('keeps the %s home page at one ember and adds a teaser only for placed skills', (lang) => {
    const page = html(`${lang}/index.html`);
    expect(page.match(/\bbtn-ember\b/gu)?.length ?? 0).toBe(1);
    expect(page.includes('skill-card')).toBe(cp.skills.some((entry) => entry.placeHome && (entry.language === 'en_ar' || entry.language === lang)));
  });
});

describe('the Templates pages leave the existing pages alone (13k)', () => {
  const normalize = (text: string): string => text.replace(/_astro\/[A-Za-z0-9._-]+/gu, '_astro/X');
  const pick = (page: string, pattern: RegExp): string => normalize(page.match(pattern)?.[0] ?? '');
  const pages: [string, 'en-home' | 'ar-home' | 'not-found'][] = [
    ['en/index.html', 'en-home'],
    ['ar/index.html', 'ar-home'],
    ['404.html', 'not-found'],
  ];

  it.each(pages)('keeps the head and header of %s identical to the step 0 build', (path, key) => {
    const page = html(path);
    expect(pick(page, /<head>[\s\S]*?<\/head>/u)).toBe(baseline[key].head);
    expect(pick(page, /<header class="site-header">[\s\S]*?<\/header>/u)).toBe(baseline[key].header);
  });

  it('lists no sitemap URL that was not built, and no alternate that points to a missing page', () => {
    const sitemap = html('sitemap-0.xml');
    const origin = new URL(sitemap.match(/<loc>([^<]+)<\/loc>/u)?.[1] ?? 'https://invalid.test/').origin;
    const toFile = (url: string): string => {
      expect(url.startsWith(`${origin}/`), url).toBe(true);
      const path = url.slice(origin.length);
      return join(distRoot, path.endsWith('/') ? `${path}index.html` : path);
    };
    const locations = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/gu)].map((match) => match[1]);
    const alternates = [...sitemap.matchAll(/<xhtml:link\b[^>]*\bhref="([^"]+)"/gu)].map((match) => match[1]);
    expect(locations.length).toBeGreaterThan(0);
    for (const url of [...locations, ...alternates]) expect(existsSync(toFile(url)), url).toBe(true);
  });

  it('builds a template page only with its screenshots in public/media/cp, and keeps those pages indexable', () => {
    const templatePages = filesBelow(distRoot).filter((path) => /[\/](?:en|ar)[\/]templates[\/].*\.html$/u.test(path));
    for (const path of templatePages) {
      const page = readFileSync(path, 'utf8');
      expect(page, path).not.toMatch(/noindex/iu);
      expect(page, path).not.toMatch(/<(?:iframe|embed|object|frame)\b/iu);
      for (const match of page.matchAll(/<img\b[^>]*\ssrc="(\/media\/cp\/[^"]+)"/gu)) {
        expect(match[1], path).toMatch(/^\/media\/cp\/[0-9a-f]{64}\.(?:webp|png|jpg)$/u);
        expect(existsSync(join(repositoryRoot, 'public', match[1].slice(1))), `${path}: ${match[1]}`).toBe(true);
      }
    }
  });
});
