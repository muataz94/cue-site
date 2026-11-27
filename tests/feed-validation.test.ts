import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseFeed } from '../src/lib/parse-feed';

// Task 12 characterisation suite (owner decision: keep the current thumbnail
// behaviour). The feed thumbnail is never read; `url` and `thumb` are built only
// from a video ID that passed /^[A-Za-z0-9_-]{11}$/.

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const realFeed = readFileSync(join(repositoryRoot, 'tests', 'fixtures', 'feed.xml'), 'utf8');

type EntryOptions = { id: string; thumbnail?: string; title?: string };

function entry({ id, thumbnail, title = 'Sample' }: EntryOptions): string {
  const thumb = thumbnail === undefined ? '' : `\n      <media:thumbnail url="${thumbnail}" width="480" height="360" />`;
  return `  <entry>
    <yt:videoId>${id}</yt:videoId>
    <title>${title}</title>
    <published>2026-01-03T00:00:00+00:00</published>
    <media:group>
      <media:description>PROMPT: Sample prompt
#product</media:description>${thumb}
      <media:community><media:statistics views="30" /></media:community>
    </media:group>
  </entry>`;
}

function feed(...entries: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"
      xmlns:media="http://search.yahoo.com/mrss/"
      xmlns="http://www.w3.org/2005/Atom">
${entries.join('\n')}
</feed>
`;
}

const safeThumb = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const safeUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`;

describe('feed validation (Task 12)', () => {
  it('drops an entry whose video ID is hostile markup', () => {
    const items = parseFeed(
      feed(entry({ id: 'x&quot; onload=&quot;alert(1)' }), entry({ id: 'goodvideo01' })),
    );
    expect(items.map(({ id }) => id)).toEqual(['goodvideo01']);
    expect(JSON.stringify(items)).not.toContain('onload');
  });

  it('drops IDs that are too short, too long or contain URL characters', () => {
    for (const id of ['short', 'abcdefghijkl', 'abc/def?ghi', 'abc def ghi', 'abc.def.ghi']) {
      expect(parseFeed(feed(entry({ id }))), id).toEqual([]);
    }
  });

  it('keeps an entry with a foreign feed thumbnail but never uses that thumbnail', () => {
    const items = parseFeed(
      feed(entry({ id: 'evilthumb01', thumbnail: 'https://evil.example/t.jpg' })),
    );
    expect(items).toHaveLength(1);
    expect(items[0].thumb).toBe(safeThumb('evilthumb01'));
    expect(items[0].url).toBe(safeUrl('evilthumb01'));
    expect(JSON.stringify(items)).not.toContain('evil.example');
  });

  it('builds url and thumb for a normal entry from its ID only', () => {
    const items = parseFeed(
      feed(entry({ id: 'Ab_9-cD3eF0', thumbnail: 'https://i4.ytimg.com/vi/Ab_9-cD3eF0/hqdefault.jpg' })),
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'Ab_9-cD3eF0',
      url: safeUrl('Ab_9-cD3eF0'),
      thumb: safeThumb('Ab_9-cD3eF0'),
    });
  });

  it('keeps every real feed entry although its thumbnail hosts are i1-i4.ytimg.com', () => {
    const feedHosts = new Set(
      [...realFeed.matchAll(/<media:thumbnail url="https:\/\/([^/"]+)\//gu)].map((match) => match[1]),
    );
    expect(feedHosts.size).toBeGreaterThan(0);
    expect(feedHosts.has('i.ytimg.com')).toBe(false);
    const ids = [...realFeed.matchAll(/<yt:videoId>([^<]+)<\/yt:videoId>/gu)].map((match) => match[1]);
    const items = parseFeed(realFeed);
    expect(items.map(({ id }) => id)).toEqual(ids);
    for (const item of items) {
      expect(item.thumb).toBe(safeThumb(item.id));
      expect(item.url).toBe(safeUrl(item.id));
    }
  });
});
