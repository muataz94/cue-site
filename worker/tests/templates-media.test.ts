import { beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';
import { png } from '../../tests/helpers/images';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('stores uploaded image bytes under their digest and clears phone media', async () => {
  const opened = await openCpApp();
  const created = await (await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/templates', {
    slug: 'demo', kind: 'own', nameEn: null, nameAr: null, descEn: null, descAr: null, category: 'landing', tags: [],
    previewUrl: null, downloadUrl: null, downloadBytes: null, licenseSpdx: null, placeTemplatesPage: true,
    placeHome: false, placeCategory: true, placeSearch: true, language: 'en_ar', showFrom: null, hideAfter: null,
    pinned: false, sortOrder: 1000,
  }))).json();
  const id = created.item.id;
  const uploaded = await opened.app.fetch(opened.ownerRawRequest('PUT', `/api/admin/templates/${id}/media/phone?rev=1`, png(), 'image/png'));
  expect(uploaded.status).toBe(200);
  const stored = await opened.db.prepare('SELECT sha256 FROM media').first<{ sha256: string }>();
  expect(stored?.sha256).toMatch(/^[0-9a-f]{64}$/);
  const cleared = await opened.app.fetch(opened.ownerRequest('DELETE', `/api/admin/templates/${id}/media/phone`, { rev: 2 }));
  expect(cleared.status).toBe(200);
  opened.close();
});
