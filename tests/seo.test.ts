import { describe, expect, it } from 'vitest';
import { switchLangPath } from '../src/i18n';
import { OG_IMAGE, absoluteUrl, alternateUrls, metaText, ogImagePath, ogLocale, requireSite } from '../src/lib/seo';
import { DEFAULT_SITE_URL, siteUrl } from '../src/lib/site-url.mjs';
import type { Item } from '../src/lib/types';
import fixture from './fixtures/items.sample.json';

const items = fixture as Item[];

describe('site URL setting', () => {
  it('defaults to the deployed origin without a trailing slash', () => {
    expect(DEFAULT_SITE_URL).toBe('https://cue.muatazthaaer.workers.dev');
    expect(siteUrl(undefined)).toBe(DEFAULT_SITE_URL);
    expect(siteUrl('')).toBe(DEFAULT_SITE_URL);
    expect(siteUrl('   ')).toBe(DEFAULT_SITE_URL);
  });

  it('normalises a real origin to no trailing slash', () => {
    expect(siteUrl('https://cue-site.example.workers.dev/')).toBe('https://cue-site.example.workers.dev');
    expect(siteUrl('https://Cue.Example')).toBe('https://cue.example');
    expect(siteUrl(' https://cue.example ')).toBe('https://cue.example');
  });

  it.each([
    'http://cue.example',
    'https://cue.example/sub/',
    'https://cue.example/?x=1',
    'https://cue.example/#x',
    'https://user:pass@cue.example',
    'javascript:alert(1)',
    'cue.example',
    '//cue.example',
  ])('rejects %s', (value) => {
    expect(() => siteUrl(value)).toThrow();
  });
});

describe('absoluteUrl', () => {
  it('joins the origin and path without a double slash, with or without a trailing slash on the site', () => {
    for (const site of ['https://cue.example', 'https://cue.example/', new URL('https://cue.example/')]) {
      expect(absoluteUrl(site, '/en/')).toBe('https://cue.example/en/');
      expect(absoluteUrl(site, '/ar/p/x-sample00001/')).toBe('https://cue.example/ar/p/x-sample00001/');
      expect(absoluteUrl(site, '/og-default.png')).toBe('https://cue.example/og-default.png');
    }
  });

  it.each(['en/', '', '//evil.example/', '/en//', 'https://evil.example/', '/en/\\x', '/en/ x/', '/en/?q', '/en/#x'])(
    'throws for the bad path %j',
    (path) => {
      expect(() => absoluteUrl('https://cue.example', path)).toThrow();
    },
  );
});

describe('alternateUrls', () => {
  it.each([
    ['/en/', '/en/', '/ar/'],
    ['/ar/', '/en/', '/ar/'],
    ['/en/p/x-sample00001/', '/en/p/x-sample00001/', '/ar/p/x-sample00001/'],
    ['/ar/c/ugc/', '/en/c/ugc/', '/ar/c/ugc/'],
  ])('pairs %s with both languages and x-default English', (path, en, ar) => {
    expect(switchLangPath(path, 'en')).toBe(en);
    expect(alternateUrls('https://cue.example/', path)).toEqual({
      en: `https://cue.example${en}`,
      ar: `https://cue.example${ar}`,
      xDefault: `https://cue.example${en}`,
    });
  });

  it.each(['/', '/fr/', '/en', '/og-default.png', 'en/'])('throws for a path that is not a language page (%s)', (path) => {
    expect(() => alternateUrls('https://cue.example', path)).toThrow();
  });
});

describe('Open Graph helpers', () => {
  it('uses the same-origin brand image for every page and item', () => {
    expect(ogImagePath()).toBe('/og-default.png');
    for (const item of items) expect(ogImagePath(item)).toBe('/og-default.png');
    expect(OG_IMAGE).toEqual({ width: 1200, height: 630 });
  });

  it('maps each language to its locale and the other as the alternate', () => {
    expect(ogLocale('en')).toEqual({ locale: 'en_US', alternate: 'ar_AR' });
    expect(ogLocale('ar')).toEqual({ locale: 'ar_AR', alternate: 'en_US' });
  });

  it('keeps < and > out of meta attribute text and leaves other text alone', () => {
    expect(metaText('<script>alert(1)</script> & "q" | Cue')).toBe('\u2039script\u203aalert(1)\u2039/script\u203a & "q" | Cue');
    expect(metaText('Perfume bottle | Cue')).toBe('Perfume bottle | Cue');
    expect(metaText('\u0628\u0631\u0648\u0645\u0628\u062a')).toBe('\u0628\u0631\u0648\u0645\u0628\u062a');
  });

  it('requires the configured site', () => {
    expect(requireSite(new URL('https://cue.example/')).href).toBe('https://cue.example/');
    expect(() => requireSite(undefined)).toThrow();
  });
});
