import type { Lang } from '../i18n';
import type { Category } from './types';

export function promptPath(lang: Lang, slug: string): string {
  return `/${lang}/p/${slug}/`;
}

export function categoryPath(lang: Lang, category: Category): string {
  return `/${lang}/c/${category}/`;
}

export function libraryPath(lang: Lang): string {
  return `/${lang}/#library`;
}
