import { LANGS, otherLang, type Lang } from '../../i18n';
import type { CpSite, CpTemplate } from './site-data';
import { TEMPLATE_CATEGORIES } from './validate';

// Pure route and text helpers for the public Templates pages (Task 13k). Everything here works on copies and never
// mutates its input. Every string in a CpTemplate is untrusted: pages render it as text only.

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];
export type LangLinks = { languages: Lang[]; switchHref: string | undefined };
export type DetailRoute = {
  params: { lang: Lang; slug: string };
  props: { lang: Lang; template: CpTemplate; indexHref: string | undefined; categoryHref: string | undefined } & LangLinks;
};
export type IndexRoute = {
  params: { lang: Lang };
  props: { lang: Lang; templates: CpTemplate[]; categories: TemplateCategory[] } & LangLinks;
};
export type CategoryRoute = {
  params: { lang: Lang; category: TemplateCategory };
  props: { lang: Lang; category: TemplateCategory; templates: CpTemplate[]; categories: TemplateCategory[]; indexHref: string | undefined } & LangLinks;
};

export const templatesIndexPath = (lang: Lang): string => `/${lang}/templates/`;
export const templateDetailPath = (lang: Lang, slug: string): string => `/${lang}/templates/${slug}/`;
export const templateCategoryPath = (lang: Lang, category: TemplateCategory): string => `/${lang}/templates/c/${category}/`;

// pinned DESC, sortOrder ASC, slug ASC
const compare = (a: CpTemplate, b: CpTemplate): number =>
  Number(b.pinned) - Number(a.pinned) || a.sortOrder - b.sortOrder || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
const inLanguage = (entry: CpTemplate, lang: Lang): boolean => entry.language === 'en_ar' || entry.language === lang;

// Every exported template in this language: each one gets a detail page, whatever its placements.
export const templatesFor = (lang: Lang, cp: CpSite): CpTemplate[] => cp.templates.filter((entry) => inLanguage(entry, lang)).sort(compare);
export const templatesPage = (lang: Lang, cp: CpSite): CpTemplate[] => templatesFor(lang, cp).filter((entry) => entry.placeTemplatesPage);
export const homeFeatured = (lang: Lang, cp: CpSite): CpTemplate[] => templatesFor(lang, cp).filter((entry) => entry.placeHome).slice(0, 6);

// Non-empty categories only, in the canonical order. place_search has no effect on any page.
export function categoryRoutes(lang: Lang, cp: CpSite): { category: TemplateCategory; templates: CpTemplate[] }[] {
  const listed = templatesFor(lang, cp).filter((entry) => entry.placeCategory);
  return TEMPLATE_CATEGORIES.map((category) => ({ category, templates: listed.filter((entry) => entry.category === category) }))
    .filter((route) => route.templates.length > 0);
}

// A page that exists only in some languages must not advertise or link to a page that was not built.
export function pageLanguages(lang: Lang, cp: CpSite, existsIn: (other: Lang) => boolean): LangLinks {
  const other = otherLang(lang);
  if (existsIn(other)) return { languages: [...LANGS], switchHref: undefined };
  return { languages: [lang], switchHref: templatesPage(other, cp).length > 0 ? templatesIndexPath(other) : `/${other}/` };
}

export function detailRoutes(cp: CpSite): DetailRoute[] {
  return LANGS.flatMap((lang) => {
    const hasIndex = templatesPage(lang, cp).length > 0;
    return templatesFor(lang, cp).map((template) => ({
      params: { lang, slug: template.slug },
      props: {
        lang,
        template,
        indexHref: hasIndex ? templatesIndexPath(lang) : undefined,
        categoryHref: template.placeCategory ? templateCategoryPath(lang, template.category) : undefined,
        ...pageLanguages(lang, cp, (other) => inLanguage(template, other)),
      },
    }));
  });
}

export function indexRoutes(cp: CpSite): IndexRoute[] {
  return LANGS.filter((lang) => templatesPage(lang, cp).length > 0).map((lang) => ({
    params: { lang },
    props: {
      lang,
      templates: templatesPage(lang, cp),
      categories: categoryRoutes(lang, cp).map((route) => route.category),
      ...pageLanguages(lang, cp, (other) => templatesPage(other, cp).length > 0),
    },
  }));
}

export function categoryPageRoutes(cp: CpSite): CategoryRoute[] {
  return LANGS.flatMap((lang) => {
    const routes = categoryRoutes(lang, cp);
    const categories = routes.map((route) => route.category);
    const indexHref = templatesPage(lang, cp).length > 0 ? templatesIndexPath(lang) : undefined;
    return routes.map((route) => ({
      params: { lang, category: route.category },
      props: {
        lang,
        category: route.category,
        templates: route.templates,
        categories,
        indexHref,
        ...pageLanguages(lang, cp, (other) => categoryRoutes(other, cp).some((entry) => entry.category === route.category)),
      },
    }));
  });
}

export const localName = (entry: CpTemplate, lang: Lang): string => (lang === 'ar' ? entry.nameAr : entry.nameEn) ?? '';
export const localDescription = (entry: CpTemplate, lang: Lang): string => (lang === 'ar' ? entry.descAr : entry.descEn) ?? '';

const UNITS = ['B', 'KB', 'MB', 'GB'] as const;

// Binary units with fixed symbols; digits follow the page language the way formatViews does.
export function formatBytes(bytes: number, lang: Lang): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { maximumFractionDigits: unit === 0 ? 0 : 1 }).format(value);
  return `${digits} ${UNITS[unit] ?? 'B'}`;
}

// The screenshot files the export references that are not on disk; the build refuses to run with any.
export function missingMedia(cp: CpSite, exists: (file: string) => boolean): string[] {
  const files = cp.templates.flatMap((entry) => [entry.media.desktop.file, ...(entry.media.phone === null ? [] : [entry.media.phone.file])]);
  return [...new Set(files)].filter((file) => !exists(file));
}
