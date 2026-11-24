import { describe, expect, it } from 'vitest';
import { formatViews } from '../src/lib/format';

describe('formatViews', () => {
  it.each([
    [0, '0'],
    [999, '999'],
    [1234, '1.2K'],
    [1_500_000, '1.5M'],
  ] as const)('formats %i in English as %s', (value, expected) => {
    expect(formatViews(value, 'en')).toBe(expected);
  });

  it.each([
    [0, '0'],
    [999, '999'],
    [1234, '1.2\u00a0\u0623\u0644\u0641'],
    [1_500_000, '1.5\u00a0\u0645\u0644\u064a\u0648\u0646'],
  ] as const)('formats %i in Arabic with Latin digits as %s', (value, expected) => {
    const result = formatViews(value, 'ar');
    expect(result).toBe(expected);
    expect(result).not.toMatch(/[\u0660-\u0669\u06f0-\u06f9]/u);
  });
});
