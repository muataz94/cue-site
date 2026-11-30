import { describe, expect, it } from 'vitest';
import { LANGS, type Lang } from '../src/i18n';
import {
  categoryPageRoutes,
  categoryRoutes,
  detailRoutes,
  formatBytes,
  homeFeatured,
  indexRoutes,
  localDescription,
  localName,
  missingMedia,
  pageLanguages,
  templateCategoryPath,
  templateDetailPath,
  templatesFor,
  templatesIndexPath,
  templatesPage,
} from '../src/lib/cp/template-routes';
import { TEMPLATE_CATEGORIES } from '../src/lib/cp/validate';
import type { CpLanguage, CpSite, CpTemplate } from '../src/lib/cp/site-data';
import { richSite, template } from './fixtures/cp/build-site';

const hex = (n: number): string => n.toString(16).padStart(64, '0');
const media = (n: number) => ({ desktop: `${hex(n)}.png`, phone: `${hex(n + 1000)}.jpg` });
const tid = (n: number): string => `tp_${String(n).padStart(26, '0')}`;
let counter = 0;
const make = (slug: string, over: Partial<CpTemplate> = {}): CpTemplate => {
  counter += 1;
  return template(tid(counter), slug, media(counter), over);
};
const siteWith = (templates: CpTemplate[]): CpSite => ({ ...richSite(media(1)), templates });
const slugs = (list: readonly CpTemplate[]): string[] => list.map((entry) => entry.slug);
const PLACES = ['placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch'] as const;

describe('placement and language matrix (13k)', () => {
  const languages: CpLanguage[] = ['en_ar', 'en', 'ar'];
  const combos: boolean[][] = Array.from({ length: 16 }, (_, mask) => PLACES.map((_, bit) => (mask & (1 << bit)) !== 0));

  for (const language of languages) {
    for (const flags of combos) {
      if (!flags.some(Boolean)) continue; // the contract forbids a template with no placement
      for (const lang of LANGS) {
        const [page, home, category, search] = flags;
        const name = `${language} ${PLACES.filter((_, bit) => flags[bit]).join('+')} on ${lang}`;
        it(`builds exactly the right pages for ${name}`, () => {
          const names = language === 'en_ar'
            ? { nameEn: 'Name', nameAr: 'N', descEn: 'D', descAr: 'D' }
            : language === 'en' ? { nameEn: 'Name', nameAr: null, descEn: 'D', descAr: null } : { nameEn: null, nameAr: 'N', descEn: null, descAr: 'D' };
          const entry = make('only', { language, placeTemplatesPage: page, placeHome: home, placeCategory: category, placeSearch: search, ...names });
          const cp = siteWith([entry]);
          const inLanguage = language === 'en_ar' || language === lang;
          expect(slugs(templatesFor(lang, cp))).toEqual(inLanguage ? ['only'] : []);
          expect(detailRoutes(cp).filter((route) => route.params.lang === lang).map((route) => route.params.slug)).toEqual(inLanguage ? ['only'] : []);
          expect(slugs(templatesPage(lang, cp))).toEqual(inLanguage && page ? ['only'] : []);
          expect(slugs(homeFeatured(lang, cp))).toEqual(inLanguage && home ? ['only'] : []);
          expect(categoryRoutes(lang, cp).map((route) => route.category)).toEqual(inLanguage && category ? ['landing'] : []);
          expect(indexRoutes(cp).some((route) => route.params.lang === lang)).toBe(inLanguage && page);
          expect(categoryPageRoutes(cp).some((route) => route.params.lang === lang)).toBe(inLanguage && category);
          // place_search has no effect on any page.
          if (page || home || category) {
            const toggled = siteWith([{ ...entry, placeSearch: !search }]);
            expect(slugs(templatesPage(lang, toggled))).toEqual(slugs(templatesPage(lang, cp)));
            expect(slugs(homeFeatured(lang, toggled))).toEqual(slugs(homeFeatured(lang, cp)));
            const shape = (site: CpSite) => categoryRoutes(lang, site).map((route) => [route.category, slugs(route.templates)]);
            expect(shape(toggled)).toEqual(shape(cp));
            expect(detailRoutes(toggled).map((route) => route.params)).toEqual(detailRoutes(cp).map((route) => route.params));
            expect(indexRoutes(toggled).map((route) => route.params)).toEqual(indexRoutes(cp).map((route) => route.params));
          }
        });
      }
    }
  }
});

describe('order and caps (13k)', () => {
  it('orders by pinned DESC, sortOrder ASC, slug ASC', () => {
    const cp = siteWith([
      make('c-plain', { sortOrder: 10 }),
      make('a-plain', { sortOrder: 10 }),
      make('z-low', { sortOrder: 1 }),
      make('p-pinned-high', { pinned: true, sortOrder: 500 }),
      make('p-pinned-low', { pinned: true, sortOrder: 5 }),
      make('b-plain', { sortOrder: 10 }),
    ]);
    const expected = ['p-pinned-low', 'p-pinned-high', 'z-low', 'a-plain', 'b-plain', 'c-plain'];
    for (const lang of LANGS) {
      expect(slugs(templatesFor(lang, cp))).toEqual(expected);
      expect(slugs(templatesPage(lang, cp))).toEqual(expected);
      expect(slugs(homeFeatured(lang, cp))).toEqual(expected);
      expect(slugs(categoryRoutes(lang, cp)[0]?.templates ?? [])).toEqual(expected);
    }
  });

  it('does not mutate its input', () => {
    const cp = siteWith([make('b'), make('a')]);
    const before = JSON.stringify(cp);
    templatesFor('en', cp);
    homeFeatured('en', cp);
    categoryRoutes('en', cp);
    expect(JSON.stringify(cp)).toBe(before);
  });

  it('shows at most 6 on the home row', () => {
    const cp = siteWith(Array.from({ length: 9 }, (_, n) => make(`t${n}`, { sortOrder: n })));
    expect(slugs(homeFeatured('en', cp))).toEqual(['t0', 't1', 't2', 't3', 't4', 't5']);
    expect(templatesPage('en', cp)).toHaveLength(9);
  });

  it('gives only non-empty category routes, in the canonical order, with placeCategory templates only', () => {
    const cp = siteWith([
      make('s1', { category: 'store' }),
      make('b1', { category: 'blog' }),
      make('hidden-from-category', { category: 'docs', placeCategory: false }),
      make('l1', { category: 'landing' }),
    ]);
    const routes = categoryRoutes('en', cp);
    expect(routes.map((route) => route.category)).toEqual(TEMPLATE_CATEGORIES.filter((category) => ['landing', 'blog', 'store'].includes(category)));
    expect(routes.flatMap((route) => slugs(route.templates)).sort()).toEqual(['b1', 'l1', 's1']);
    expect(categoryPageRoutes(cp).filter((route) => route.params.lang === 'en').map((route) => route.params.category)).toEqual(routes.map((route) => route.category));
  });

  it('builds a template page set only for languages that have templates', () => {
    const cp = siteWith([make('en-only', { language: 'en', nameAr: null, descAr: null })]);
    expect(detailRoutes(cp).map((route) => `${route.params.lang}/${route.params.slug}`)).toEqual(['en/en-only']);
    expect(indexRoutes(cp).map((route) => route.params.lang)).toEqual(['en']);
    expect(templatesPage('ar', cp)).toEqual([]);
    expect(categoryRoutes('ar', cp)).toEqual([]);
    expect(homeFeatured('ar', cp)).toEqual([]);
  });

  it('builds no routes for the empty seed', () => {
    const empty: CpSite = { version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] };
    expect(detailRoutes(empty)).toEqual([]);
    expect(indexRoutes(empty)).toEqual([]);
    expect(categoryPageRoutes(empty)).toEqual([]);
  });
});

describe('hreflang and the language switch (P8)', () => {
  const both = make('both');
  const enOnly = make('en-only', { language: 'en', nameAr: null, descAr: null });
  const arOnly = make('ar-only', { language: 'ar', nameEn: null, descEn: null });
  const links = (cp: CpSite, lang: Lang, slug: string) => detailRoutes(cp).find((route) => route.params.lang === lang && route.params.slug === slug)?.props;

  it('keeps both languages and the default switch for an en_ar template', () => {
    const cp = siteWith([both]);
    for (const lang of LANGS) expect(links(cp, lang, 'both')).toMatchObject({ languages: ['en', 'ar'], switchHref: undefined });
  });

  it('emits only its own language for an en-only template and switches to the other templates index when it is built', () => {
    expect(links(siteWith([enOnly]), 'en', 'en-only')).toMatchObject({ languages: ['en'], switchHref: '/ar/' });
    expect(links(siteWith([enOnly, arOnly]), 'en', 'en-only')).toMatchObject({ languages: ['en'], switchHref: '/ar/templates/' });
  });

  it('does the same for an ar-only template', () => {
    expect(links(siteWith([arOnly]), 'ar', 'ar-only')).toMatchObject({ languages: ['ar'], switchHref: '/en/' });
    expect(links(siteWith([arOnly, enOnly]), 'ar', 'ar-only')).toMatchObject({ languages: ['ar'], switchHref: '/en/templates/' });
  });

  it('applies the same rule to index and category pages', () => {
    const cp = siteWith([enOnly]);
    expect(indexRoutes(cp)[0]?.props).toMatchObject({ lang: 'en', languages: ['en'], switchHref: '/ar/' });
    expect(categoryPageRoutes(cp)[0]?.props).toMatchObject({ lang: 'en', category: 'landing', languages: ['en'], switchHref: '/ar/' });
    const paired = siteWith([both]);
    expect(indexRoutes(paired).map((route) => route.props.languages)).toEqual([['en', 'ar'], ['en', 'ar']]);
    expect(indexRoutes(paired)[0]?.props.switchHref).toBeUndefined();
  });

  it('pageLanguages decides from what exists, never from the template alone', () => {
    const cp = siteWith([enOnly]);
    expect(pageLanguages('en', cp, () => true)).toEqual({ languages: ['en', 'ar'], switchHref: undefined });
    expect(pageLanguages('en', cp, () => false)).toEqual({ languages: ['en'], switchHref: '/ar/' });
    expect(pageLanguages('ar', siteWith([arOnly]), () => false)).toEqual({ languages: ['ar'], switchHref: '/en/' });
  });
});

describe('paths, text and helpers (13k)', () => {
  it('builds the three public paths', () => {
    expect(templatesIndexPath('en')).toBe('/en/templates/');
    expect(templateDetailPath('ar', 'landing-one')).toBe('/ar/templates/landing-one/');
    expect(templateCategoryPath('en', 'store')).toBe('/en/templates/c/store/');
  });

  it('picks the page language text and never mixes languages', () => {
    const entry = make('x', { nameEn: 'English name', nameAr: '\u0627\u0633\u0645', descEn: 'English description', descAr: '\u0648\u0635\u0641' });
    expect(localName(entry, 'en')).toBe('English name');
    expect(localName(entry, 'ar')).toBe('\u0627\u0633\u0645');
    expect(localDescription(entry, 'en')).toBe('English description');
    expect(localDescription(entry, 'ar')).toBe('\u0648\u0635\u0641');
  });

  it('formats a download size with the page digits and fixed unit symbols', () => {
    expect(formatBytes(512, 'en')).toBe('512 B');
    expect(formatBytes(1536, 'en')).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024, 'en')).toBe('5 MB');
    expect(formatBytes(2147483648, 'en')).toBe('2 GB');
    expect(formatBytes(1536, 'ar')).toBe('1.5 KB');
  });

  it('lists the media files a build would be missing', () => {
    const cp = siteWith([make('a', { media: { desktop: { file: `${hex(1)}.png`, width: 1, height: 1 }, phone: { file: `${hex(2)}.jpg`, width: 1, height: 1 } } })]);
    expect(missingMedia(cp, () => true)).toEqual([]);
    expect(missingMedia(cp, (file) => file === `${hex(1)}.png`)).toEqual([`${hex(2)}.jpg`]);
    expect(missingMedia(cp, () => false)).toEqual([`${hex(1)}.png`, `${hex(2)}.jpg`]);
  });
});
