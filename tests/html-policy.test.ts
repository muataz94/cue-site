import { describe, expect, it } from 'vitest';
import { siteUrl } from '../src/lib/site-url.mjs';
import { expectHtmlPolicy, normalizeContainerScripts, PROJECT_ROOT } from './helpers/html-policy';

const site = siteUrl(process.env.SITE_URL);
const jsonLd = '{"@context":"https://schema.org","@type":"VideoObject","description":"\\u003c/script\\u003e x=\'javascript:1\'","embedUrl":"https://www.youtube-nocookie.com/embed/sample00001","thumbnailUrl":"https://i.ytimg.com/vi/sample00001/hqdefault.jpg"}';

describe('shared HTML media and link policy', () => {
  it.each([
    '<img src="/cue-mark-for-dark.svg" alt="">',
    '<img src="https://i.ytimg.com/vi/sample00001/hqdefault.jpg" alt="">',
    '<link rel="stylesheet" href="/_astro/index.css">',
    '<script type="module" src="/_astro/x.js"></script>',
    '<a href="https://www.youtube.com/watch?v=sample00001">x</a>',
    '<a href="/en/p/x-sample00001/">x</a>',
    '<a href="/ar/c/ugc/">x</a>',
  ])('accepts %s', (html) => {
    expect(() => expectHtmlPolicy(html)).not.toThrow();
  });

  it.each([
    '<img src="//evil.example/x.png" alt="">',
    '<img src="https://evil.example/x.png" alt="">',
    '<link rel="preconnect" href="//www.youtube-nocookie.com">',
    '<script src="//evil.example/x.js"></script>',
    '<a href="//evil.example/">x</a>',
    '<a href="https://evil.example/">x</a>',
    '<iframe src="https://www.youtube.com/embed/sample00001?autoplay=1"></iframe>',
    '<iframe srcdoc="x"></iframe>',
    '<video></video>',
    '<img srcset="/x.png 2x" src="/x.png" alt="">',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="//www.youtube.com/watch?v=sample00001">x</a>',
    '<a href="https://www.youtube.com/watch?v=sample00001&list=x">x</a>',
    '<iframe src="//www.youtube-nocookie.com/embed/sample00001?autoplay=1"></iframe>',
    '<img src="//i.ytimg.com/vi/sample00001/hqdefault.jpg" alt="">',
  ])('rejects %s', (html) => {
    expect(() => expectHtmlPolicy(html)).toThrow();
  });
});

describe('site metadata and JSON-LD exemptions', () => {
  it.each([
    `<link rel="canonical" href="${site}/en/">`,
    `<link rel="alternate" hreflang="ar" href="${site}/ar/p/x-sample00001/">`,
    `<link rel="alternate" hreflang="x-default" href="${site}/en/">`,
    `<meta property="og:image" content="${site}/og-default.png">`,
    `<meta property="og:url" content="${site}/ar/c/ugc/">`,
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta property="og:title" content="Note: a | Cue">',
    `<script type="application/ld+json">${jsonLd}</script>`,
  ])('accepts %s', (html) => {
    expect(() => expectHtmlPolicy(html)).not.toThrow();
  });

  it.each([
    '<link rel="canonical" href="https://evil.example/en/">',
    '<link rel="canonical" href="//evil.example/en/">',
    `<link rel="canonical" href="${site}.evil.example/en/">`,
    `<link rel="canonical" href="${site}">`,
    '<link rel="alternate" hreflang="ar" href="https://evil.example/ar/">',
    `<link rel="stylesheet" href="${site}/_astro/x.css">`,
    `<link rel="icon" href="${site}/favicon.svg">`,
    `<link rel="preload" href="${site}/x.woff2">`,
    `<link rel="canonical preload" href="${site}/x.woff2">`,
    `<script type="module" src="${site}/_astro/x.js"></script>`,
    `<img src="${site}/og-default.png" alt="">`,
    `<iframe src="${site}/en/"></iframe>`,
    '<meta property="og:image" content="https://evil.example/x.png">',
    '<meta property="og:image" content="//evil.example/x.png">',
    '<meta property="og:image" content="https://i.ytimg.com/vi/sample00001/hqdefault.jpg">',
    '<meta property="og:url" content="http://cue.example/en/">',
    '<script>alert(1)</script>',
    '<script type="module">import "/x.js"</script>',
    '<script type="text/javascript">alert(1)</script>',
    '<script type="importmap">{"imports":{}}</script>',
    '<script type="application/json">{}</script>',
    '<script type="APPLICATION/LD+JSON">{}</script>',
    '<script type="application/ld+json" src="/x.json"></script>',
    '<script type="application/ld+json" nonce="x">{}</script>',
    '<script type="application/ld+json" id="x">{}</script>',
    '<script type="application/ld+json">not json</script>',
    '<script type="application/ld+json">{"a":"<b>"}</script>',
    '<script type="application/ld+json">{}</script><script>alert(1)</script>',
    '<script type="application/ld+json">{}',
  ])('rejects %s', (html) => {
    expect(() => expectHtmlPolicy(html)).toThrow();
  });
});

// The Astro container API (used by seo-head) emits each hoisted <script> as the absolute
// filesystem path of its source module. On Linux that starts with "/" and passed the
// same-origin rule by accident; on Windows it starts with a drive letter and failed.
// The built site only ever has bundled /_astro/*.js, so the policy now rejects any
// unbundled `?astro&type=script` src, and only container test HTML is normalised.
describe('container-rendered hoisted scripts', () => {
  const tail = '/src/components/BackToTop.astro?astro&type=script&index=0&lang.ts';
  const script = (src: string) => `<script type="module" src="${src}"></script>`;
  const windowsRoot = 'E:/Cue Clips Website/cue-site';

  it.each([
    `${windowsRoot}${tail}`,
    `/home/u/cue-site${tail}`,
    `${PROJECT_ROOT}${tail}`,
    `/src/pages/[lang]/index.astro?astro&type=script&index=2&lang.ts`,
  ])('the policy alone rejects the raw container src %s', (src) => {
    expect(() => expectHtmlPolicy(script(src))).toThrow();
  });

  it.each([
    [windowsRoot, tail],
    ['e:/Cue Clips Website/cue-site', tail],
    [windowsRoot, '/src/pages/[lang]/index.astro?astro&type=script&index=2&lang.ts'],
    ['/home/u/cue-site', tail],
  ])('normalises a container src under root %s', (root, path) => {
    const html = `<head>${script(`${root}${path}`)}${script(`${encodeURI(root)}${path}`)}</head>`;
    const normalised = normalizeContainerScripts(html, root);
    expect(normalised).not.toContain(root);
    expect(normalised).not.toContain('?astro&type=script');
    expect(() => expectHtmlPolicy(normalised)).not.toThrow();
  });

  it('uses this checkout as the default root, with forward slashes', () => {
    expect(PROJECT_ROOT).not.toContain('\\');
    expect(PROJECT_ROOT.endsWith('/')).toBe(false);
    const html = script(`${PROJECT_ROOT}${tail}`);
    expect(() => expectHtmlPolicy(normalizeContainerScripts(html))).not.toThrow();
  });

  it.each([
    '//evil.example/x.js',
    'https://evil.example/x.js',
    'http://evil.example/src/components/BackToTop.astro?astro&type=script&index=0&lang.ts',
    `//evil.example${tail}`,
    `https://evil.example${tail}`,
    `E:/Other Project${tail}`,
    `${windowsRoot}/../evil${tail}`,
    `${windowsRoot}/src/../../evil.astro?astro&type=script&index=0&lang.ts`,
    `${windowsRoot}/node_modules/x/y.astro?astro&type=script&index=0&lang.ts`,
    `${windowsRoot}/src/components/BackToTop.astro?astro&type=script&index=0&lang.ts#//evil.example`,
    `${windowsRoot}/src/components/BackToTop.astro?astro&type=style&index=0&lang.css`,
    `${windowsRoot}/src/scripts/back-to-top.ts`,
    `${windowsRoot}x${tail}`,
  ])('still rejects %s after normalising', (src) => {
    expect(() => expectHtmlPolicy(normalizeContainerScripts(script(src), windowsRoot))).toThrow();
  });

  it('touches only script src attributes, not text, links or images', () => {
    const text = `<p>${windowsRoot}${tail}</p>`;
    const link = `<link rel="modulepreload" href="${windowsRoot}${tail}">`;
    const img = `<img src="${windowsRoot}${tail}" alt="">`;
    for (const html of [text, link, img]) {
      expect(normalizeContainerScripts(html, windowsRoot)).toBe(html);
    }
    expect(() => expectHtmlPolicy(normalizeContainerScripts(link, windowsRoot))).toThrow();
    expect(() => expectHtmlPolicy(normalizeContainerScripts(img, windowsRoot))).toThrow();
  });
});
