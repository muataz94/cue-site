import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { CpLanguage, CpSite, CpSkill } from '../src/lib/cp/site-data';
import {
  formatSkillDate,
  githubRepoHref,
  homeSkills,
  skillDescription,
  skillDetailPath,
  skillDetailRoutes,
  skillSlug,
  skillsByLatest,
  skillsByStars,
  skillsFor,
  skillsIndexPath,
  skillsIndexRoutes,
  skillsPage,
  skillsStarsPath,
} from '../src/lib/cp/skill-routes';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('builds a lower-case repository slug', () => {
  expect(skillSlug({ repoOwner: 'Cue-Owner', repoName: 'Skill-Repo' })).toBe('cue-owner-skill-repo');
});

let next = 0;
const ID = (): string => `sk_${String.fromCharCode(65 + (next++ % 26)).repeat(26)}`;
function skill(name: string, over: Partial<CpSkill> = {}): CpSkill {
  const language: CpLanguage = over.language ?? 'en_ar';
  return {
    id: ID(),
    repoOwner: 'owner',
    repoName: name,
    displayName: `Skill ${name}`,
    descriptionEn: language === 'ar' ? null : `About ${name}.`,
    descriptionAr: language === 'en' ? null : '\u0648\u0635\u0641',
    category: 'agents',
    tags: ['claude'],
    licenseSpdx: 'MIT',
    stars: 10,
    forks: 1,
    pushedAt: '2026-11-01T00:00:00Z',
    archived: false,
    isFork: false,
    homepageUrl: null,
    installCommand: null,
    placeSkillsPage: true,
    placeHome: false,
    language,
    pinned: false,
    sortOrder: 0,
    rev: 1,
    ...over,
  };
}
const site = (skills: CpSkill[]): CpSite => ({ version: 1, youtube: { autoPublish: false }, prompts: [], skills, templates: [] });
const slugs = (list: CpSkill[]): string[] => list.map(skillSlug);

describe('the placement and language matrix (P1)', () => {
  const languages: CpLanguage[] = ['en_ar', 'en', 'ar'];
  const cases = languages.flatMap((language) => [false, true].flatMap((page) => [false, true].map((home) => ({ language, page, home }))));
  const all = cases.map((entry, index) => skill(`r${index}-${entry.language}-${entry.page ? 'p' : 'x'}-${entry.home ? 'h' : 'x'}`, { language: entry.language, placeSkillsPage: entry.page, placeHome: entry.home }));
  const cp = site(all);

  it.each(['en', 'ar'] as const)('builds a detail page for every skill in %s and lists only placed ones', (lang) => {
    const inLang = all.filter((entry) => entry.language === 'en_ar' || entry.language === lang);
    expect(new Set(slugs(skillsFor(lang, cp)))).toEqual(new Set(slugs(inLang)));
    expect(new Set(slugs(skillsPage(lang, cp)))).toEqual(new Set(slugs(inLang.filter((entry) => entry.placeSkillsPage))));
    expect(new Set(slugs(homeSkills(lang, cp)))).toEqual(new Set(slugs(inLang.filter((entry) => entry.placeHome))));
    const detail = skillDetailRoutes(cp).filter((route) => route.params.lang === lang).map((route) => route.params.slug);
    expect(new Set(detail)).toEqual(new Set(slugs(inLang)));
    const other = all.filter((entry) => entry.language !== 'en_ar' && entry.language !== lang);
    for (const entry of other) expect(detail).not.toContain(skillSlug(entry));
  });

  it('builds the index and stars routes only for a language with a placed skill', () => {
    const enOnly = site([skill('one', { language: 'en' }), skill('two', { language: 'ar', placeSkillsPage: false })]);
    expect(skillsIndexRoutes(enOnly).map((route) => route.params.lang)).toEqual(['en']);
    expect(skillsIndexRoutes(site([skill('none', { placeSkillsPage: false })]))).toEqual([]);
    expect(skillsIndexRoutes(site([]))).toEqual([]);
  });

  it('shows at most 4 home skills in Latest order and none when empty', () => {
    const many = Array.from({ length: 6 }, (_, index) => skill(`home${index}`, { placeHome: true, pushedAt: `2026-11-0${index + 1}T00:00:00Z` }));
    expect(slugs(homeSkills('en', site(many)))).toEqual(['owner-home5', 'owner-home4', 'owner-home3', 'owner-home2']);
    expect(homeSkills('en', site([skill('quiet')]))).toEqual([]);
  });
});

describe('Latest and Stars order (P2)', () => {
  const a = skill('a', { pushedAt: '2026-10-01T00:00:00Z', stars: 5 });
  const b = skill('b', { pushedAt: '2026-12-01T00:00:00Z', stars: null });
  const c = skill('c', { pushedAt: null, stars: 50 });
  const d = skill('d', { pushedAt: '2026-10-01T00:00:00Z', stars: 5 });
  const pin = skill('z-pinned', { pinned: true, pushedAt: null, stars: null });
  const list = [a, b, c, d, pin];

  it('orders Latest by pinned, pushedAt (null last), then slug', () => {
    expect(slugs(skillsByLatest(list))).toEqual(['owner-z-pinned', 'owner-b', 'owner-a', 'owner-d', 'owner-c']);
  });

  it('orders Stars by pinned, stars (null last), then slug, and ignores sortOrder', () => {
    const sorted = skillsByStars(list.map((entry, index) => ({ ...entry, sortOrder: 100 - index })));
    expect(slugs(sorted)).toEqual(['owner-z-pinned', 'owner-c', 'owner-a', 'owner-d', 'owner-b']);
  });

  it('never mutates its input and lists the same set on both pages', () => {
    const copy = [...list];
    skillsByLatest(list);
    skillsByStars(list);
    expect(list).toEqual(copy);
    const route = skillsIndexRoutes(site(list)).find((entry) => entry.params.lang === 'en');
    expect(new Set(slugs(route?.props.latest ?? []))).toEqual(new Set(slugs(route?.props.stars ?? [])));
    expect(slugs(route?.props.latest ?? [])).toEqual(slugs(skillsByLatest(list)));
    expect(slugs(route?.props.stars ?? [])).toEqual(slugs(skillsByStars(list)));
  });
});

describe('slugs and links', () => {
  it('fails the build on a slug collision, naming both ids', () => {
    const first = skill('Same', { repoOwner: 'Owner' });
    const second = skill('same', { repoOwner: 'owner' });
    expect(() => skillDetailRoutes(site([first, second]))).toThrow(`Skill slug collision: owner-same (${first.id}, ${second.id})`);
  });

  it('can never produce the stars page slug', () => {
    expect(skillSlug({ repoOwner: 'stars', repoName: 'x' })).toContain('-');
    expect(skillDetailPath('en', skillSlug({ repoOwner: 's', repoName: 'tars' }))).not.toBe(skillsStarsPath('en'));
    expect(skillsStarsPath('en')).toBe('/en/skills/stars/');
    expect(skillsIndexPath('ar')).toBe('/ar/skills/');
    expect(skillDetailPath('en', 'owner-repo')).toBe('/en/skills/owner-repo/');
  });

  it('rebuilds the GitHub link from the exported names and refuses names that do not survive the parser', () => {
    expect(githubRepoHref(skill('repo.js', { repoOwner: 'Some-Owner' }))).toBe('https://github.com/Some-Owner/repo.js');
    expect(() => githubRepoHref(skill('repo', { repoOwner: 'evil/../x' }))).toThrow();
    expect(() => githubRepoHref(skill('repo?x=1'))).toThrow();
  });
});

describe('languages, switch and text', () => {
  it('advertises only built languages and switches to the other index or home', () => {
    const enOnly = skill('en-only', { language: 'en' });
    const arPlaced = skill('ar-placed', { language: 'ar' });
    const routes = skillDetailRoutes(site([enOnly, arPlaced]));
    const en = routes.find((route) => route.params.slug === 'owner-en-only');
    expect(en?.props.languages).toEqual(['en']);
    expect(en?.props.switchHref).toBe('/ar/skills/');
    const lonely = skillDetailRoutes(site([enOnly])).find((route) => route.params.slug === 'owner-en-only');
    expect(lonely?.props.switchHref).toBe('/ar/');
    const both = skillDetailRoutes(site([skill('both')])).find((route) => route.params.lang === 'ar');
    expect(both?.props.languages).toEqual(['en', 'ar']);
    expect(both?.props.switchHref).toBeUndefined();
  });

  it('uses only the page language description and treats empty as absent', () => {
    const entry = skill('text', { descriptionEn: 'English', descriptionAr: '\u0639\u0631\u0628\u064a' });
    expect(skillDescription(entry, 'en')).toBe('English');
    expect(skillDescription(entry, 'ar')).toBe('\u0639\u0631\u0628\u064a');
    expect(skillDescription(skill('none', { descriptionAr: '' }), 'ar')).toBe('');
    expect(skillDescription(skill('null', { language: 'en' }), 'ar')).toBe('');
  });

  it('formats the last update as a UTC calendar date in the page language with latin digits', () => {
    expect(formatSkillDate('2026-11-01T23:30:00Z', 'en')).toBe('Nov 1, 2026');
    expect(formatSkillDate('2026-11-01T23:30:00Z', 'ar')).toMatch(/1/u);
    expect(formatSkillDate('2026-11-01T23:30:00Z', 'ar')).toMatch(/2026/u);
  });
});
