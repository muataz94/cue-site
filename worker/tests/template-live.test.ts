import { beforeAll, expect, it, vi } from 'vitest';
import type { TemplateRow } from '../src/db';
import { templateLiveMissing } from '../src/template-live';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const row: TemplateRow = {
  id: 'tp_00000000000000000000000000', status: 'draft', rev: 1, publishedRev: null, createdBy: 'owner',
  needsCheck: [], createdAt: '2026-11-29T08:00:00Z', updatedAt: '2026-11-29T08:00:00Z', deletedAt: null,
  slug: 'demo', kind: 'own', nameEn: null, nameAr: null, descEn: null, descAr: null, category: 'landing', tags: [],
  previewUrl: null, downloadUrl: null, downloadBytes: null, licenseSpdx: null, placeTemplatesPage: false,
  placeHome: false, placeCategory: false, placeSearch: false, language: 'en_ar', showFrom: null, hideAfter: null,
  pinned: false, sortOrder: 1000,
};

it('lists every missing Live field in fixed order', () => {
  expect(templateLiveMissing(row, { desktop: null, phone: null })).toEqual([
    'nameEn', 'descEn', 'nameAr', 'descAr', 'previewUrl', 'media.desktop', 'downloadUrl', 'licenseSpdx', 'placements',
  ]);
});

it('does not require Arabic for English or bytes for a curated repository URL', () => {
  expect(templateLiveMissing({ ...row, kind: 'curated', language: 'en', nameEn: 'Name', descEn: 'Desc', previewUrl: 'https://example.com', downloadUrl: 'https://github.com/owner/repo', licenseSpdx: 'MIT', placeHome: true }, { desktop: { sha256: 'a'.repeat(64), mime: 'image/png', bytes: 1, width: 1, height: 1, createdAt: row.createdAt }, phone: null })).toEqual([]);
});

const mediaOk = { desktop: { sha256: 'a'.repeat(64), mime: 'image/png', bytes: 1, width: 1, height: 1, createdAt: row.createdAt }, phone: null };
const curated = { ...row, kind: 'curated' as const, language: 'en' as const, nameEn: 'Name', descEn: 'Desc', previewUrl: 'https://example.com', licenseSpdx: 'MIT', placeHome: true };

it('does not treat releases/download in a query string as a release asset (audit L6)', () => {
  const url = 'https://github.com/owner/repo?x=/releases/download/v1/a.zip';
  expect(templateLiveMissing({ ...curated, downloadUrl: url }, mediaOk)).toEqual([]);
});

it('still requires bytes for a real release asset URL (audit L6)', () => {
  const url = 'https://github.com/owner/repo/releases/download/v1/a.zip';
  expect(templateLiveMissing({ ...curated, downloadUrl: url }, mediaOk)).toEqual(['downloadBytes']);
  expect(templateLiveMissing({ ...curated, downloadUrl: url, downloadBytes: 10 }, mediaOk)).toEqual([]);
});
