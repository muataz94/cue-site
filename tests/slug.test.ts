import { describe, expect, it } from 'vitest';
import { promptPath } from '../src/lib/paths';
import { slugFor } from '../src/lib/slug';
import type { Item } from '../src/lib/types';

function item(title: string, id = 'abc123'): Item {
  return {
    id,
    title,
    prompt: 'Prompt',
    model: null,
    category: 'other',
    views: 0,
    publishedAt: '2026-01-01T00:00:00Z',
    url: `https://www.youtube.com/watch?v=${id}`,
    thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    hidden: false,
  };
}

describe('slugFor', () => {
  it('matches the planned English title case', () => {
    expect(slugFor(item('Perfume bottle on wet stone!'))).toBe(
      'perfume-bottle-on-wet-stone-abc123',
    );
  });

  it('uses only the ID for an Arabic-only title', () => {
    expect(slugFor(item('\u0639\u0637\u0631 \u0639\u0644\u0649 \u0627\u0644\u062d\u062c\u0631'))).toBe('abc123');
  });

  it('keeps the full slug under 80 characters for a 200-character title', () => {
    expect(slugFor(item('A'.repeat(200))).length).toBeLessThan(80);
  });

  it('trims a dash left at the 60-character cut', () => {
    const title = `${'a'.repeat(59)} tail`;
    expect(slugFor(item(title))).toBe(`${'a'.repeat(59)}-abc123`);
  });

  it('preserves the case-sensitive ID', () => {
    expect(slugFor(item('Title', 'AbC123_xY-Z'))).toBe('title-AbC123_xY-Z');
  });

  it('collapses leading, trailing and repeated punctuation', () => {
    expect(slugFor(item('--- Wet... stone! ---'))).toBe('wet-stone-abc123');
  });

  it('keeps only the Latin portion of mixed Arabic and Latin text', () => {
    expect(slugFor(item('\u0645\u0634\u0647\u062f Product \u0639\u0637\u0631'))).toBe('product-abc123');
  });

  it('never puts markup characters into a slug', () => {
    const slug = slugFor(item('<script>alert(1)</script> & "q"'));
    expect(slug).toBe('script-alert-1-script-q-abc123');
    expect(slug).toMatch(/^[a-z0-9-]+$/u);
  });

  it('gives different IDs with the same title different slugs', () => {
    const first = slugFor(item('Same title', 'sameTitle01'));
    const second = slugFor(item('Same title', 'sameTitle02'));
    expect(first).toBe('same-title-sameTitle01');
    expect(second).toBe('same-title-sameTitle02');
    expect(first).not.toBe(second);
  });
});

describe('promptPath', () => {
  it('creates a trailing-slash localized prompt path', () => {
    expect(promptPath('ar', 'x-abc')).toBe('/ar/p/x-abc/');
  });
});
