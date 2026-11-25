import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import { CHANNEL_URL, SOCIAL_LINKS } from '../../src/lib/site';
import { siteUrl } from '../../src/lib/site-url.mjs';

const forbiddenElements = /<(?:video|audio|source|track|object|embed|frame|frameset|portal|applet)\b/iu;
const forbiddenResourceAttributes = /\s(?:srcset|poster|data)\s*=/iu;
const youtubeEmbed = /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}\?autoplay=1$/u;
const youtubeThumbnail = /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/hqdefault\.jpg$/u;
const youtubeWatch = /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/u;
const sameOrigin = /^(?:\/(?!\/)|\.\.?\/)/u;
// An unbundled Astro module request (`X.astro?astro&type=script...`). Built pages only
// ever load bundled /_astro/*.js, so this never belongs in a page.
const unbundledAstroModule = /\.astro\?/u;
const allowedAbsoluteLinks = new Set([CHANNEL_URL, ...SOCIAL_LINKS.map(({ url }) => url)]);

const siteOrigin = siteUrl(process.env.SITE_URL);
const jsonLdOpen = '<script type="application/ld+json">';

function tagAttribute(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'iu'))?.[1];
}

// An absolute URL on the configured site (canonical, hreflang, og:url, og:image).
export function isSiteUrl(value: string): boolean {
  if (!value.startsWith(`${siteOrigin}/`) || /[\s"'<>\\]/u.test(value)) return false;
  try {
    return new URL(value).origin === siteOrigin;
  } catch {
    return false;
  }
}

// Only <link rel="canonical"> and <link rel="alternate"> may point at the site's absolute
// URL; they name pages, they do not load anything. Every other link stays relative.
export function isSiteMetadataLink(tag: string): boolean {
  const rel = tagAttribute(tag, 'rel');
  const href = tagAttribute(tag, 'href');
  return /^<link\b/iu.test(tag) && (rel === 'canonical' || rel === 'alternate') && href !== undefined && isSiteUrl(href);
}

// The only inline script allowed is a JSON-LD data block: exact opening tag, no src,
// no `<` inside, valid JSON. Returns the HTML with those blocks' data removed.
function withoutJsonLdData(html: string): string {
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/giu)) {
    const [whole, attributes, body] = match;
    if (/\ssrc\s*=/iu.test(attributes)) {
      expect(attributes, whole).not.toMatch(/ld\+json/iu);
      continue;
    }
    expect(whole.startsWith(jsonLdOpen), whole).toBe(true);
    expect(body, whole).not.toContain('<');
    expect(() => JSON.parse(body), whole).not.toThrow();
  }
  expect(html.match(/<script\b/giu)?.length ?? 0).toBe(html.match(/<\/script\s*>/giu)?.length ?? 0);
  return html.replace(/(<script type="application\/ld\+json">)[\s\S]*?(<\/script>)/gu, '$1$2');
}

function attributeValues(html: string): string[] {
  return [...html.matchAll(/\s[-:\w]+\s*=\s*(["'])(.*?)\1/gsu)].map((match) => match[2]);
}

export function expectHtmlPolicy(source: string): void {
  const html = withoutJsonLdData(source);
  expect(html).not.toMatch(forbiddenElements);
  expect(html).not.toMatch(forbiddenResourceAttributes);

  for (const match of html.matchAll(/<iframe\b[^>]*>/giu)) {
    const source = match[0].match(/\bsrc="([^"]+)"/iu)?.[1];
    expect(source).toBeDefined();
    expect(source).toMatch(youtubeEmbed);
  }
  for (const match of html.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"[^>]*>/giu)) {
    if (isSiteMetadataLink(match[0])) continue;
    expect(match[1]).toMatch(sameOrigin);
    expect(match[1]).not.toMatch(unbundledAstroModule);
  }
  for (const match of html.matchAll(/<meta\b[^>]*>/giu)) {
    const content = tagAttribute(match[0], 'content');
    if (content !== undefined && /^(?:[a-z][a-z0-9+.-]*:)?\/\//iu.test(content)) {
      expect(isSiteUrl(content), match[0]).toBe(true);
    }
  }
  for (const match of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/giu)) {
    expect(match[1]).toSatisfy((value: string) => sameOrigin.test(value) || youtubeThumbnail.test(value));
  }
  for (const match of html.matchAll(/<a\b[^>]*\bhref="((?:https?:)?\/\/[^"]+)"/giu)) {
    expect(match[1]).toSatisfy((value: string) => allowedAbsoluteLinks.has(value) || youtubeWatch.test(value));
  }
  for (const value of attributeValues(html)) {
    expect(value).not.toMatch(/(?:javascript|data):/iu);
  }
}

// This checkout's root with forward slashes and no trailing slash, as Vite writes it
// (`/home/u/cue-site` on Linux, `E:/Cue Clips Website/cue-site` on Windows).
// `windows` exists so tests can simulate a Windows checkout from Linux; normal use omits it.
export function projectRootFrom(rootUrl: URL, options?: { windows?: boolean }): string {
  return fileURLToPath(rootUrl, options).replaceAll('\\', '/').replace(/\/+$/u, '');
}

export const PROJECT_ROOT = projectRootFrom(new URL('../..', import.meta.url));

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function rootPattern(root: string): string {
  const escaped = (value: string) => escapeRegExp(value).replace(/^([A-Za-z]):/u, (_m, d: string) => `[${d.toUpperCase()}${d.toLowerCase()}]:`);
  return [...new Set([root, encodeURI(root)])].map(escaped).join('|');
}

// Test-only. The Astro container API renders each hoisted <script> as
// `<root>/src/<path>.astro?astro&type=script&index=N&lang.ts`, an absolute filesystem path
// that a real build never emits (dist has bundled /_astro/*.js). This rewrites exactly that
// shape, in <script src> only, to a same-origin placeholder so expectHtmlPolicy can check
// container pages on any OS. Anything else (another root, `..`, outside src/, a style
// request, a fragment, a link or img) is left as is and still fails the policy.
// Never call this on built dist HTML.
export function normalizeContainerScripts(html: string, root: string = PROJECT_ROOT): string {
  const segment = '[A-Za-z0-9_\\[\\]-][A-Za-z0-9_.\\[\\]-]*';
  const src = new RegExp(
    `(\\ssrc=")(?:${rootPattern(root)})(/src(?:/${segment})*/${segment}\\.astro)\\?astro&(?:amp;)?type=script&(?:amp;)?index=(\\d+)&(?:amp;)?lang\\.ts(")`,
    'u',
  );
  return html.replace(/<script\b[^>]*>/giu, (tag) =>
    tag.replace(src, (_m, open: string, path: string, index: string, close: string) => `${open}/_container${path}.script-${index}.js${close}`),
  );
}

// The same normaliser with `projectRoot` as its default root instead of PROJECT_ROOT, so
// tests can simulate another checkout (for example the owner's Windows path) from any OS.
export function containerScriptNormalizer(projectRoot: string): (html: string, root?: string) => string {
  return (html, root = projectRoot) => normalizeContainerScripts(html, root);
}
