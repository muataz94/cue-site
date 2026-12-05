import { describe, expect, it } from 'vitest';
import { cleanText } from '../src/lib/clean-text';
import en from '../src/i18n/en.json';
import ar from '../src/i18n/ar.json';
import {
  LANGS,
  dirFor,
  isLang,
  otherLang,
  switchLangPath,
  t,
  type TranslationKey,
} from '../src/i18n';
import { SOCIAL_LINKS } from '../src/lib/site';

const expectedKeys = [
  'a11y.homeLink',
  'a11y.skip',
  'a11y.toTop',
  'brand.name',
  'breadcrumb.label',
  'card.views',
  'category.all',
  'category.asmr',
  'category.other',
  'category.portrait',
  'category.product',
  'category.ugc',
  'category.wildlife',
  'categoryPage.description',
  'categoryPage.intro',
  'demo.label',
  'demo.open',
  'demo.pick',
  'faq.a1',
  'faq.a2',
  'faq.a3',
  'faq.heading',
  'faq.q1',
  'faq.q2',
  'faq.q3',
  'footer.follow',
  'footer.tagline',
  'footer.toTop',
  'header.follow',
  'header.followShort',
  'hero.cta',
  'hero.line1',
  'hero.line2',
  'hero.line3',
  'hero.sub',
  'home.description',
  'home.heading',
  'home.title',
  'lang.label',
  'lang.switchTo',
  'lang.switchToLabel',
  'library.categories',
  'library.count',
  'library.empty',
  'library.intro',
  'library.sortLabel',
  'library.sortLatest',
  'library.sortViews',
  'nav.label',
  'nav.library',
  'notFound.body',
  'notFound.cta',
  'notFound.heading',
  'notFound.home',
  'notFound.title',
  'og.imageAlt',
  'prompt.category',
  'prompt.copied',
  'prompt.copy',
  'prompt.copyFailed',
  'prompt.description',
  'prompt.label',
  'prompt.model',
  'prompt.note',
  'prompt.related',
  'prompt.views',
  'prompt.watch',
  'skills.all',
  'skills.archived',
  'skills.category',
  'skills.featured',
  'skills.fork',
  'skills.forks',
  'skills.github',
  'skills.homepage',
  'skills.install',
  'skills.lead',
  'skills.license',
  'skills.noLicense',
  'skills.sortLabel',
  'skills.sortLatest',
  'skills.sortStars',
  'skills.stars',
  'skills.tags',
  'skills.title',
  'skills.updated',
  'social.facebook',
  'social.instagram',
  'social.tiktok',
  'social.youtube',
  'templates.all',
  'templates.cat.blog',
  'templates.cat.dashboard',
  'templates.cat.docs',
  'templates.cat.landing',
  'templates.cat.other',
  'templates.cat.portfolio',
  'templates.cat.store',
  'templates.download',
  'templates.featured',
  'templates.github',
  'templates.lead',
  'templates.license',
  'templates.preview',
  'templates.shotDesktop',
  'templates.shotPhone',
  'templates.size',
  'templates.title',
  'video.frameTitle',
  'video.play',
] as const;

const aiNames = [
  'chatgpt',
  'openai',
  'gpt',
  'claude',
  'anthropic',
  'gemini',
  'veo',
  'sora',
  'midjourney',
  'runway',
  'kling',
  'flux',
  'nano banana',
  'copilot',
  'codex',
];

// Arabic forms of the copy rules: diacritics and tatweel removed, alef forms unified.
function normalizeArabic(value: string): string {
  return value
    .replace(/[\u064b-\u0652\u0670\u0640]/gu, '')
    .replace(/[\u0622\u0623\u0625]/gu, '\u0627');
}

// "the most used/utilised/copied"
const arabicBannedStems = [
  '\u0627\u0644\u0627\u0643\u062b\u0631 \u0627\u0633\u062a\u062e\u062f\u0627\u0645',
  '\u0627\u0644\u0627\u0643\u062b\u0631 \u0627\u0633\u062a\u0639\u0645\u0627\u0644',
  '\u0627\u0644\u0627\u0643\u062b\u0631 \u0646\u0633\u062e',
];

// ChatGPT, GPT, OpenAI, Claude, Anthropic, Gemini, Midjourney, Runway, Kling, Nano Banana, Copilot, Codex
const arabicAiNames = [
  '\u0634\u0627\u062a \u062c\u064a \u0628\u064a \u062a\u064a',
  '\u062c\u064a \u0628\u064a \u062a\u064a',
  '\u0627\u0648\u0628\u0646 \u0627\u064a',
  '\u0643\u0644\u0648\u062f',
  '\u0627\u0646\u062b\u0631\u0648\u0628\u064a\u0643',
  '\u062c\u064a\u0645\u064a\u0646\u064a',
  '\u0645\u064a\u062f\u062c\u0648\u0631\u0646\u064a',
  '\u0631\u0646\u0648\u0627\u064a',
  '\u0643\u0644\u064a\u0646\u063a',
  '\u0646\u0627\u0646\u0648 \u0628\u0646\u0627\u0646\u0627',
  '\u0643\u0648\u0628\u0627\u064a\u0644\u0648\u062a',
  '\u0643\u0648\u062f\u0643\u0633',
];

describe('translation dictionaries', () => {
  it('has the exact same sorted key set in both languages', () => {
    const enKeys = Object.keys(en);
    const arKeys = Object.keys(ar);

    expect(enKeys).toEqual([...enKeys].sort());
    expect(arKeys).toEqual([...arKeys].sort());
    expect(enKeys).toEqual(arKeys);
    expect(enKeys).toEqual(expectedKeys);
  });

  it('translates the library label into distinct Arabic copy', () => {
    expect(t('ar', 'nav.library')).not.toBe('');
    expect(t('ar', 'nav.library')).not.toBe(t('en', 'nav.library'));
  });

  it('throws for missing and inherited property names', () => {
    expect(() => t('en', 'missing.key' as TranslationKey)).toThrow(
      'Missing translation: en:missing.key',
    );
    expect(() => t('en', 'constructor' as TranslationKey)).toThrow(
      'Missing translation: en:constructor',
    );
  });

  it('keeps all copy trimmed, safe, neutral and genuinely translated', () => {
    const bannedPhrases = [
      'most used',
      'most copied',
      '\u0627\u0644\u0623\u0643\u062b\u0631 \u0627\u0633\u062a\u062e\u062f\u0627\u0645\u064b\u0627',
      '\u0627\u0644\u0623\u0643\u062b\u0631 \u0646\u0633\u062e\u064b\u0627',
    ];

    for (const key of expectedKeys) {
      for (const value of [en[key], ar[key]]) {
        const lower = value.toLocaleLowerCase('en');
        expect(value.length).toBeGreaterThan(0);
        expect(value).toBe(value.trim());
        expect(cleanText(value)).toBe(value);
        expect(bannedPhrases.some((phrase) => lower.includes(phrase))).toBe(false);
        expect(aiNames.some((name) => lower.includes(name))).toBe(false);
        expect(value).not.toMatch(/[0-9]/);
        expect(value, key).not.toMatch(/most[\s\u00a0-]*(?:used|copied)/i);
        expect(value, key).not.toMatch(/[\u0660-\u0669\u06f0-\u06f9]/u);
        expect(value, key).not.toMatch(/[\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/u);
        const arabic = normalizeArabic(value);
        expect(arabicBannedStems.some((stem) => arabic.includes(stem)), key).toBe(false);
        expect(arabicAiNames.some((name) => arabic.includes(name)), key).toBe(false);
      }
      if (key !== 'brand.name') expect(ar[key]).not.toBe(en[key]);
    }
  });
});

describe('brand names in Arabic copy', () => {
  it('keeps Cue and Cue Clips in Latin script, as the wordmark and prototype do', () => {
    // U+0643 U+064A U+0648 is the transliteration of "Cue".
    for (const key of expectedKeys) {
      expect(ar[key], key).not.toContain('\u0643\u064a\u0648');
      if (en[key].includes('Cue Clips')) expect(ar[key], key).toContain('Cue Clips');
      else if (en[key].includes('Cue')) expect(ar[key], key).toContain('Cue');
    }
  });
});

describe('language helpers', () => {
  it('recognizes only supported languages and directions', () => {
    expect(LANGS).toEqual(['en', 'ar']);
    expect(isLang('en')).toBe(true);
    expect(isLang('ar')).toBe(true);
    expect(isLang('EN')).toBe(false);
    expect(isLang('other')).toBe(false);
    expect(dirFor('en')).toBe('ltr');
    expect(dirFor('ar')).toBe('rtl');
    expect(otherLang('en')).toBe('ar');
    expect(otherLang('ar')).toBe('en');
  });

  it.each([
    ['/en/', 'ar', '/ar/'],
    ['/en/p/fox-abc123/', 'ar', '/ar/p/fox-abc123/'],
    ['/ar/c/ugc/', 'en', '/en/c/ugc/'],
    ['/en', 'ar', '/ar/'],
    ['/', 'ar', '/ar/'],
    ['/other/', 'ar', '/ar/'],
  ] as const)('switches %s to %s as %s', (pathname, target, expected) => {
    expect(switchLangPath(pathname, target)).toBe(expected);
  });
});

describe('social links', () => {
  it('contains four approved HTTPS hosts with valid label keys', () => {
    expect(SOCIAL_LINKS).toHaveLength(4);
    expect(SOCIAL_LINKS.map((link) => link.id)).toEqual([
      'youtube',
      'instagram',
      'tiktok',
      'facebook',
    ]);
    expect(SOCIAL_LINKS.map((link) => new URL(link.url).host)).toEqual([
      'www.youtube.com',
      'www.instagram.com',
      'www.tiktok.com',
      'www.facebook.com',
    ]);
    for (const link of SOCIAL_LINKS) {
      expect(new URL(link.url).protocol).toBe('https:');
      expect(Object.hasOwn(en, link.labelKey)).toBe(true);
    }
  });
});
