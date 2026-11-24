import type { Lang } from '../i18n';

export function formatViews(views: number, lang: Lang): string {
  return new Intl.NumberFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(views);
}
