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
import { containerScriptNormalizer, expectHtmlPolicy, normalizeContainerScripts, PROJECT_ROOT, projectRootFrom } from './helpers/html-policy';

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
  // The container writes hoisted scripts as absolute filesystem paths under the checkout.
  // These tests must give the same result in any checkout, including the owner's
  // `E:/Cue Clips Website/cue-site`, so no expectation may depend on where this repo lives.
  const ownerRoot = 'E:/Cue Clips Website/cue-site';
  const sameOrNested = (a: string, b: string) => {
    const [x, y] = [a.toLowerCase(), b.toLowerCase()];
    return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
  };
  // A Windows-style root that is never this checkout (or inside it, or around it), compared
  // case-insensitively because Windows paths and drive letters are case-insensitive.
  const foreignRoot = ['D:/other checkout/cue-site', 'F:/another checkout/cue-site'].find((root) => !sameOrNested(root, PROJECT_ROOT)) ?? '';
  const scriptSrc = /(\ssrc=")[^"]*?(\/src\/[^"]*\.astro\?astro&type=script)/gu;
  // Moves every hoisted script in real container output under `root`, as if rendered there.
  const rehome = (html: string, root: string) => {
    const moved = html.replace(scriptSrc, `$1${root}$2`);
    expect(moved).toContain(`src="${root}/src/`);
    return moved;
  };

  it('picks a foreign root that differs from this checkout', () => {
    expect(foreignRoot).not.toBe('');
    expect(sameOrNested(foreignRoot, PROJECT_ROOT)).toBe(false);
    expect(foreignRoot.toLowerCase()).not.toBe(PROJECT_ROOT.toLowerCase());
  });

  it('renders hoisted scripts under this checkout, which the policy alone rejects', async () => {
    const html = await cases[0].html();
    // Drive-letter case may differ between Vite and import.meta.url on Windows.
    expect(html.toLowerCase()).toContain(`src="${PROJECT_ROOT}/src/components/backtotop.astro?astro&type=script&index=0&lang.ts"`.toLowerCase());
    expect(() => expectHtmlPolicy(html)).toThrow();
  });

  it('passes the policy on a foreign Windows-style root only after normalising with that root', async () => {
    const html = rehome(await cases[0].html(), foreignRoot);
    expect(html).toContain(`src="${foreignRoot}/src/components/BackToTop.astro?`);
    expect(() => expectHtmlPolicy(html)).toThrow();
    expect(() => expectHtmlPolicy(normalizeContainerScripts(html))).toThrow();
    const normalised = normalizeContainerScripts(html, foreignRoot);
    expect(normalised).not.toContain(foreignRoot);
    expect(() => expectHtmlPolicy(normalised)).not.toThrow();
  });

  it('derives the owner\'s Windows checkout root the way PROJECT_ROOT is derived', () => {
    const helperUrl = 'file:///E:/Cue%20Clips%20Website/cue-site/tests/helpers/html-policy.ts';
    expect(projectRootFrom(new URL('../..', helperUrl), { windows: true })).toBe(ownerRoot);
  });

  // Simulates the owner's PC: PROJECT_ROOT is `E:/Cue Clips Website/cue-site`, so the
  // default root must normalise scripts rendered there (any drive-letter case, raw or
  // URL-encoded spaces) and must still not normalise scripts from a foreign root.
  it.each([ownerRoot, 'e:/Cue Clips Website/cue-site', encodeURI(ownerRoot)])(
    'passes with the default root when the checkout itself is %s',
    async (rendered) => {
      const normalizeOnOwnerPc = containerScriptNormalizer(projectRootFrom(new URL('file:///E:/Cue%20Clips%20Website/cue-site/'), { windows: true }));
      const html = rehome(await cases[0].html(), rendered);
      expect(() => expectHtmlPolicy(html)).toThrow();
      const normalised = normalizeOnOwnerPc(html);
      expect(normalised).not.toContain(rendered);
      expect(() => expectHtmlPolicy(normalised)).not.toThrow();
      expect(() => expectHtmlPolicy(normalizeOnOwnerPc(rehome(html, foreignRoot)))).toThrow();
    },
  );

  it.each(cases.map((entry) => [entry.name, entry] as const))('%s passes the policy as if rendered on the owner\'s Windows checkout', async (_name, entry) => {
    const normalizeOnOwnerPc = containerScriptNormalizer(ownerRoot);
    const html = (await entry.html()).replace(scriptSrc, `$1${ownerRoot}$2`);
    expectHtmlPolicy(normalizeOnOwnerPc(html));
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
