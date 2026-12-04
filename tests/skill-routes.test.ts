import { beforeAll, expect, it, vi } from 'vitest';
import { skillSlug } from '../src/lib/cp/skill-routes';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('builds a lower-case repository slug', () => {
  expect(skillSlug({ repoOwner: 'Cue-Owner', repoName: 'Skill-Repo' })).toBe('cue-owner-skill-repo');
});
