import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import HomePage from '../src/pages/[lang]/index.astro';
import PromptPage from '../src/pages/[lang]/p/[slug].astro';
import CategoryPage from '../src/pages/[lang]/c/[category].astro';
import { LANGS, t, type Lang } from '../src/i18n';
import { categoryPath, promptPath } from '../src/lib/paths';
import { categoryRoutes, promptRoutes } from '../src/lib/routes';
import { metaText } from '../src/lib/seo';
import { siteUrl } from '../src/lib/site-url.mjs';
import { slugFor } from '../src/lib/slug';
import type { Item } from '../src/lib/types';
import fixture from './fixtures/items.sample.json';
import { expectHtmlPolicy, normalizeContainerScripts, PROJECT_ROOT } from './helpers/html-policy';

const site = siteUrl(process.env.SITE_URL);
const items = fixture as Item[];
const hiddenIds = items.filter(({ hidden }) => hidden).map(({ id }) => id);
let container: Awaited<ReturnType<typeof AstroContainer.create>>;

beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site, trailingSlash: 'always' } });
});

function decode(text: string): string {
  return text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');
}

function headOf(html: string): string {
  const match = html.match(/<head>([\s\S]*?)<\/head>/u);
  expect(match).not.toBeNull();
  return match?.[1] ?? '';
}

function tags(html: string, name: string): string[] {
  return [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gu'))].map((match) => match[0]);
}

function attr(tag: string, name: string): string | undefined {
  const value = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'u'))?.[1];
  return value === undefined ? undefined : decode(value);
}

function metaValues(html: string, key: string): string[] {
  return tags(html, 'meta')
    .filter((tag) => attr(tag, 'property') === key || attr(tag, 'name') === key)
    .map((tag) => attr(tag, 'content') ?? '');
}

function jsonLdBlocks(html: string): string[] {
  return [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gu)].map((match) => match[1]);
}

type Case = { name: string; lang: Lang; path: string; title: string; description: string; item?: Item; html: () => Promise<string> };

const cases: Case[] = [];
for (const lang of LANGS) {
  cases.push({
    name: `home ${lang}`,
    lang,
    path: `/${lang}/`,
    title: t(lang, 'home.title'),
    description: t(lang, 'home.description'),
    html: () => container.renderToString(HomePage, { params: { lang } }),
  });
}
for (const route of promptRoutes(items)) {
  const { lang, item, related } = route.props;
  cases.push({
    name: `prompt ${lang} ${item.id}`,
    lang,
    path: promptPath(lang, slugFor(item)),
    title: `${item.title} | ${t(lang, 'brand.name')}`,
    description: t(lang, 'prompt.description'),
    item,
    html: () => container.renderToString(PromptPage, { params: route.params, props: { item, related } }),
  });
}
for (const route of categoryRoutes(items)) {
  const { lang, category } = route.props;
  cases.push({
    name: `category ${lang} ${category}`,
    lang,
    path: categoryPath(lang, category),
    title: `${t(lang, `category.${category}`)} | ${t(lang, 'brand.name')}`,
    description: t(lang, 'categoryPage.description'),
    html: () => container.renderToString(CategoryPage, { params: route.params, props: route.props }),
  });
}

const builtPaths = new Set(cases.map(({ path }) => path));

describe('container hoisted scripts', () => {
  // The container writes hoisted scripts as absolute filesystem paths; reproduce the
  // owner's Windows checkout (drive letter, spaces) from real container output.
  const windowsRoot = 'E:/Cue Clips Website/cue-site';

  it('renders hoisted scripts under this checkout, which the policy alone rejects', async () => {
    const html = await cases[0].html();
    // Drive-letter case may differ between Vite and import.meta.url on Windows.
    expect(html.toLowerCase()).toContain(`src="${PROJECT_ROOT}/src/components/backtotop.astro?astro&type=script&index=0&lang.ts"`.toLowerCase());
    expect(() => expectHtmlPolicy(html)).toThrow();
  });

  it('passes the policy on a Windows-style root only after normalising', async () => {
    const html = (await cases[0].html()).replace(/(\ssrc=")[^"]*?(\/src\/[^"]*\.astro\?astro&type=script)/gu, `$1${windowsRoot}$2`);
    expect(html).toContain(`src="${windowsRoot}/src/components/BackToTop.astro?`);
    expect(() => expectHtmlPolicy(html)).toThrow();
    expect(() => expectHtmlPolicy(normalizeContainerScripts(html))).toThrow();
    const normalised = normalizeContainerScripts(html, windowsRoot);
    expect(normalised).not.toContain(windowsRoot);
    expect(() => expectHtmlPolicy(normalised)).not.toThrow();
  });

  it('still rejects an external or protocol-relative script added to a page', async () => {
    const html = await cases[0].html();
    for (const src of ['//evil.example/x.js', 'https://evil.example/x.js']) {
      const tampered = html.replace('</head>', `<script type="module" src="${src}"></script></head>`);
      expect(() => expectHtmlPolicy(normalizeContainerScripts(tampered))).toThrow();
    }
  });
});

describe('page head metadata', () => {
  it('covers home, prompt and category pages in both languages', () => {
    expect(cases.filter(({ name }) => name.startsWith('home'))).toHaveLength(2);
    expect(cases.filter(({ name }) => name.startsWith('prompt')).length).toBeGreaterThan(2);
    expect(cases.filter(({ name }) => name.startsWith('category')).length).toBeGreaterThan(2);
  });

  it.each(cases.map((entry) => [entry.name, entry] as const))('%s', async (_name, entry) => {
    const html = await entry.html();
    expectHtmlPolicy(normalizeContainerScripts(html));
    const head = headOf(html);
    const canonicalUrl = `${site}${entry.path}`;
    const otherPath = entry.path.replace(/^\/(en|ar)\//u, entry.lang === 'en' ? '/ar/' : '/en/');
    const enPath = entry.lang === 'en' ? entry.path : otherPath;
    const arPath = entry.lang === 'ar' ? entry.path : otherPath;

    // All metadata sits in the head.
    for (const pattern of [/rel="canonical"/gu, /hreflang="x-default"/gu, /property="og:/gu, /name="twitter:/gu, /application\/ld\+json/gu]) {
      expect(html.match(pattern)?.length ?? 0).toBe(head.match(pattern)?.length ?? 0);
    }

    const canonical = tags(head, 'link').filter((tag) => attr(tag, 'rel') === 'canonical');
    expect(canonical).toHaveLength(1);
    expect(attr(canonical[0], 'href')).toBe(canonicalUrl);

    const alternates = tags(head, 'link').filter((tag) => attr(tag, 'rel') === 'alternate');
    expect(alternates).toHaveLength(3);
    const byLang = Object.fromEntries(alternates.map((tag) => [attr(tag, 'hreflang'), attr(tag, 'href')]));
    expect(byLang).toEqual({
      en: `${site}${enPath}`,
      ar: `${site}${arPath}`,
      'x-default': `${site}${enPath}`,
    });
    for (const href of Object.values(byLang)) {
      expect(href?.startsWith(`${site}/`)).toBe(true);
      expect(builtPaths.has((href ?? '').slice(site.length))).toBe(true);
    }

    expect(head.match(/<title>/gu)).toHaveLength(1);
    expect(decode(head.match(/<title>([\s\S]*?)<\/title>/u)?.[1] ?? '')).toBe(entry.title);
    expect(metaValues(head, 'description')).toEqual([entry.description]);

    expect(metaValues(head, 'og:type')).toEqual(['website']);
    expect(metaValues(head, 'og:site_name')).toEqual([t(entry.lang, 'brand.name')]);
    expect(metaValues(head, 'og:title')).toEqual([metaText(entry.title)]);
    expect(metaValues(head, 'og:description')).toEqual([entry.description]);
    expect(metaValues(head, 'og:url')).toEqual([canonicalUrl]);
    expect(metaValues(head, 'og:locale')).toEqual([entry.lang === 'en' ? 'en_US' : 'ar_AR']);
    expect(metaValues(head, 'og:locale:alternate')).toEqual([entry.lang === 'en' ? 'ar_AR' : 'en_US']);
    const image = metaValues(head, 'og:image');
    expect(image).toHaveLength(1);
    expect(new URL(image[0]).origin).toBe(site);
    expect(new URL(image[0]).pathname).toBe('/og-default.png');
    expect(image[0]).toBe(`${site}/og-default.png`);
    expect(metaValues(head, 'og:image:width')).toEqual(['1200']);
    expect(metaValues(head, 'og:image:height')).toEqual(['630']);
    expect(metaValues(head, 'og:image:alt')).toEqual([t(entry.lang, 'og.imageAlt')]);
    expect(metaValues(head, 'twitter:card')).toEqual(['summary_large_image']);
    expect(head).not.toMatch(/twitter:(?:site|creator)/u);

    // Astro does not escape < inside attributes, so feed text must never put one there.
    expect(html).not.toMatch(/="[^"]*</u);

    const blocks = jsonLdBlocks(html);
    if (entry.item === undefined) {
      expect(blocks).toHaveLength(0);
    } else {
      const item = entry.item;
      expect(blocks).toHaveLength(1);
      expect(blocks[0]).not.toContain('<');
      const data = JSON.parse(blocks[0]);
      expect(data['@type']).toBe('VideoObject');
      expect(data.url).toBe(canonicalUrl);
      expect(data.description).toBe(item.prompt);
      expect(data.name).toBe(item.title);
      expect(head).toMatch(/<script type="application\/ld\+json">/u);
      for (const tag of [...tags(head, 'meta'), ...tags(head, 'link')]) {
        expect(decode(tag)).not.toContain(item.prompt);
      }
    }
    for (const id of hiddenIds) expect(html).not.toContain(id);
  });
});
