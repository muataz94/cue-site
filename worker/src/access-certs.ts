import { importAccessJwks, type AccessKeySet } from './auth';
import { boundedFetch } from './http';

export type AccessKeyCache = {
  keys: AccessKeySet | null;
  expiresAt: number;
  forcedAt: number;
};

export const createAccessKeyCache = (): AccessKeyCache => ({ keys: null, expiresAt: 0, forcedAt: -300000 });
const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
// keep in sync with TEAM_PATTERN in auth.ts
const TEAM_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/;

export async function getAccessKeys(
  cache: AccessKeyCache,
  env: unknown,
  fetchFn: typeof fetch,
  nowMs: number,
  options: { force: boolean },
): Promise<{ ok: true; keys: AccessKeySet } | { ok: false; code: 'upstream_unavailable' }> {
  if (cache.keys !== null && !options.force && nowMs < cache.expiresAt) return { ok: true, keys: cache.keys };
  if (cache.keys !== null && options.force && nowMs - cache.forcedAt < 300000) return { ok: true, keys: cache.keys };
  if (!plain(env) || !Object.hasOwn(env, 'ACCESS_TEAM_DOMAIN')) {
    return { ok: false, code: 'upstream_unavailable' };
  }
  const domain = env.ACCESS_TEAM_DOMAIN;
  if (typeof domain !== 'string' || !TEAM_PATTERN.test(domain)) {
    return { ok: false, code: 'upstream_unavailable' };
  }
  const fetched = await boundedFetch(fetchFn, `https://${domain}/cdn-cgi/access/certs`, {
    maxBytes: 65536, timeoutMs: 5000, headers: {},
  });
  if (!fetched.ok || fetched.status !== 200) return cache.keys === null
    ? { ok: false, code: 'upstream_unavailable' }
    : { ok: true, keys: cache.keys };
  let value: unknown;
  try {
    value = JSON.parse(fetched.text);
  } catch {
    return cache.keys === null ? { ok: false, code: 'upstream_unavailable' } : { ok: true, keys: cache.keys };
  }
  const imported = await importAccessJwks(value);
  if (!imported.ok) return cache.keys === null ? { ok: false, code: 'upstream_unavailable' } : { ok: true, keys: cache.keys };
  cache.keys = imported.keys;
  cache.expiresAt = nowMs + 3600000;
  if (options.force) cache.forcedAt = nowMs;
  return imported;
}
