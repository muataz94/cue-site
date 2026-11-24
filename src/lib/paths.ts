import type { Lang } from '../i18n';

export function promptPath(lang: Lang, slug: string): string {
  return `/${lang}/p/${slug}/`;
}
