import { beforeAll, expect, it, vi } from 'vitest';
import { fetchReleaseAssetSize } from '../src/release';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('fetches the exact unauthenticated GitHub release API asset', async () => {
  const fetchFn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(String(input)).toBe('https://api.github.com/repos/muataz94/cue-templates/releases/tags/v1');
    expect(init?.redirect).toBe('manual');
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    return Response.json({ assets: [{ name: 'demo.zip', size: 123 }] });
  });
  await expect(fetchReleaseAssetSize(fetchFn, 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', 'own'))
    .resolves.toEqual({ ok: true, bytes: 123 });
});

it('maps missing assets, redirects and curated repository links', async () => {
  await expect(fetchReleaseAssetSize(async () => Response.json({ assets: [] }), 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', 'own'))
    .resolves.toEqual({ ok: false, code: 'validation_failed', field: 'not_found' });
  await expect(fetchReleaseAssetSize(async () => new Response('', { status: 302 }), 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', 'own'))
    .resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
  await expect(fetchReleaseAssetSize(async () => Response.json({}), 'https://github.com/owner/repo', 'curated'))
    .resolves.toEqual({ ok: false, code: 'validation_failed', field: 'not_a_release_asset' });
});
