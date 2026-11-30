import { serializeCpSite, type CpSite, type CpTemplate } from '../../../src/lib/cp/site-data';

// Text-only builders for CpSite fixtures. Arabic is written as \u escapes. Images are built at runtime
// by tests/helpers/images.ts, so a fixture takes the media file names as arguments.

export const AR_NAME = '\u0642\u0627\u0644\u0628';
export const AR_DESC = '\u0648\u0635\u0641 \u0642\u0635\u064A\u0631';
export const SK_A = `sk_${'A'.repeat(26)}`;
export const TP_A = `tp_${'A'.repeat(26)}`;
export const TP_B = `tp_${'B'.repeat(26)}`;
export const OWN_RELEASE = 'https://github.com/muataz94/cue-templates/releases/download/v1.0.0/landing-one.zip';

export type MediaFiles = { desktop: string; phone: string | null; width?: number; height?: number };

export function template(id: string, slug: string, media: MediaFiles, over: Partial<CpTemplate> = {}): CpTemplate {
  const width = media.width ?? 1;
  const height = media.height ?? 1;
  return {
    id,
    slug,
    kind: 'own',
    nameEn: 'Landing one',
    nameAr: AR_NAME,
    descEn: 'A landing page.',
    descAr: AR_DESC,
    category: 'landing',
    tags: ['landing'],
    previewUrl: 'https://example.com/preview',
    downloadUrl: OWN_RELEASE,
    downloadBytes: 1000,
    licenseSpdx: 'MIT',
    placeTemplatesPage: true,
    placeHome: true,
    placeCategory: true,
    placeSearch: false,
    language: 'en_ar',
    pinned: false,
    sortOrder: 10,
    media: {
      desktop: { file: media.desktop, width, height },
      phone: media.phone === null ? null : { file: media.phone, width, height },
    },
    rev: 1,
    ...over,
  };
}

export function richSite(media: MediaFiles, autoPublish = true): CpSite {
  return {
    version: 1,
    youtube: { autoPublish },
    prompts: [
      { id: 'abcdefghijk', category: 'asmr', rev: 2 },
      { id: 'bcdefghijkl', category: null, rev: 1 },
    ],
    skills: [
      {
        id: SK_A,
        repoOwner: 'anthropics',
        repoName: 'skills',
        displayName: 'Anthropic Skills',
        descriptionEn: 'Ready-made skills.',
        descriptionAr: AR_DESC,
        category: 'agents',
        tags: ['claude'],
        licenseSpdx: 'MIT',
        stars: 12,
        forks: 3,
        pushedAt: '2026-11-01T12:30:00Z',
        archived: false,
        isFork: false,
        homepageUrl: 'https://example.com/docs',
        installCommand: 'npx skills add anthropics/skills',
        placeSkillsPage: true,
        placeHome: false,
        language: 'en_ar',
        pinned: false,
        sortOrder: 10,
        rev: 1,
      },
    ],
    templates: [template(TP_A, 'landing-one', media)],
  };
}

export const richText = (media: MediaFiles, autoPublish = true): string => serializeCpSite(richSite(media, autoPublish));
