import { describe, expect, it } from 'vitest';
import { videoJsonLd } from '../src/lib/jsonld';
import type { Item } from '../src/lib/types';
import fixture from './fixtures/items.sample.json';

const items = fixture as Item[];
const base = items.find((item) => !item.hidden) as Item;
const pageUrl = 'https://cue.example/en/p/sample-sample00001/';

function item(overrides: Partial<Item>): Item {
  const id = overrides.id ?? base.id;
  return {
    ...base,
    url: `https://www.youtube.com/watch?v=${id}`,
    thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    ...overrides,
    id,
  };
}

describe('videoJsonLd', () => {
  it('maps every field of a VideoObject', () => {
    const value = JSON.parse(videoJsonLd(base, pageUrl));
    expect(value).toEqual({
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name: base.title,
      description: base.prompt,
      thumbnailUrl: base.thumb,
      uploadDate: base.publishedAt,
      embedUrl: `https://www.youtube-nocookie.com/embed/${base.id}`,
      url: pageUrl,
    });
  });

  it('uses publishedAt as uploadDate for every fixture item', () => {
    for (const entry of items) {
      expect(JSON.parse(videoJsonLd(entry, pageUrl)).uploadDate).toBe(entry.publishedAt);
    }
  });

  it('cannot close the script element and still parses back to the exact prompt', () => {
    const prompt = '</script><script>alert(1)</script>';
    const output = videoJsonLd(item({ prompt }), pageUrl);
    expect(output).not.toContain('</script>');
    expect(output.toLowerCase()).not.toContain('</script');
    expect(output).not.toContain('<');
    expect(output).not.toContain('>');
    expect(output).toContain('\\u003c/script\\u003e');
    expect(JSON.parse(output).description).toBe(prompt);
  });

  it('escapes &, U+2028 and U+2029 and keeps the original strings', () => {
    const prompt = 'a & b\u2028c\u2029d <!-- e --> f';
    const output = videoJsonLd(item({ prompt }), pageUrl);
    expect(output).not.toMatch(/[&<>\u2028\u2029]/u);
    expect(output).toContain('\\u0026');
    expect(output).toContain('\\u2028');
    expect(output).toContain('\\u2029');
    expect(JSON.parse(output).description).toBe(prompt);
  });

  it('round-trips titles with quotes, backslashes, Arabic and markup', () => {
    const title = 'He said "hi" \\ back\\slash \u0628\u0631\u0648\u0645\u0628\u062a <b>x</b>';
    const output = videoJsonLd(item({ title }), pageUrl);
    expect(JSON.parse(output).name).toBe(title);
    expect(output).not.toContain('<');
  });

  it('round-trips every fixture prompt and title', () => {
    for (const entry of items) {
      const value = JSON.parse(videoJsonLd(entry, pageUrl));
      expect(value.description).toBe(entry.prompt);
      expect(value.name).toBe(entry.title);
    }
  });

  it.each([
    ['too short', 'abc'],
    ['too long', 'sample000012'],
    ['path traversal', '../sample01'],
    ['quote', 'sample0000"'],
    ['whitespace', 'sample 0001'],
    ['trailing newline', 'sample00001\n'],
    ['empty', ''],
  ])('throws for an invalid video id (%s)', (_name, id) => {
    // The thumbnail matches the bad id, so only the id check can reject it.
    expect(() => videoJsonLd({ ...base, id, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }, pageUrl)).toThrow(/invalid video id/u);
  });

  it('throws when the thumbnail was not built from the video id', () => {
    expect(() => videoJsonLd({ ...base, thumb: 'https://evil.example/x.jpg' }, pageUrl)).toThrow();
    expect(() => videoJsonLd({ ...base, thumb: 'https://i.ytimg.com/vi/sample00002/hqdefault.jpg' }, pageUrl)).toThrow();
  });

  it.each(['/en/p/x/', 'http://cue.example/en/p/x/', 'javascript:alert(1)', ''])('throws for a page URL that is not absolute https (%s)', (url) => {
    expect(() => videoJsonLd(base, url)).toThrow();
  });
});
