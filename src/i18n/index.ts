import en from './en.json';
import ar from './ar.json';

export const LANGS = ['en', 'ar'] as const;
export type Lang = (typeof LANGS)[number];
export type TranslationKey = keyof typeof en;

const dictionaries: Record<Lang, Record<TranslationKey, string>> = { en, ar };

export function isLang(value: string): value is Lang {
  return LANGS.some((lang) => lang === value);
}

export function dirFor(lang: Lang): 'ltr' | 'rtl' {
  return lang === 'ar' ? 'rtl' : 'ltr';
}

export function otherLang(lang: Lang): Lang {
  return lang === 'en' ? 'ar' : 'en';
}

export function t(lang: Lang, key: TranslationKey): string {
  const dictionary: Record<string, string> = dictionaries[lang];
  if (!Object.hasOwn(dictionary, key)) {
    throw new Error(`Missing translation: ${lang}:${key}`);
  }
  return dictionary[key];
}

export function switchLangPath(pathname: string, target: Lang): string {
  const segments = pathname.split('/').filter((segment) => segment.length > 0);
  if (!isLang(segments[0] ?? '')) return `/${target}/`;
  segments[0] = target;
  return `/${segments.join('/')}/`;
}
