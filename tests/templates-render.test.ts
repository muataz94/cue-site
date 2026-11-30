import { readFileSync } from 'node:fs';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import Library from '../src/components/Library.astro';
import TemplateCard from '../src/components/TemplateCard.astro';
import { t, type Lang } from '../src/i18n';
import {
  categoryPageRoutes,
  detailRoutes,
  formatBytes,
  indexRoutes,
  templateDetailPath,
  templatesIndexPath,
} from '../src/lib/cp/template-routes';
import type { CpSite, CpTemplate } from '../src/lib/cp/site-data';
import type { Item } from '../src/lib/types';
import { siteUrl } from '../src/lib/site-url.mjs';
import CategoryPage from '../src/pages/[lang]/templates/c/[category].astro';
import DetailPage from '../src/pages/[lang]/templates/[slug].astro';
import IndexPage from '../src/pages/[lang]/templates/index.astro';
import fixture from './fixtures/items.sample.json';
import { AR_DESC, AR_NAME, richSite, template } from './fixtures/cp/build-site';

const items = fixture as Item[];
const DESKTOP = `${'a'.repeat(64)}.png`;
const PHONE = `${'b'.repeat(64)}.jpg`;
const SCRIPT = '<script>alert(1)</script>';
const IMG = '<img src=x onerror=alert(1)>';
const BIDI = '\u202E';
const REL = 'rel="noopener noreferrer nofollow ugc"';

let container: Awaited<ReturnType<typeof AstroContainer.create>>;
beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: siteUrl(process.env.SITE_URL), trailingSlash: 'always' } });
});

const site = (templates: CpTemplate[]): CpSite => ({ ...richSite({ desktop: DESKTOP, phone: null }), templates });
const tpl = (slug: string, over: Partial<CpTemplate> = {}): CpTemplate =>
  template(`tp_${slug.toUpperCase().replace(/[^0-9A-HJKMNP-TV-Z]/g, 'A').padEnd(26, 'A').slice(0, 26)}`, slug, { desktop: DESKTOP, phone: PHONE, width: 1280, height: 800 }, over);

const render = (component: Parameters<typeof container.renderToString>[0], options: Parameters<typeof container.renderToString>[1]) =>
  container.renderToString(component, options);
const request = (path: string): Request => new Request(`https://example.test${path}`);

async function detail(cp: CpSite, lang: Lang, slug: string, path = templateDetailPath(lang, slug)): Promise<string> {
  const route = detailRoutes(cp).find((entry) => entry.params.lang === lang && entry.params.slug === slug);
  if (route === undefined) throw new Error(`no detail route ${lang}/${slug}`);
  return render(DetailPage, { params: route.params, props: route.props, request: request(path) });
}
const anchorWith = (html: string, href: string): string => {
  const tag = [...html.matchAll(/<a\b[^>]*>/gu)].map((match) => match[0]).find((candidate) => candidate.includes(`href="${href}"`));
  expect(tag, href).toBeDefined();
  return tag ?? '';
};

describe.each(['en', 'ar'] as const)('the template detail page in %s', (lang: Lang) => {
  const entry = tpl('landing-one', { nameEn: 'Landing one', descEn: 'A landing page.', tags: ['landing', 'clean'], downloadBytes: 1500 });
  const cp = site([entry]);

  it('renders one ember download link, a safe preview link, no frames and text only', async () => {
    const html = await detail(cp, lang, 'landing-one');
    expect(html.match(/\bbtn-ember\b/gu)).toHaveLength(1);
    expect(html).not.toMatch(/<(?:iframe|embed|object|frame|frameset)\b/iu);
    const preview = anchorWith(html, entry.previewUrl);
    expect(preview).toContain(REL);
    expect(preview).toContain('target="_blank"');
    expect(preview).not.toContain('btn-ember');
    const download = anchorWith(html, entry.downloadUrl);
    expect(download).toContain('btn-ember');
    expect(download).toContain(REL);
    expect(download).toContain('target="_blank"');
    expect(html).toContain(t(lang, 'templates.preview'));
    expect(html).toContain(t(lang, 'templates.download'));
    expect(html).toContain(formatBytes(1500, lang));
    expect(html.match(/<h1\b/gu)).toHaveLength(1);
  });

  it('shows the category, licence, tags and both screenshots with lazy loading and a built alt', async () => {
    const html = await detail(cp, lang, 'landing-one');
    expect(html).toContain(t(lang, 'templates.cat.landing'));
    expect(html).toContain(t(lang, 'templates.license'));
    expect(html).toContain('MIT');
    for (const tag of entry.tags) expect(html).toContain(tag);
    const name = lang === 'en' ? 'Landing one' : AR_NAME;
    const images = [...html.matchAll(/<img\b[^>]*\/media\/cp\/[^>]*>/gu)].map((match) => match[0]);
    expect(images).toHaveLength(2);
    for (const image of images) {
      expect(image).toMatch(/\ssrc="\/media\/cp\/[0-9a-f]{64}\.(?:webp|png|jpg)"/u);
      expect(image).toContain('loading="lazy"');
      expect(image).toContain('decoding="async"');
      expect(image).toMatch(/\swidth="1280"/u);
      expect(image).toMatch(/\sheight="800"/u);
    }
    expect(images[0]).toContain(`alt="${t(lang, 'templates.shotDesktop')} ${name}"`);
    expect(images[1]).toContain(`alt="${t(lang, 'templates.shotPhone')} ${name}"`);
  });

  it('uses the page language only and sets lang and dir', async () => {
    const html = await detail(cp, lang, 'landing-one');
    expect(html).toContain(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"`);
    if (lang === 'en') {
      expect(html).toContain('Landing one');
      expect(html).toContain('A landing page.');
      expect(html).not.toContain(AR_NAME);
      expect(html).not.toContain(AR_DESC);
    } else {
      expect(html).toContain(AR_NAME);
      expect(html).toContain(AR_DESC);
      expect(html).not.toContain('Landing one');
      expect(html).not.toContain('A landing page.');
    }
    expect(html).toMatch(/<h1\b[^>]*\bdir="auto"/u);
  });

  it('shows Get it on GitHub with no size for a curated repository link, still with one ember', async () => {
    const curated = tpl('curated-one', { kind: 'curated', downloadUrl: 'https://github.com/someone/their-repo', downloadBytes: null, nameEn: 'Curated one' });
    const html = await detail(site([curated]), lang, 'curated-one');
    expect(html.match(/\bbtn-ember\b/gu)).toHaveLength(1);
    const link = anchorWith(html, 'https://github.com/someone/their-repo');
    expect(link).toContain('btn-ember');
    expect(link).toContain(REL);
    expect(html).toContain(t(lang, 'templates.github'));
    expect(html).not.toContain(t(lang, 'templates.size'));
  });

  it('renders hostile name, description and tag text literally, with no new element or attribute', async () => {
    const hostile = tpl('hostile', {
      nameEn: `${IMG} ${SCRIPT} a${BIDI}b`,
      nameAr: `${IMG} ${SCRIPT} a${BIDI}b`,
      descEn: `${SCRIPT}\n${IMG}`,
      descAr: `${SCRIPT}\n${IMG}`,
      tags: ['x"onmouseover="alert(1)'],
    });
    const html = await detail(site([hostile]), lang, 'hostile');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain(IMG);
    expect(html).not.toContain(SCRIPT);
    // Strip attribute values first: the name legitimately appears (angle brackets replaced) inside an alt value.
    const bare = html.replace(/="[^"]*"/gu, '=""');
    const tags = bare.match(/<[a-zA-Z][^>]*>/gu) ?? [];
    expect(tags.length).toBeGreaterThan(10);
    for (const tag of tags) expect(tag).not.toMatch(/\son[a-z]+\s*=/iu);
    expect(html).not.toMatch(/="[^"]*</u);
    expect(html).toContain(`a${BIDI}b`);
  });

  it('never says most used or most copied', async () => {
    const html = await detail(cp, lang, 'landing-one');
    expect(html).not.toMatch(/most[\s\u00A0-]*(?:used|copied)/iu);
  });
});

describe.each(['en', 'ar'] as const)('the index, category and card in %s', (lang: Lang) => {
  const entries = [tpl('alpha', { category: 'landing', sortOrder: 1 }), tpl('beta', { category: 'blog', sortOrder: 2 }), tpl('gamma', { category: 'blog', sortOrder: 3, placeCategory: false })];
  const cp = site(entries);

  it('renders the index with cards, a category nav and no ember', async () => {
    const route = indexRoutes(cp).find((entry) => entry.params.lang === lang);
    expect(route).toBeDefined();
    const html = await render(IndexPage, { params: route?.params, props: route?.props, request: request(templatesIndexPath(lang)) });
    expect(html).not.toContain('btn-ember');
    expect(html.match(/<h1\b/gu)).toHaveLength(1);
    expect(html).toContain(t(lang, 'templates.title'));
    expect(html).toContain(t(lang, 'templates.lead'));
    const cards = [...html.matchAll(/<li\b[^>]*class="[^"]*\btemplate-card\b[^"]*"/gu)];
    expect(cards).toHaveLength(3);
    for (const slug of ['alpha', 'beta', 'gamma']) expect(html).toContain(`href="${templateDetailPath(lang, slug)}"`);
    expect(html).toContain(`href="/${lang}/templates/c/landing/"`);
    expect(html).toContain(`href="/${lang}/templates/c/blog/"`);
    expect(html).not.toContain('/templates/c/store/');
    expect(html).not.toMatch(/<(?:iframe|embed|object|frame)\b/iu);
    expect(html).toContain(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"`);
  });

  it('renders a category page with only its placeCategory templates and no ember', async () => {
    const route = categoryPageRoutes(cp).find((entry) => entry.params.lang === lang && entry.params.category === 'blog');
    expect(route).toBeDefined();
    const html = await render(CategoryPage, { params: route?.params, props: route?.props, request: request(`/${lang}/templates/c/blog/`) });
    expect(html).not.toContain('btn-ember');
    expect(html).toContain(t(lang, 'templates.cat.blog'));
    expect(html).toContain(`href="${templateDetailPath(lang, 'beta')}"`);
    expect(html).not.toContain(`href="${templateDetailPath(lang, 'gamma')}"`);
    expect(html).not.toContain(`href="${templateDetailPath(lang, 'alpha')}"`);
  });

  it('renders a card with a lazy, built-alt screenshot and a link to its page', async () => {
    const html = await render(TemplateCard, { props: { lang, template: entries[0] } });
    expect(html).toMatch(/<li\b[^>]*class="[^"]*\bcard\b[^"]*\btemplate-card\b/u);
    expect(html).toContain(`href="${templateDetailPath(lang, 'alpha')}"`);
    expect(html).toMatch(/<img\b[^>]*\ssrc="\/media\/cp\/[0-9a-f]{64}\.png"[^>]*\sloading="lazy"/u);
    expect(html).toContain('decoding="async"');
    expect(html).toContain(`alt="${t(lang, 'templates.shotDesktop')} ${lang === 'en' ? 'Landing one' : AR_NAME}"`);
    expect(html).not.toContain('btn-ember');
  });
});

describe('hreflang and the language switch (P8)', () => {
  const enOnly = tpl('en-only', { language: 'en', nameAr: null, descAr: null });
  const arOnly = tpl('ar-only', { language: 'ar', nameEn: null, descEn: null });
  const both = tpl('both');
  const hreflangs = (html: string): string[] => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/gu)].map((match) => `${match[1]} ${match[2]}`);

  it('emits only en and x-default for an en-only page, both pointing to the en URL', async () => {
    const html = await detail(site([enOnly]), 'en', 'en-only');
    const links = hreflangs(html);
    expect(links.map((entry) => entry.split(' ')[0])).toEqual(['en', 'x-default']);
    expect(links[0]?.split(' ')[1]).toBe(links[1]?.split(' ')[1]);
    expect(links[0]).toContain('/en/templates/en-only/');
    expect(html).not.toMatch(/<link rel="alternate" hreflang="ar"/u);
    expect(html).toContain('class="lang-link" href="/ar/"');
  });

  it('emits only ar and x-default for an ar-only page and switches to the English templates index when built', async () => {
    const html = await detail(site([arOnly, enOnly]), 'ar', 'ar-only');
    const links = hreflangs(html);
    expect(links.map((entry) => entry.split(' ')[0])).toEqual(['ar', 'x-default']);
    expect(links[1]).toContain('/ar/templates/ar-only/');
    expect(html).not.toMatch(/<link rel="alternate" hreflang="en"/u);
    expect(html).toContain('class="lang-link" href="/en/templates/"');
  });

  it('keeps all three alternates and the same-path switch for an en_ar page', async () => {
    const html = await detail(site([both]), 'en', 'both');
    expect(hreflangs(html).map((entry) => entry.split(' ')[0])).toEqual(['en', 'ar', 'x-default']);
    expect(html).toContain('class="lang-link" href="/ar/templates/both/"');
  });

  it('applies the same rule to the index of a single-language set', async () => {
    const cp = site([enOnly]);
    const route = indexRoutes(cp)[0];
    const html = await render(IndexPage, { params: route?.params, props: route?.props, request: request('/en/templates/') });
    expect(hreflangs(html).map((entry) => entry.split(' ')[0])).toEqual(['en', 'x-default']);
    expect(html).toContain('class="lang-link" href="/ar/"');
  });
});

describe('the home featured row (13k)', () => {
  const featured = [tpl('one', { sortOrder: 1 }), tpl('two', { sortOrder: 2 })];

  it.each(['en', 'ar'] as const)('adds a card row with a link to the index and no ember in %s', async (lang) => {
    const html = await render(Library, { props: { lang, items, templates: featured, templatesHref: templatesIndexPath(lang) } });
    expect(html).not.toContain('btn-ember');
    expect(html).toContain(t(lang, 'templates.featured'));
    expect([...html.matchAll(/<li\b[^>]*class="[^"]*\btemplate-card\b/gu)]).toHaveLength(2);
    expect(html).toContain(`href="${templatesIndexPath(lang)}"`);
    expect(html).toContain(t(lang, 'templates.all'));
  });

  it('leaves out the link when no index page is built', async () => {
    const html = await render(Library, { props: { lang: 'en', items, templates: featured } });
    expect([...html.matchAll(/<li\b[^>]*class="[^"]*\btemplate-card\b/gu)]).toHaveLength(2);
    expect(html).not.toContain('/en/templates/"');
  });

  it('renders nothing extra when the row is empty or absent', async () => {
    const plain = await render(Library, { props: { lang: 'en', items } });
    expect(await render(Library, { props: { lang: 'en', items, templates: [] } })).toBe(plain);
    expect(plain).not.toContain('template-card');
    expect(plain).not.toContain(t('en', 'templates.featured'));
  });
});

describe('the new sources (13k)', () => {
  const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const files = [
    'src/components/TemplateCard.astro',
    'src/pages/[lang]/templates/index.astro',
    'src/pages/[lang]/templates/[slug].astro',
    'src/pages/[lang]/templates/c/[category].astro',
    'src/lib/cp/template-routes.ts',
    'src/styles/templates.css',
  ];

  it('are ASCII, LF, text only and free of banned phrases', () => {
    for (const path of files) {
      const source = read(path);
      expect(source, path).not.toMatch(/[^\x00-\x7F]/u);
      expect(source, path).not.toContain('\r');
      expect(source, path).not.toMatch(/set:html|innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/u);
      expect(source, path).not.toMatch(/<(?:iframe|embed|object|frame)\b/iu);
      expect(source, path).not.toMatch(/most[\s-]*(?:used|copied)/iu);
    }
  });

  it('keep the CSS to existing tokens and add the pre-line description rule', () => {
    const css = read('src/styles/templates.css');
    expect(css).toContain('white-space: pre-line');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|font-family|@font-face|@import/u);
    for (const line of css.split('\n')) {
      if (/^\s*(?:padding|margin|gap|inset|border-radius)[\w-]*\s*:/u.test(line)) {
        expect(line, line).not.toMatch(/\d+(?:px|rem|em)\b/u);
      }
    }
  });

  it('builds paths from the pure routes and refuses a build with a missing screenshot', () => {
    const detailSource = read('src/pages/[lang]/templates/[slug].astro');
    expect(detailSource).toContain('detailRoutes(loadCpSite())');
    expect(detailSource).toMatch(/missingMedia\(/u);
    expect(detailSource).toMatch(/throw new Error\(/u);
    expect(read('src/pages/[lang]/templates/index.astro')).toContain('indexRoutes(loadCpSite())');
    expect(read('src/pages/[lang]/templates/c/[category].astro')).toContain('categoryPageRoutes(loadCpSite())');
  });

  it('never pass untrusted text to href or src except validated URLs and sha-based media paths', () => {
    for (const path of files.slice(0, 3)) {
      const source = read(path);
      for (const match of source.matchAll(/\b(?:href|src)=\{(.*?)\}(?=[\s/>])/gu)) {
        expect(match[1], `${path}: ${match[0]}`).toMatch(/^(?:template\.(?:previewUrl|downloadUrl)|`\/media\/cp\/\$\{[A-Za-z.]+\}`|[A-Za-z]*(?:Path|Href|Url)[A-Za-z]*(?:\([^)]*\))?|href)$/u);
      }
    }
  });
});
