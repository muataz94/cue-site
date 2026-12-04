import { beforeAll, expect, it, vi } from 'vitest';
import { reviewReasons } from '../scripts/ci/cp-review.mjs';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const site = (skill: Record<string, unknown> = {}) => JSON.stringify({
  version: 1,
  youtube: { autoPublish: false },
  prompts: [],
  skills: [{ id: 'sk_00000000000000000000000000', repoOwner: 'cue', repoName: 'skill', displayName: 'Skill', descriptionEn: null, descriptionAr: null, category: 'other', tags: [], licenseSpdx: null, stars: null, forks: null, pushedAt: null, archived: false, isFork: false, homepageUrl: null, installCommand: null, placeSkillsPage: false, placeHome: false, language: 'en', pinned: false, sortOrder: 0, rev: 1, ...skill }],
  templates: [],
});

it.each([
  ['description', { descriptionEn: 'https://x.example/' }, 'url_in_text'],
  ['tag', { tags: ['www.x.example'] }, 'url_in_text'],
  ['Arabic text', { descriptionAr: '//x.example/path' }, 'url_in_text'],
  ['media path', { descriptionEn: 'media/cp/skill.webp' }, 'url_in_text'],
  ['future key', { futureLink: 'plain' }, 'url_changed'],
])('requires review for URL-bearing %s in a changed entry', (_name, fields, reason) => {
  expect(reviewReasons({ baseSiteText: site(), headSiteText: site(fields), baseItemsText: '[]', headItemsText: '[]' })).toContain(reason);
});
