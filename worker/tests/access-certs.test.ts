import { beforeAll, expect, it, vi } from 'vitest';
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
