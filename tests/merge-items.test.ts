import { describe, expect, it } from 'vitest';
import { mergeItems } from '../src/lib/merge-items';
import type { Item } from '../src/lib/types';

function item(overrides: Partial<Item> = {}): Item {
  return {
    id: 'video000001',
    title: 'Original title',
    prompt: 'Original prompt',
    model: null,
    category: 'other',
    views: 10,
    publishedAt: '2026-01-02T00:00:00.000Z',
    url: 'https://www.youtube.com/watch?v=video000001',
    thumb: 'https://i.ytimg.com/vi/video000001/hqdefault.jpg',
    hidden: false,
    ...overrides,
  };
}

describe('mergeItems', () => {
  it('returns a copy of existing items unchanged when the feed failed', () => {
    const existing = [item()];
    const result = mergeItems(existing, [item({ title: 'Edited' })], { feedOk: false });

    expect(result).toEqual(existing);
    expect(result).not.toBe(existing);
  });

  it('keeps an existing item missing from incoming', () => {
    const existing = item({ publishedAt: '2025-01-01T00:00:00.000Z' });
    const incoming = item({ id: 'video000002', publishedAt: '2026-01-01T00:00:00.000Z' });

    expect(mergeItems([existing], [incoming], { feedOk: true })).toContainEqual(existing);
  });

  it('updates editable fields while preserving stable existing fields', () => {
    const existing = item({
      publishedAt: '2025-01-01T00:00:00.000Z',
      url: 'https://www.youtube.com/watch?v=video000001',
    });
    const incoming = item({
      title: 'Edited title',
      prompt: 'Edited prompt',
      model: 'Veo 3',
      category: 'ugc',
      views: 99,
      hidden: true,
      publishedAt: '2026-02-01T00:00:00.000Z',
      url: 'https://www.youtube.com/watch?v=changed0001',
    });

    expect(mergeItems([existing], [incoming], { feedOk: true })[0]).toEqual({
      ...existing,
      title: 'Edited title',
      prompt: 'Edited prompt',
      model: 'Veo 3',
      category: 'ugc',
      views: 99,
      hidden: true,
    });
  });

  it('sorts newest first with ID as the tie-breaker', () => {
    const result = mergeItems(
      [],
      [
        item({ id: 'video000003', publishedAt: '2026-01-01T00:00:00.000Z' }),
        item({ id: 'video000002', publishedAt: '2026-01-02T00:00:00.000Z' }),
        item({ id: 'video000001', publishedAt: '2026-01-02T00:00:00.000Z' }),
      ],
      { feedOk: true },
    );

    expect(result.map(({ id }) => id)).toEqual(['video000001', 'video000002', 'video000003']);
  });

  it('sorts and evaluates vanished windows by instant across UTC offsets', () => {
    const later = item({ id: 'video000001', publishedAt: '2026-01-01T00:00:00+00:00' });
    const earlier = item({ id: 'video000002', publishedAt: '2026-01-01T00:30:00+01:00' });
    const vanishedEarlier = item({
      id: 'video000003',
      publishedAt: '2026-01-01T00:15:00+01:00',
      hidden: false,
    });

    const result = mergeItems([vanishedEarlier], [earlier, later], { feedOk: true });

    expect(result.map(({ id }) => id)).toEqual(['video000001', 'video000002', 'video000003']);
    expect(result.find(({ id }) => id === vanishedEarlier.id)?.hidden).toBe(false);
  });

  it('breaks date ties by code-point ID order, independent of locale', () => {
    const result = mergeItems(
      [],
      [
        item({ id: 'aaaaaaaaaaa' }),
        item({ id: '_aaaaaaaaaa' }),
        item({ id: 'Baaaaaaaaaa' }),
        item({ id: '-aaaaaaaaaa' }),
      ],
      { feedOk: true },
    );

    expect(result.map(({ id }) => id)).toEqual([
      '-aaaaaaaaaa',
      'Baaaaaaaaaa',
      '_aaaaaaaaaa',
      'aaaaaaaaaaa',
    ]);
  });

  it('hides a vanished item inside the incoming date window', () => {
    const vanished = item({ id: 'video000003', publishedAt: '2026-01-02T00:00:00.000Z' });
    const incoming = [
      item({ id: 'video000001', publishedAt: '2026-01-03T00:00:00.000Z' }),
      item({ id: 'video000002', publishedAt: '2026-01-01T00:00:00.000Z' }),
    ];

    const result = mergeItems([vanished], incoming, { feedOk: true });
    expect(result.find(({ id }) => id === vanished.id)?.hidden).toBe(true);
  });

  it('hides a vanished item published exactly at the oldest incoming date', () => {
    const vanished = item({ id: 'video000003', publishedAt: '2026-01-01T00:00:00.000Z' });
    const incoming = [item({ id: 'video000002', publishedAt: '2026-01-01T00:00:00.000Z' })];

    const result = mergeItems([vanished], incoming, { feedOk: true });
    expect(result.find(({ id }) => id === vanished.id)?.hidden).toBe(true);
  });

  it('does not mutate existing or incoming items', () => {
    const existing = [item({ title: 'Before' }), item({ id: 'video000009', publishedAt: '2026-01-05T00:00:00.000Z' })];
    const incoming = [item({ title: 'After', views: 20 })];
    const existingCopy = structuredClone(existing);
    const incomingCopy = structuredClone(incoming);

    mergeItems(existing, incoming, { feedOk: true });
    expect(existing).toEqual(existingCopy);
    expect(incoming).toEqual(incomingCopy);
  });

  it('leaves a vanished item older than the incoming date window unchanged', () => {
    const old = item({
      id: 'video000003',
      publishedAt: '2025-12-31T00:00:00.000Z',
      hidden: false,
    });
    const incoming = item({ id: 'video000002', publishedAt: '2026-01-01T00:00:00.000Z' });

    expect(mergeItems([old], [incoming], { feedOk: true })).toContainEqual(old);
  });

  it('makes a reappearing video visible again', () => {
    const existing = item({ hidden: true });
    const incoming = item({ hidden: false });

    expect(mergeItems([existing], [incoming], { feedOk: true })[0].hidden).toBe(false);
  });

  it('does not mark anything vanished when incoming is empty', () => {
    const existing = item({ hidden: false });
    expect(mergeItems([existing], [], { feedOk: true })).toEqual([existing]);
  });

  it('is idempotent for the same incoming feed', () => {
    const existing = [item({ title: 'Before' })];
    const incoming = [item({ title: 'After', views: 20 })];
    const first = mergeItems(existing, incoming, { feedOk: true });
    const second = mergeItems(first, incoming, { feedOk: true });

    expect(second).toEqual(first);
    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
  });

  it('preserves a long mixed Arabic and English prompt byte-for-byte', () => {
    const prompt = `\u0644\u0642\u0637\u0629 \u0628\u063A\u062F\u0627\u062F cinematic ${'x'.repeat(4_000)} \u{1F307}`;
    const incoming = [item({ prompt })];
    const result = mergeItems([], incoming, { feedOk: true });

    expect(result[0].prompt).toBe(prompt);
    expect(JSON.parse(JSON.stringify(result))[0].prompt).toBe(prompt);
  });
});
