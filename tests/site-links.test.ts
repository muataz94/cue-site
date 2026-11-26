import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHANNEL_URL, SOCIAL_LINKS } from '../src/lib/site';

const root = fileURLToPath(new URL('../', import.meta.url));

describe('channel and verification links', () => {
  it('points the channel link at the owner-approved YouTube address', () => {
    expect(CHANNEL_URL).toBe('https://www.youtube.com/@cue-clips');
    expect(CHANNEL_URL).toMatch(
      /^https:\/\/www\.youtube\.com\/(?:@[A-Za-z0-9._-]{3,30}|channel\/UC739yG9R2zYRaIoA_2rsPqA)$/,
    );
  });

  it('lists YouTube first and keeps it equal to the channel link', () => {
    expect(SOCIAL_LINKS[0].id).toBe('youtube');
    expect(SOCIAL_LINKS[0].url).toBe(CHANNEL_URL);
  });

  it('ships no Search Console verification file (redirects break it)', () => {
    const names = readdirSync(join(root, 'public'));
    expect(names.filter((name) => /^google.*\.html$/i.test(name))).toEqual([]);
  });
});
