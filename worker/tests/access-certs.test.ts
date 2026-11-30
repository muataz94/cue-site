import { beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createAccessKeyCache, getAccessKeys } from '../src/access-certs';
import { ENV, TEAM, jwksOf, makeRsaKey } from '../../tests/helpers/access-jwt';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('caches valid certs for one hour and builds the fixed URL', async () => {
  const key = makeRsaKey('key-a');
  const fetchFn = vi.fn(async (input: RequestInfo | URL) => {
    expect(String(input)).toBe(`https://${TEAM}/cdn-cgi/access/certs`);
    return Response.json(jwksOf(key));
  });
  const cache = createAccessKeyCache();
  expect((await getAccessKeys(cache, ENV, fetchFn, 0, { force: false })).ok).toBe(true);
  expect((await getAccessKeys(cache, ENV, fetchFn, 3_599_999, { force: false })).ok).toBe(true);
  expect(fetchFn).toHaveBeenCalledTimes(1);
});

it('accepts only the configured Access team domain and pins the copied pattern', async () => {
  const fetchFn = vi.fn<typeof fetch>();
  const cache = createAccessKeyCache();
  for (const domain of ['xcloudflareaccess.com', '.team.cloudflareaccess.com', 'team.cloudflareaccess.com.', 'TEAM.cloudflareaccess.com', 'team.cloudflareaccess.com/path', 'team.cloudflareaccess.com:443', 'user@team.cloudflareaccess.com', '']) {
    await expect(getAccessKeys(cache, { ...ENV, ACCESS_TEAM_DOMAIN: domain }, fetchFn, 0, { force: false })).resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
  }
  expect(fetchFn).not.toHaveBeenCalled();
  const auth = readFileSync(new URL('../src/auth.ts', import.meta.url), 'utf8').match(/const TEAM_PATTERN = (\/.*?\/);/);
  const certs = readFileSync(new URL('../src/access-certs.ts', import.meta.url), 'utf8').match(/const TEAM_PATTERN = (\/.*?\/);/);
  expect(certs?.[1]).toBe(auth?.[1]);
});
