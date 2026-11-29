import { beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('rejects unknown create fields without echoing their names', async () => {
  const opened = await openCpApp();
  const response = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', {
    repoOwner: 'owner', repoName: 'repo', displayName: 'Name', descriptionEn: null, descriptionAr: null,
    category: 'other', tags: [], licenseSpdx: null, homepageUrl: null, installCommand: null,
    placeSkillsPage: true, placeHome: false, language: 'en_ar', pinned: false, sortOrder: 1000,
    factsStatus: 'ok',
  }));
  expect(response.status).toBe(400);
  expect(await response.text()).not.toContain('factsStatus');
  opened.close();
});
