import { validateReleaseUrl, validateSpdx } from '../../src/lib/cp/validate';
import type { MediaMeta, TemplateRow } from './db';

export function templateLiveMissing(row: TemplateRow, media: { desktop: MediaMeta | null; phone: MediaMeta | null }): string[] {
  const missing: string[] = [];
  if (row.kind !== 'own' && row.kind !== 'curated') missing.push('kind');
  if ((row.language === 'en_ar' || row.language === 'en') && row.nameEn === null) missing.push('nameEn');
  if ((row.language === 'en_ar' || row.language === 'en') && row.descEn === null) missing.push('descEn');
  if ((row.language === 'en_ar' || row.language === 'ar') && row.nameAr === null) missing.push('nameAr');
  if ((row.language === 'en_ar' || row.language === 'ar') && row.descAr === null) missing.push('descAr');
  if (row.category === '') missing.push('category');
  if (row.previewUrl === null) missing.push('previewUrl');
  if (media.desktop === null) missing.push('media.desktop');
  if (row.downloadUrl === null) missing.push('downloadUrl');
  else if (validateReleaseUrl(row.downloadUrl, row.kind).ok && row.downloadBytes === null) missing.push('downloadBytes');
  if (row.licenseSpdx === null || !validateSpdx(row.licenseSpdx).ok) missing.push('licenseSpdx');
  if (!row.placeTemplatesPage && !row.placeHome && !row.placeCategory && !row.placeSearch) missing.push('placements');
  if (row.language !== 'en_ar' && row.language !== 'en' && row.language !== 'ar') missing.push('language');
  return missing;
}
