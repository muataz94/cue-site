import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseFeed } from '../src/lib/parse-feed';

const realFeed = readFileSync(new URL('./fixtures/feed.xml', import.meta.url), 'utf8');
const edgeFeed = readFileSync(new URL('./fixtures/feed-edge.xml', import.meta.url), 'utf8');

describe('parseFeed', () => {
  it('parses exact safe values from the captured real feed', () => {
    const items = parseFeed(realFeed);

    expect(items).toHaveLength(13);
    expect(items[0].id).toBe('mQK7ZMZd8vw');
    expect(items[0].views).toBe(24);
    expect(typeof items[0].views).toBe('number');
  });

  it('hides an entry whose description has no prompt', () => {
    const item = parseFeed(edgeFeed).find(({ id }) => id === 'noprompt001');
    expect(item).toMatchObject({ prompt: '', hidden: true });
  });

  it('stores script-like prompt text verbatim', () => {
    const item = parseFeed(edgeFeed).find(({ id }) => id === 'script00001');
    expect(item?.prompt).toBe('<script>alert(1)</script>');
  });

  it('decodes XML entities exactly once', () => {
    const item = parseFeed(edgeFeed).find(({ id }) => id === 'entity00001');
    expect(item?.title).toBe('&lt;b&gt;x&lt;/b&gt;');
  });

  it('drops entries with invalid video IDs', () => {
    const items = parseFeed(edgeFeed);
    expect(items).toHaveLength(6);
    expect(items.every(({ id }) => /^[A-Za-z0-9_-]{11}$/.test(id))).toBe(true);
  });

  it('constructs URLs only from a validated ID and ignores feed thumbnails', () => {
    const item = parseFeed(edgeFeed).find(({ id }) => id === 'evilthumb01');
    expect(item?.url).toBe('https://www.youtube.com/watch?v=evilthumb01');
    expect(item?.thumb).toBe('https://i.ytimg.com/vi/evilthumb01/hqdefault.jpg');
  });

  it('removes bidi controls from titles', () => {
    const item = parseFeed(edgeFeed).find(({ id }) => id === 'arabic00001');
    expect(item?.title).toBe('عنوان عربي');
    expect(item?.title).not.toContain('\u202E');
  });

  it('defaults a missing view count to zero', () => {
    const item = parseFeed(edgeFeed).find(({ id }) => id === 'nostats0001');
    expect(item?.views).toBe(0);
  });

  it.each([
    ['DOCTYPE', '<!DOCTYPE feed><feed></feed>'],
    ['ENTITY', '<!ENTITY x "value"><feed></feed>'],
    ['garbage', 'this is not XML'],
    ['malformed XML', '<feed><entry></feed>'],
    ['empty input', ''],
  ])('returns an empty array for %s and never throws', (_case, xml) => {
    expect(() => parseFeed(xml)).not.toThrow();
    expect(parseFeed(xml)).toEqual([]);
  });
});
