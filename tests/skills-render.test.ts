import { readFileSync } from 'node:fs';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error .astro modules have no type declarations in tsconfig.json (deferred class, see HANDOFF N5); vitest loads them.
import Library from '../src/components/Library.astro';
// @ts-expect-error .astro modules have no type declarations in tsconfig.json (deferred class, see HANDOFF N5); vitest loads them.
import SkillCard from '../src/components/SkillCard.astro';
import { t, type Lang } from '../src/i18n';
import type { CpLanguage, CpSite, CpSkill } from '../src/lib/cp/site-data';
import {
  formatSkillDate,
  githubRepoHref,
  skillDetailPath,
  skillDetailRoutes,
  skillsIndexPath,
  skillsIndexRoutes,
  skillsStarsPath,
} from '../src/lib/cp/skill-routes';
import { formatViews } from '../src/lib/format';
import type { Item } from '../src/lib/types';
import { siteUrl } from '../src/lib/site-url.mjs';
// @ts-expect-error .astro modules have no type declarations in tsconfig.json (deferred class, see HANDOFF N5); vitest loads them.
import DetailPage from '../src/pages/[lang]/skills/[slug].astro';
// @ts-expect-error .astro modules have no type declarations in tsconfig.json (deferred class, see HANDOFF N5); vitest loads them.
import IndexPage from '../src/pages/[lang]/skills/index.astro';
// @ts-expect-error .astro modules have no type declarations in tsconfig.json (deferred class, see HANDOFF N5); vitest loads them.
import StarsPage from '../src/pages/[lang]/skills/stars.astro';
import fixture from './fixtures/items.sample.json';

const items = fixture as Item[];
const AR_TEXT = 'وصف عربي';
const SCRIPT = '<script>alert(1)</script>';
const IMG = '<img src=x onerror=alert(1)>';
const BIDI = '‮';
const REL = 'rel="noopener noreferrer nofollow ugc"';

let container: Awaited<ReturnType<typeof AstroContainer.create>>;
beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: siteUrl(process.env.SITE_URL), trailingSlash: 'always' } });
});

let next = 0;
function skill(name: string, over: Partial<CpSkill> = {}): CpSkill {
  const language: CpLanguage = over.language ?? 'en_ar';
  return {
    id: `sk_${String.fromCharCode(65 + (next++ % 26)).repeat(26)}`,
    repoOwner: 'owner',
    repoName: name,
    displayName: `Skill ${name}`,
    descriptionEn: language === 'ar' ? null : `English about ${name}.`,
    descriptionAr: language === 'en' ? null : AR_TEXT,
    category: 'agents',
    tags: ['claude', 'mcp'],
    licenseSpdx: 'MIT',
    stars: 1234,
    forks: 56,
    pushedAt: '2026-11-01T12:30:00Z',
    archived: false,
    isFork: false,
    homepageUrl: 'https://example.com/docs',
    installCommand: 'npx skills add owner/repo',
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
const request = (path: string): Request => new Request(`https://example.test${path}`);
const render = (component: Parameters<typeof container.renderToString>[0], options: Parameters<typeof container.renderToString>[1]) =>
  container.renderToString(component, options);

async function detail(cp: CpSite, lang: Lang, slug: string): Promise<string> {
  const route = skillDetailRoutes(cp).find((entry) => entry.params.lang === lang && entry.params.slug === slug);
  if (route === undefined) throw new Error(`no skill route ${lang}/${slug}`);
  return render(DetailPage, { params: route.params, props: route.props, request: request(skillDetailPath(lang, slug)) });
}
async function listing(cp: CpSite, lang: Lang, page: 'latest' | 'stars'): Promise<string> {
  const route = skillsIndexRoutes(cp).find((entry) => entry.params.lang === lang);
  if (route === undefined) throw new Error(`no skills index ${lang}`);
  const path = page === 'latest' ? skillsIndexPath(lang) : skillsStarsPath(lang);
  return render(page === 'latest' ? IndexPage : StarsPage, { params: route.params, props: route.props, request: request(path) });
}
const anchorWith = (html: string, href: string): string => {
  const tag = [...html.matchAll(/<a\b[^>]*>/gu)].map((match) => match[0]).find((candidate) => candidate.includes(`href="${href}"`));
  expect(tag, href).toBeDefined();
  return tag ?? '';
};
const cardSlugs = (html: string, lang: Lang): string[] =>
  [...html.matchAll(new RegExp(`href="/${lang}/skills/([a-z0-9._-]+)/"`, 'gu'))].map((match) => match[1]).filter((slug) => slug !== 'stars');

describe.each(['en', 'ar'] as const)('the skill detail page in %s', (lang: Lang) => {
  const entry = skill('repo');
  const cp = site([entry]);

  it('has exactly one ember, the rebuilt GitHub link and safe external links, no frames', async () => {
    const html = await detail(cp, lang, 'owner-repo');
    expect(html.match(/\bbtn-ember\b/gu)).toHaveLength(1);
    const github = anchorWith(html, githubRepoHref(entry));
    expect(github).toContain('btn-ember');
    expect(github).toContain(REL);
    expect(github).toContain('target="_blank"');
    expect(html).toContain(t(lang, 'skills.github'));
    const home = anchorWith(html, 'https://example.com/docs');
    expect(home).toContain(REL);
    expect(home).toContain('target="_blank"');
    expect(home).not.toContain('btn-ember');
    expect(html).toContain(t(lang, 'skills.homepage'));
    expect(html).not.toMatch(/<(?:iframe|embed|object|frame|frameset)\b/iu);
    expect(html.match(/<h1\b/gu)).toHaveLength(1);
  });

  it('shows facts, licence, chips and the install command as text', async () => {
    const html = await detail(cp, lang, 'owner-repo');
    expect(html).toContain(formatViews(1234, lang));
    expect(html).toContain(formatViews(56, lang));
    expect(html).toContain(formatSkillDate('2026-11-01T12:30:00Z', lang));
    for (const key of ['skills.stars', 'skills.forks', 'skills.updated', 'skills.license', 'skills.install', 'skills.category', 'skills.tags'] as const) expect(html).toContain(t(lang, key));
    expect(html).toContain('MIT');
    for (const chip of ['agents', 'claude', 'mcp']) expect(html).toContain(`>${chip}<`);
    expect(html).toMatch(/<pre\b[^>]*><code\b[^>]*>npx skills add owner\/repo<\/code><\/pre>/u);
    expect(html).not.toContain(t(lang, 'skills.archived'));
    expect(html).not.toContain(`>${t(lang, 'skills.fork')}<`);
  });

  it('shows no licence, badges, and leaves out absent homepage and install', async () => {
    const bare = skill('bare', { licenseSpdx: null, archived: true, isFork: true, homepageUrl: null, installCommand: null, stars: null, forks: null, pushedAt: null });
    const html = await detail(site([bare]), lang, 'owner-bare');
    expect(html).toContain(t(lang, 'skills.noLicense'));
    expect(html).toContain(t(lang, 'skills.archived'));
    expect(html).toContain(`>${t(lang, 'skills.fork')}<`);
    expect(html.match(/rel="noopener noreferrer nofollow ugc"/gu)).toHaveLength(1);
    expect(html).not.toContain(`target="_blank">${t(lang, 'skills.homepage')}<`);
    expect(html).not.toContain(t(lang, 'skills.install'));
    expect(html).not.toContain('<pre');
    expect(html.match(/\bbtn-ember\b/gu)).toHaveLength(1);
  });

  it('sets lang and dir and never shows the other language text', async () => {
    const html = await detail(cp, lang, 'owner-repo');
    expect(html).toContain(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"`);
    if (lang === 'en') {
      expect(html).toContain('English about repo.');
      expect(html).not.toContain(AR_TEXT);
    } else {
      expect(html).toContain(AR_TEXT);
      expect(html).not.toContain('English about repo.');
    }
  });

  it('renders hostile text literally with no new element or attribute', async () => {
    const hostile = skill('hostile', {
      displayName: `${IMG} ${SCRIPT} a${BIDI}b`,
      descriptionEn: `${SCRIPT}\n${IMG}`,
      descriptionAr: `${SCRIPT}\n${IMG}`,
      tags: ['x"onmouseover="alert(1)', IMG],
      installCommand: `${SCRIPT} ${IMG}`,
    });
    const html = await detail(site([hostile]), lang, 'owner-hostile');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain(IMG);
    expect(html).not.toContain(SCRIPT);
    const bare = html.replace(/="[^"]*"/gu, '=""');
    for (const tag of bare.match(/<[a-zA-Z][^>]*>/gu) ?? []) expect(tag).not.toMatch(/\son[a-z]+\s*=/iu);
    expect(html).not.toMatch(/="[^"]*</u);
    expect(html).toContain(`a${BIDI}b`);
  });

  it('never says most used or most copied', async () => {
    expect(await detail(cp, lang, 'owner-repo')).not.toMatch(/most[\s -]*(?:used|copied)/iu);
  });
});

describe('an Arabic page with no Arabic description', () => {
  it('omits the description block and shows no English text', async () => {
    const entry = skill('quiet', { descriptionEn: 'English only text.', descriptionAr: '' });
    const html = await detail(site([entry]), 'ar', 'owner-quiet');
    expect(html).not.toContain('skill-desc');
    expect(html).not.toContain('English only text.');
  });
});

describe.each(['en', 'ar'] as const)('the Latest and Stars pages in %s', (lang: Lang) => {
  const old = skill('old-popular', { pushedAt: '2026-01-01T00:00:00Z', stars: 900 });
  const fresh = skill('fresh-quiet', { pushedAt: '2026-11-20T00:00:00Z', stars: 3 });
  const hidden = skill('not-placed', { placeSkillsPage: false });
  const cp = site([old, fresh, hidden]);

  it('lists the same placed set in each order, with no ember and one active sort link', async () => {
    const latest = await listing(cp, lang, 'latest');
    const stars = await listing(cp, lang, 'stars');
    expect(cardSlugs(latest, lang)).toEqual(['owner-fresh-quiet', 'owner-old-popular']);
    expect(cardSlugs(stars, lang)).toEqual(['owner-old-popular', 'owner-fresh-quiet']);
    for (const [html, active, inactive] of [[latest, skillsIndexPath(lang), skillsStarsPath(lang)], [stars, skillsStarsPath(lang), skillsIndexPath(lang)]] as const) {
      expect(html).not.toContain('btn-ember');
      const sort = html.match(/<nav\b[^>]*\bskills-sort\b[\s\S]*?<\/nav>/u)?.[0] ?? '';
      expect(sort.match(/aria-current="page"/gu)).toHaveLength(1);
      expect(anchorWith(sort, active)).toContain('aria-current="page"');
      expect(anchorWith(sort, inactive)).not.toContain('aria-current');
      expect(html).toContain(t(lang, 'skills.sortLabel'));
      expect(html).toContain(t(lang, 'skills.sortLatest'));
      expect(html).toContain(t(lang, 'skills.sortStars'));
      expect(html).toContain(t(lang, 'skills.title'));
      expect(html.match(/<h1\b/gu)).toHaveLength(1);
      expect(html).not.toMatch(/<(?:iframe|embed|object|frame)\b/iu);
      expect(html.match(/<main\b[\s\S]*?<\/main>/u)?.[0] ?? '').not.toMatch(/<script\b/iu);
      expect(html).toContain(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"`);
    }
  });

  it('renders a card as text with a link to the detail page and no ember', async () => {
    const html = await render(SkillCard, { props: { lang, skill: old } });
    expect(html).toMatch(/<li\b[^>]*class="[^"]*\bcard\b[^"]*\bskill-card\b/u);
    expect(html).toContain(`href="${skillDetailPath(lang, 'owner-old-popular')}"`);
    expect(html).toContain('>agents<');
    expect(html).not.toContain('btn-ember');
    expect(html).not.toContain('<img');
  });
});

describe('hreflang and the language switch', () => {
  const hreflangs = (html: string): string[] => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)"/gu)].map((match) => match[1]);

  it('emits only en and x-default for an en-only skill and switches to the Arabic home', async () => {
    const html = await detail(site([skill('en-only', { language: 'en' })]), 'en', 'owner-en-only');
    expect(hreflangs(html)).toEqual(['en', 'x-default']);
    expect(html).toContain('class="lang-link" href="/ar/"');
  });

  it('emits only ar and x-default for an ar-only skill and switches to the English skills index when built', async () => {
    const html = await detail(site([skill('ar-only', { language: 'ar' }), skill('en-only', { language: 'en' })]), 'ar', 'owner-ar-only');
    expect(hreflangs(html)).toEqual(['ar', 'x-default']);
    expect(html).toContain('class="lang-link" href="/en/skills/"');
  });

  it('keeps both alternates and the same-path switch for an en_ar skill', async () => {
    const html = await detail(site([skill('both')]), 'en', 'owner-both');
    expect(hreflangs(html)).toEqual(['en', 'ar', 'x-default']);
    expect(html).toContain('class="lang-link" href="/ar/skills/owner-both/"');
  });
});

describe('the home teaser', () => {
  const four = ['a', 'b', 'c', 'd'].map((name) => skill(`home-${name}`, { placeHome: true }));

  it.each(['en', 'ar'] as const)('adds a skills row after templates with a link to the index and no ember in %s', async (lang) => {
    const html = await render(Library, { props: { lang, items, skills: four, skillsHref: skillsIndexPath(lang) } });
    expect(html).not.toContain('btn-ember');
    expect(html).toContain(t(lang, 'skills.featured'));
    expect([...html.matchAll(/<li\b[^>]*class="[^"]*\bskill-card\b/gu)]).toHaveLength(4);
    expect(html).toContain(`href="${skillsIndexPath(lang)}"`);
    expect(html).toContain(t(lang, 'skills.all'));
  });

  it('renders nothing extra when the teaser is empty or absent', async () => {
    const plain = await render(Library, { props: { lang: 'en', items } });
    expect(await render(Library, { props: { lang: 'en', items, skills: [] } })).toBe(plain);
    expect(plain).not.toContain('skill-card');
  });
});

describe('the new sources (13m)', () => {
  const read = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const files = [
    'src/components/SkillCard.astro',
    'src/pages/[lang]/skills/index.astro',
    'src/pages/[lang]/skills/stars.astro',
    'src/pages/[lang]/skills/[slug].astro',
    'src/lib/cp/skill-routes.ts',
    'src/styles/skills.css',
  ];

  it('are ASCII, LF, text only and free of banned phrases', () => {
    for (const path of files) {
      const source = read(path);
      expect(source, path).not.toMatch(/[^\x00-\x7F]/u);
      expect(source, path).not.toContain('\r');
      expect(source, path).not.toMatch(/set:html|innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|<script/u);
      expect(source, path).not.toMatch(/<(?:iframe|embed|object|frame)\b/iu);
      expect(source, path).not.toMatch(/most[\s-]*(?:used|copied)/iu);
    }
  });

  it('keep the CSS to existing tokens with the pre-line description rule', () => {
    const css = read('src/styles/skills.css');
    expect(css).toContain('white-space: pre-line');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|font-family|@font-face|@import/u);
    for (const line of css.split('\n')) {
      if (/^\s*(?:padding|margin|gap|inset|border-radius)[\w-]*\s*:/u.test(line)) expect(line, line).not.toMatch(/\d+(?:px|rem|em)\b/u);
    }
  });

  it('build paths from the pure routes and pass only built links to href', () => {
    expect(read('src/pages/[lang]/skills/[slug].astro')).toContain('skillDetailRoutes(loadCpSite())');
    expect(read('src/pages/[lang]/skills/index.astro')).toContain('skillsIndexRoutes(loadCpSite())');
    expect(read('src/pages/[lang]/skills/stars.astro')).toContain('skillsIndexRoutes(loadCpSite())');
    for (const path of files.slice(0, 4)) {
      for (const match of read(path).matchAll(/\b(?:href|src)=\{(.*?)\}(?=[\s/>])/gu)) {
        expect(match[1], `${path}: ${match[0]}`).toMatch(/^(?:githubRepoHref\(skill\)|skill\.homepageUrl|skillDetailPath\(lang, skillSlug\(skill\)\)|[A-Za-z]*(?:Path|Href)[A-Za-z]*(?:\([^)]*\))?)$/u);
      }
    }
  });
});
