import { beforeAll, expect, it, vi } from 'vitest';
import { jpeg, png, webp, webpVp8, webpVp8l } from '../../tests/helpers/images';
import { sniffImage } from '../src/image-meta';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('accepts PNG, JPEG and WebP dimensions by magic bytes', () => {
  expect(sniffImage(png(2560, 2560), 'image/png')).toMatchObject({ ok: true, width: 2560, height: 2560 });
  expect(sniffImage(jpeg(2, 3), 'image/jpeg')).toMatchObject({ ok: true, width: 2, height: 3 });
  expect(sniffImage(webp(4, 5), 'image/webp')).toMatchObject({ ok: true, width: 4, height: 5 });
});

it('reads VP8 little-endian dimensions and accepts lossless alpha', () => {
  expect(sniffImage(webpVp8(4097, 1), 'image/webp')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(webpVp8(3000, 1), 'image/webp')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(webpVp8(1200, 630), 'image/webp')).toMatchObject({ ok: true, width: 1200, height: 630 });
  expect(sniffImage(webpVp8l(1200, 630, true), 'image/webp')).toMatchObject({ ok: true, width: 1200, height: 630 });
});

it('rejects MIME mismatches, animation, invalid dimensions and trailing data', () => {
  expect(sniffImage(png(), 'image/jpeg')).toEqual({ ok: false, reason: 'mime_mismatch' });
  expect(sniffImage(webp(1, 1, true), 'image/webp')).toEqual({ ok: false, reason: 'animated' });
  expect(sniffImage(png(2561, 1), 'image/png')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(new Uint8Array([...png(), 1]), 'image/png')).toEqual({ ok: false, reason: 'trailing_data' });
  expect(sniffImage(new TextEncoder().encode('<svg></svg>'), 'image/png')).toEqual({ ok: false, reason: 'markup' });
});
