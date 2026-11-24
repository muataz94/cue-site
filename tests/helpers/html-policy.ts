import { expect } from 'vitest';
import { CHANNEL_URL, SOCIAL_LINKS } from '../../src/lib/site';

const forbiddenElements = /<(?:video|audio|source|track|object|embed|frame|frameset|portal|applet)\b/iu;
const forbiddenResourceAttributes = /\s(?:srcset|poster|data)\s*=/iu;
const youtubeEmbed = /^https:\/\/www\.youtube-nocookie\.com\/embed\/[A-Za-z0-9_-]{11}\?autoplay=1$/u;
const youtubeThumbnail = /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/hqdefault\.jpg$/u;
const youtubeWatch = /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/u;
const sameOrigin = /^(?:\/(?!\/)|\.\.?\/)/u;
const allowedAbsoluteLinks = new Set([CHANNEL_URL, ...SOCIAL_LINKS.map(({ url }) => url)]);

function attributeValues(html: string): string[] {
  return [...html.matchAll(/\s[-:\w]+\s*=\s*(["'])(.*?)\1/gsu)].map((match) => match[2]);
}

export function expectHtmlPolicy(html: string): void {
  expect(html).not.toMatch(forbiddenElements);
  expect(html).not.toMatch(forbiddenResourceAttributes);

  for (const match of html.matchAll(/<iframe\b[^>]*>/giu)) {
    const source = match[0].match(/\bsrc="([^"]+)"/iu)?.[1];
    expect(source).toBeDefined();
    expect(source).toMatch(youtubeEmbed);
  }
  for (const match of html.matchAll(/<(?:link|script)\b[^>]*\b(?:href|src)="([^"]+)"/giu)) {
    expect(match[1]).toMatch(sameOrigin);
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
