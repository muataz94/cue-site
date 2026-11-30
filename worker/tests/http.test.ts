import { beforeAll, describe, expect, it, vi } from 'vitest';
import { boundedFetch, dbErrorResponse, errorResponse, readJsonBody } from '../src/http';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

describe('HTTP primitives', () => {
  it('rejects a declared oversized body without reading it', async () => {
    const request = new Request('https://example.com', { method: 'POST', headers: { 'Content-Length': '65537' }, body: '{}' });
    await expect(readJsonBody(request)).resolves.toEqual({ ok: false, code: 'too_large' });
  });

  it('accepts plain-object JSON and rejects arrays', async () => {
    await expect(readJsonBody(new Request('https://example.com', { method: 'POST', body: '{}' })))
      .resolves.toEqual({ ok: true, value: {} });
    await expect(readJsonBody(new Request('https://example.com', { method: 'POST', body: '[]' })))
      .resolves.toEqual({ ok: false, code: 'validation_failed' });
  });

  it('enforces the streamed cap and accepts exactly 65536 bytes', async () => {
    const exact = `{\"x\":\"${'a'.repeat(65528)}\"}`;
    expect(new TextEncoder().encode(exact)).toHaveLength(65536);
    expect((await readJsonBody(new Request('https://example.com', { method: 'POST', body: exact }))).ok).toBe(true);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(65537));
        controller.close();
      },
    });
    await expect(readJsonBody(new Request('https://example.com', { method: 'POST', body: stream, duplex: 'half' })))
      .resolves.toEqual({ ok: false, code: 'too_large' });
  });

  it('uses fixed errors and no-store', async () => {
    const response = errorResponse('unauthorized');
    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: { code: 'unauthorized', message: 'Authentication required.' } });
  });

  it('does not follow redirects', async () => {
    const fetchFn = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.redirect).toBe('manual');
      return new Response('', { status: 302 });
    });
    await expect(boundedFetch(fetchFn, 'https://example.com', { maxBytes: 10, timeoutMs: 1000, headers: {} }))
      .resolves.toEqual({ ok: true, status: 302, text: '' });
  });
});

it('names the duplicate field when db supplies one and falls back to body (audit L3)', async () => {
  const named = dbErrorResponse({ code: 'duplicate', field: 'slug' });
  expect(await named.json()).toMatchObject({ error: { fields: { slug: 'taken' } } });
  const plain = dbErrorResponse({ code: 'duplicate' });
  expect(await plain.json()).toMatchObject({ error: { fields: { body: 'taken' } } });
});
