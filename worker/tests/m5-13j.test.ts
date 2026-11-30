import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';
import { jpeg, png, webp } from '../../tests/helpers/images';
import { sniffImage } from '../src/image-meta';
import { fetchReleaseAssetSize } from '../src/release';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
afterEach(() => vi.useRealTimers());

it('rejects JPEG trailing data, GIF, truncated headers and zero pixels (13j images)', () => {
  expect(sniffImage(new Uint8Array([...jpeg(), 0]), 'image/jpeg')).toEqual({ ok: false, reason: 'trailing_data' });
  const gif = new Uint8Array([71, 73, 70, 56, 57, 97, 1, 0, 1, 0, 0, 0, 0, 59]);
  expect(sniffImage(gif, 'image/gif')).toMatchObject({ ok: false });
  expect(sniffImage(gif, 'image/png')).toMatchObject({ ok: false });
  expect(sniffImage(png().slice(0, 20), 'image/png')).toEqual({ ok: false, reason: 'truncated' });
  expect(sniffImage(new Uint8Array([137, 80, 78, 71]), 'image/png')).toMatchObject({ ok: false });
  expect(sniffImage(png(0, 1), 'image/png')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(png(1, 0), 'image/png')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(jpeg(0, 5), 'image/jpeg')).toEqual({ ok: false, reason: 'dimensions' });
});

const u32be = (value: number): number[] => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const pngOfSize = (total: number): Uint8Array => {
  const base = png();
  const pad = total - 33 - 12 - 12;
  return new Uint8Array([...base.slice(0, 33), ...u32be(pad), 116, 69, 88, 116, ...new Uint8Array(pad), 0, 0, 0, 0, ...base.slice(33)]);
};

const createTemplate = async (opened: Awaited<ReturnType<typeof openCpApp>>): Promise<string> => {
  const created = await (await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/templates', {
    slug: 'demo', kind: 'own', nameEn: null, nameAr: null, descEn: null, descAr: null, category: 'landing', tags: [],
    previewUrl: null, downloadUrl: null, downloadBytes: null, licenseSpdx: null, placeTemplatesPage: true,
    placeHome: false, placeCategory: true, placeSearch: true, language: 'en_ar', showFrom: null, hideAfter: null,
    pinned: false, sortOrder: 1000,
  }))).json();
  return created.item.id;
};

it('accepts a 409600-byte upload and refuses 409601 by header and by stream (13j route)', async () => {
  const opened = await openCpApp();
  const id = await createTemplate(opened);
  const path = `/api/admin/templates/${id}/media/desktop?rev=1`;
  const sniff = sniffImage(pngOfSize(409600), 'image/png');
  expect(sniff).toMatchObject({ ok: true });

  const ok = await opened.app.fetch(opened.ownerRawRequest('PUT', path, pngOfSize(409600), 'image/png'));
  expect(ok.status).toBe(200);

  const base = opened.ownerRawRequest('PUT', path, new Uint8Array(0), 'image/png');
  const headers = new Headers(base.headers);
  headers.set('Content-Length', '409601');
  const byHeader = await opened.app.fetch(new Request(base.url, { method: 'PUT', headers, body: pngOfSize(409601) }));
  expect(byHeader.status).toBe(413);

  headers.delete('Content-Length');
  const bytes = pngOfSize(409601);
  const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(bytes.slice(0, 200000)); controller.enqueue(bytes.slice(200000)); controller.close(); } });
  const streamed = await opened.app.fetch(new Request(base.url, { method: 'PUT', headers, body: stream, duplex: 'half' } as RequestInit));
  expect(streamed.status).toBe(413);
  opened.close();
});

const URL_OK = 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip';
const asset = (size: unknown) => async () => Response.json({ assets: [{ name: 'demo.zip', size }] });

it('maps GitHub 403, 429 and 500 to upstream_unavailable (13j release)', async () => {
  for (const status of [403, 429, 500]) {
    await expect(fetchReleaseAssetSize(async () => new Response('{}', { status }), URL_OK, 'own')).resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
  }
});

it('maps a timeout to upstream_unavailable using fake timers (13j release)', async () => {
  vi.useFakeTimers();
  const hang: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const pending = fetchReleaseAssetSize(hang, URL_OK, 'own');
  await vi.advanceTimersByTimeAsync(5000);
  await expect(pending).resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
});

it('maps an oversized body, bad JSON and unsafe sizes to upstream_unavailable (13j release)', async () => {
  await expect(fetchReleaseAssetSize(async () => new Response('x'.repeat(262145)), URL_OK, 'own')).resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
  await expect(fetchReleaseAssetSize(async () => new Response('{'), URL_OK, 'own')).resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
  for (const size of [0, 1.5, -1, 2147483649, '10', null, Number.MAX_SAFE_INTEGER + 2]) {
    await expect(fetchReleaseAssetSize(asset(size), URL_OK, 'own'), String(size)).resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
  }
  await expect(fetchReleaseAssetSize(asset(2147483648), URL_OK, 'own')).resolves.toEqual({ ok: true, bytes: 2147483648 });
});

it('rejects a wrong declared mime for WebP and JPEG, and accepts the right one (13j images, re-audit N2)', () => {
  expect(sniffImage(webp(), 'image/png')).toEqual({ ok: false, reason: 'mime_mismatch' });
  expect(sniffImage(webp(), 'image/jpeg')).toEqual({ ok: false, reason: 'mime_mismatch' });
  expect(sniffImage(jpeg(), 'image/png')).toEqual({ ok: false, reason: 'mime_mismatch' });
  expect(sniffImage(jpeg(), 'image/webp')).toEqual({ ok: false, reason: 'mime_mismatch' });
  expect(sniffImage(webp(), 'image/webp')).toMatchObject({ ok: true, mime: 'image/webp' });
  expect(sniffImage(jpeg(), 'image/jpeg')).toMatchObject({ ok: true, mime: 'image/jpeg' });
});

it('enforces the 2560 pixel limit on both sides for every format (13j images, re-audit N2)', () => {
  expect(sniffImage(png(1, 2561), 'image/png')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(png(2561, 1), 'image/png')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(jpeg(1, 2561), 'image/jpeg')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(webp(1, 2561), 'image/webp')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(webp(2561, 1), 'image/webp')).toEqual({ ok: false, reason: 'dimensions' });
  expect(sniffImage(webp(2560, 2560), 'image/webp')).toEqual({ ok: true, mime: 'image/webp', width: 2560, height: 2560 });
  expect(sniffImage(png(2560, 2560), 'image/png')).toMatchObject({ ok: true, width: 2560, height: 2560 });
});

it('refuses an upload whose Content-Type does not match its bytes through the route (13j route, re-audit N2)', async () => {
  const opened = await openCpApp();
  const id = await createTemplate(opened);
  const path = `/api/admin/templates/${id}/media/desktop?rev=1`;
  const mismatch = await opened.app.fetch(opened.ownerRawRequest('PUT', path, webp(), 'image/jpeg'));
  expect(mismatch.status).toBe(400);
  const tall = await opened.app.fetch(opened.ownerRawRequest('PUT', path, webp(1, 2561), 'image/webp'));
  expect(tall.status).toBe(400);
  const ok = await opened.app.fetch(opened.ownerRawRequest('PUT', path, webp(2560, 2560), 'image/webp'));
  expect(ok.status, await ok.clone().text()).toBe(200);
  opened.close();
});
