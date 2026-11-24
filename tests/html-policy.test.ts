import { describe, expect, it } from 'vitest';
import { siteUrl } from '../src/lib/site-url.mjs';
import { expectHtmlPolicy } from './helpers/html-policy';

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
