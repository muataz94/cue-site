import { switchLangPath, type Lang } from '../i18n';
import type { Item } from './types';

// Pure helpers for canonical, hreflang and Open Graph metadata. Every absolute URL is
// built from the configured site (Astro.site) and a path the site itself produced.

export const OG_IMAGE = { width: 1200, height: 630 } as const;

export function requireSite(site: URL | undefined): URL {
  if (site === undefined) throw new Error('Astro site is not configured');
  return site;
}

export function absoluteUrl(site: URL | string, path: string): string {
  if (!/^\/(?!\/)/u.test(path) || /\/\/|[\s\\?#]/u.test(path)) {
    throw new Error('absoluteUrl needs a path that starts with a single /');
  }
  return `${new URL(String(site)).origin}${path}`;
}

export function alternateUrls(site: URL | string, path: string): { en: string; ar: string; xDefault: string } {
  if (!/^\/(?:en|ar)\/(?:[^/]+\/)*$/u.test(path)) throw new Error('alternateUrls needs a language page path');
  const en = absoluteUrl(site, switchLangPath(path, 'en'));
  return { en, ar: absoluteUrl(site, switchLangPath(path, 'ar')), xDefault: en };
}

// The one place that picks the share image. Every page uses the same-origin brand
// image; to use a prompt's YouTube thumbnail instead, change this function (and the
// OG_IMAGE size) only.
export function ogImagePath(_item?: Item): string {
  return '/og-default.png';
}

export function ogLocale(lang: Lang): { locale: string; alternate: string } {
  return lang === 'en' ? { locale: 'en_US', alternate: 'ar_AR' } : { locale: 'ar_AR', alternate: 'en_US' };
}

// Astro escapes & and " in attribute values but not < and >, so feed text that goes
// into a meta attribute (og:title) gets lookalike angle quotes instead.
export function metaText(value: string): string {
  return value.replaceAll('<', '\u2039').replaceAll('>', '\u203a');
}
