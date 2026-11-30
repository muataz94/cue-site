import type { D1Database } from './db';

// Credential-free GitHub reads for the skill import (Task 13l, threat 5). Exactly two request shapes, built from encoded repo
// parts; redirects are never followed automatically; every response is capped. The caller injects fetchFn.

export type RepoParts = { owner: string; repo: string };
export type CacheEntry = { etag: string | null; body: string };
export type GithubCache = { get(key: string): Promise<CacheEntry | null>; put(key: string, entry: CacheEntry): Promise<void> };
export type GithubResult = { kind: 'ok'; text: string } | { kind: 'not_found' } | { kind: 'rate_limited' } | { kind: 'unavailable' };

const SQL = {
  cacheGet: 'SELECT etag, body FROM github_cache WHERE key = ?',
  cachePut: 'INSERT INTO github_cache(key, etag, body, http_status, fetched_at) VALUES(?, ?, ?, 200, ?) ON CONFLICT(key) DO UPDATE SET etag = excluded.etag, body = excluded.body, http_status = excluded.http_status, fetched_at = excluded.fetched_at',
} as const;

const CAP_BYTES = 262144;
const TIMEOUT_MS = 5000;
const REDIRECT_STATUSES = [301, 302, 307];
const REPO_REDIRECT = /^https:\/\/api\.github\.com\/repositories\/\d+$/;
const README_REDIRECT = /^https:\/\/api\.github\.com\/repositories\/\d+\/readme$/;

export function createGithubCache(db: D1Database, nowIso: string): GithubCache {
  return {
    async get(key) {
      const row = await db.prepare(SQL.cacheGet).bind(key).first<{ etag: string | null; body: string | null }>();
      return row === null || row.body === null ? null : { etag: row.etag, body: row.body };
    },
    async put(key, entry) {
      await db.prepare(SQL.cachePut).bind(key, entry.etag, entry.body, nowIso).run();
    },
  };
}

const repoUrl = (parts: RepoParts): string =>
  `https://api.github.com/repos/${encodeURIComponent(parts.owner)}/${encodeURIComponent(parts.repo)}`;

type Raw = { status: number; location: string | null; etag: string | null; bytes: Uint8Array };

// One GET with a 5 s timeout. Returns null on any failure, an over-cap body (unless truncating) or a network error.
async function request(fetchFn: typeof fetch, url: string, accept: string, etag: string | null, truncate: boolean): Promise<Raw | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchFn(url, {
      redirect: 'manual',
      signal: controller.signal,
      headers: {
        Accept: accept,
        'User-Agent': 'cue-cp',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(etag === null ? {} : { 'If-None-Match': etag }),
      },
    });
    const head = { status: response.status, location: response.headers.get('Location'), etag: response.headers.get('ETag') };
    if (response.status !== 200) {
      await response.body?.cancel();
      return { ...head, bytes: new Uint8Array(0) };
    }
    const declared = response.headers.get('Content-Length');
    if (!truncate && declared !== null && (!/^\d+$/.test(declared) || Number(declared) > CAP_BYTES)) {
      await response.body?.cancel();
      return null;
    }
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (reader !== undefined && length <= CAP_BYTES) {
      const part = await reader.read();
      if (part.done) break;
      chunks.push(part.value);
      length += part.value.length;
    }
    if (reader !== undefined && length > CAP_BYTES) await reader.cancel();
    if (length > CAP_BYTES && !truncate) return null;
    const all = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      all.set(chunk, offset);
      offset += chunk.length;
    }
    if (length <= CAP_BYTES) return { ...head, bytes: all };
    // Cut at the cap, then back up over any continuation bytes so a multi-byte character is never split.
    let end = CAP_BYTES;
    while (end > 0 && ((all[end] ?? 0) & 0xc0) === 0x80) end -= 1;
    return { ...head, bytes: all.slice(0, end) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resource(
  fetchFn: typeof fetch,
  cache: GithubCache,
  parts: RepoParts,
  kind: 'repo' | 'readme',
): Promise<GithubResult> {
  const readme = kind === 'readme';
  const key = `${kind}:${parts.owner.toLowerCase()}/${parts.repo.toLowerCase()}`;
  const url = readme ? `${repoUrl(parts)}/readme` : repoUrl(parts);
  const accept = readme ? 'application/vnd.github.raw+json' : 'application/vnd.github+json';
  const cached = await cache.get(key);
  const etag = cached === null ? null : cached.etag;
  let raw = await request(fetchFn, url, accept, etag, readme);
  if (raw === null) return { kind: 'unavailable' };
  if (raw.status >= 300 && raw.status < 400 && raw.status !== 304) {
    // One rename redirect, only to the repositories/<id> form of the same resource.
    const allowed = readme ? README_REDIRECT : REPO_REDIRECT;
    if (!REDIRECT_STATUSES.includes(raw.status) || raw.location === null || !allowed.test(raw.location)) return { kind: 'unavailable' };
    raw = await request(fetchFn, raw.location, accept, etag, readme);
    if (raw === null || (raw.status >= 300 && raw.status < 400 && raw.status !== 304)) return { kind: 'unavailable' };
  }
  if (raw.status === 304) return cached === null ? { kind: 'unavailable' } : { kind: 'ok', text: cached.body };
  if (raw.status === 404) return { kind: 'not_found' };
  if (raw.status === 403 || raw.status === 429) return { kind: 'rate_limited' };
  if (raw.status !== 200) return { kind: 'unavailable' };
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: !readme, ignoreBOM: false }).decode(raw.bytes);
  } catch {
    return { kind: 'unavailable' };
  }
  try {
    await cache.put(key, { etag: raw.etag, body: text });
  } catch {
    // The cache only saves a request later; losing a write is not a failure.
  }
  return { kind: 'ok', text };
}

export const fetchRepo = (fetchFn: typeof fetch, cache: GithubCache, parts: RepoParts): Promise<GithubResult> =>
  resource(fetchFn, cache, parts, 'repo');
export const fetchReadme = (fetchFn: typeof fetch, cache: GithubCache, parts: RepoParts): Promise<GithubResult> =>
  resource(fetchFn, cache, parts, 'readme');
