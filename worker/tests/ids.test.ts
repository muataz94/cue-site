import { beforeAll, expect, it, vi } from 'vitest';
import { newId } from '../src/ids';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('makes repository-compatible monotonic-shape ids', () => {
  expect(newId('sk', 1_800_000_000_000, (length) => new Uint8Array(length).fill(255)))
    .toMatch(/^sk_[0-9A-HJKMNP-TV-Z]{26}$/);
  expect(newId('tp', 0, (length) => new Uint8Array(length)))
    .toMatch(/^tp_[0-9A-HJKMNP-TV-Z]{26}$/);
});
