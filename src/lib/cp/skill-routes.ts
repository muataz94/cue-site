import { LANGS, otherLang, type Lang } from '../../i18n';
import type { CpSite, CpSkill } from './site-data';
import { parseGithubRepoUrl } from './validate';

// Pure route and text helpers for the public Skills pages (Task 13m), copied from template-routes.ts. Nothing here mutates its
// input. Every string in a CpSkill is untrusted: pages render it as text only.

export type LangLinks = { languages: Lang[]; switchHref: string | undefined };
export type SkillDetailRoute = {
  params: { lang: Lang; slug: string };
  props: { lang: Lang; skill: CpSkill; indexHref: string | undefined } & LangLinks;
};
export type SkillsIndexRoute = {
  params: { lang: Lang };
  props: { lang: Lang; latest: CpSkill[]; stars: CpSkill[] } & LangLinks;
};

export const skillsIndexPath = (lang: Lang): string => `/${lang}/skills/`;
export const skillsStarsPath = (lang: Lang): string => `/${lang}/skills/stars/`;
export const skillDetailPath = (lang: Lang, slug: string): string => `/${lang}/skills/${slug}/`;

// lower(owner) + '-' + lower(repo): it always contains '-', so it can never be the 'stars' page.
export const skillSlug = (skill: Pick<CpSkill, 'repoOwner' | 'repoName'>): string => `${skill.repoOwner.toLowerCase()}-${skill.repoName.toLowerCase()}`;

const bySlug = (a: CpSkill, b: CpSkill): number => {
  const left = skillSlug(a);
  const right = skillSlug(b);
  return left < right ? -1 : left > right ? 1 : 0;
};
// Descending with null last; ISO timestamps and counts both compare correctly this way.
const desc = <T extends string | number>(a: T | null, b: T | null): number => {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? 1 : -1;
};

// Latest: pinned, pushedAt (null last), slug. Stars: pinned, stars (null last), slug. sortOrder is not used on Skills pages.
export const skillsByLatest = (list: readonly CpSkill[]): CpSkill[] =>
  [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || desc(a.pushedAt, b.pushedAt) || bySlug(a, b));
export const skillsByStars = (list: readonly CpSkill[]): CpSkill[] =>
  [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || desc(a.stars, b.stars) || bySlug(a, b));

const inLanguage = (entry: CpSkill, lang: Lang): boolean => entry.language === 'en_ar' || entry.language === lang;

// Every exported skill in this language gets a detail page, whatever its placements.
export const skillsFor = (lang: Lang, cp: CpSite): CpSkill[] => skillsByLatest(cp.skills.filter((entry) => inLanguage(entry, lang)));
export const skillsPage = (lang: Lang, cp: CpSite): CpSkill[] => skillsFor(lang, cp).filter((entry) => entry.placeSkillsPage);
export const homeSkills = (lang: Lang, cp: CpSite): CpSkill[] => skillsFor(lang, cp).filter((entry) => entry.placeHome).slice(0, 4);

// A page that exists only in some languages must not advertise or link to a page that was not built.
function pageLanguages(lang: Lang, cp: CpSite, existsIn: (other: Lang) => boolean): LangLinks {
  const other = otherLang(lang);
  if (existsIn(other)) return { languages: [...LANGS], switchHref: undefined };
  return { languages: [lang], switchHref: skillsPage(other, cp).length > 0 ? skillsIndexPath(other) : `/${other}/` };
}

export function skillDetailRoutes(cp: CpSite): SkillDetailRoute[] {
  const seen = new Map<string, string>();
  for (const entry of cp.skills) {
    const slug = skillSlug(entry);
    const first = seen.get(slug);
    if (first !== undefined) throw new Error(`Skill slug collision: ${slug} (${first}, ${entry.id})`);
    seen.set(slug, entry.id);
  }
  return LANGS.flatMap((lang) => {
    const indexHref = skillsPage(lang, cp).length > 0 ? skillsIndexPath(lang) : undefined;
    return skillsFor(lang, cp).map((skill) => ({
      params: { lang, slug: skillSlug(skill) },
      props: { lang, skill, indexHref, ...pageLanguages(lang, cp, (other) => inLanguage(skill, other)) },
    }));
  });
}

// The Latest and Stars pages list the same placed set; they are built only for a language that has one.
export function skillsIndexRoutes(cp: CpSite): SkillsIndexRoute[] {
  return LANGS.filter((lang) => skillsPage(lang, cp).length > 0).map((lang) => {
    const listed = skillsPage(lang, cp);
    return {
      params: { lang },
      props: { lang, latest: skillsByLatest(listed), stars: skillsByStars(listed), ...pageLanguages(lang, cp, (other) => skillsPage(other, cp).length > 0) },
    };
  });
}

// Rebuilt from the exported names and re-parsed; a name that does not survive the parser fails the build.
export function githubRepoHref(skill: Pick<CpSkill, 'repoOwner' | 'repoName'>): string {
  const href = `https://github.com/${skill.repoOwner}/${skill.repoName}`;
  const parsed = parseGithubRepoUrl(href);
  if (parsed === null || parsed.owner !== skill.repoOwner || parsed.repo !== skill.repoName) throw new Error('Skill repository name failed validation');
  return href;
}

export const skillDescription = (entry: CpSkill, lang: Lang): string => (lang === 'ar' ? entry.descriptionAr : entry.descriptionEn) ?? '';

// A UTC calendar date in the page language with latin digits, the way formatViews picks its locale.
export const formatSkillDate = (iso: string, lang: Lang): string =>
  new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn' : 'en', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
