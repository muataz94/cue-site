import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { README, README_URL, REPO_URL, recorder, repoJson } from '../../tests/fixtures/cp/github-fake';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createGithubCache, fetchReadme, fetchRepo, type CacheEntry, type GithubCache } from '../src/github';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
afterEach(() => vi.useRealTimers());

const parts = { owner: 'owner', repo: 'repo' };
const memoryCache = (): GithubCache & { entries: Map<string, CacheEntry> } => {
  const entries = new Map<string, CacheEntry>();
  return {
    entries,
    async get(key) { return entries.get(key) ?? null; },
    async put(key, entry) { entries.set(key, entry); },
  };
};
const headersOf = (init: RequestInit | undefined): Record<string, string> => Object.fromEntries(new Headers(init?.headers).entries());
const redirect = (status: number, location: string): Response => new Response('', { status, headers: { Location: location } });

it('requests exactly the built URL with exactly three headers, manual redirects and no auth header', async () => {
  const { fetchFn, calls } = recorder(() => Response.json(repoJson()));
  const result = await fetchRepo(fetchFn, memoryCache(), parts);
  expect(result).toEqual({ kind: 'ok', text: JSON.stringify(repoJson()) });
  expect(calls.map((call) => call.url)).toEqual([REPO_URL]);
  expect(headersOf(calls[0]?.init)).toEqual({
    accept: 'application/vnd.github+json',
    'user-agent': 'cue-cp',
    'x-github-api-version': '2022-11-28',
  });
  expect(calls[0]?.init?.redirect).toBe('manual');
  expect(calls[0]?.init?.method ?? 'GET').toBe('GET');
  expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal);
});

it('asks for the raw README media type on the readme URL only', async () => {
  const { fetchFn, calls } = recorder(() => new Response(README));
  expect(await fetchReadme(fetchFn, memoryCache(), parts)).toEqual({ kind: 'ok', text: README });
  expect(calls.map((call) => call.url)).toEqual([README_URL]);
  expect(headersOf(calls[0]?.init).accept).toBe('application/vnd.github.raw+json');
  expect(Object.keys(headersOf(calls[0]?.init)).sort()).toEqual(['accept', 'user-agent', 'x-github-api-version']);
});

it('builds the URL from encoded parts, so a hostile part cannot add a path or a query', async () => {
  const { fetchFn, calls } = recorder(() => new Response('{}'));
  await fetchRepo(fetchFn, memoryCache(), { owner: 'o?x#y', repo: 'r/../z' });
  expect(calls[0]?.url).toBe('https://api.github.com/repos/o%3Fx%23y/r%2F..%2Fz');
});

it('maps 404 to not_found, 403 and 429 to rate_limited, and everything else to unavailable', async () => {
  const outcome = async (status: number) => fetchRepo(recorder(() => new Response('', { status })).fetchFn, memoryCache(), parts);
  expect(await outcome(404)).toEqual({ kind: 'not_found' });
  expect(await outcome(403)).toEqual({ kind: 'rate_limited' });
  expect(await outcome(429)).toEqual({ kind: 'rate_limited' });
  for (const status of [301 - 1, 401, 410, 500, 502, 503]) expect(await outcome(status), String(status)).toEqual({ kind: 'unavailable' });
});

it('maps a thrown fetch and a body that is not UTF-8 JSON text to unavailable', async () => {
  const thrown = recorder(() => { throw new TypeError('down'); });
  expect(await fetchRepo(thrown.fetchFn, memoryCache(), parts)).toEqual({ kind: 'unavailable' });
  const binary = recorder(() => new Response(new Uint8Array([0xff, 0xfe, 0x00])));
  expect(await fetchRepo(binary.fetchFn, memoryCache(), parts)).toEqual({ kind: 'unavailable' });
});

it('does not follow a redirect to another host and reports unavailable', async () => {
  for (const location of [
    'https://evil.example/repositories/1', 'https://api.github.com.evil/repositories/1', 'http://api.github.com/repositories/1',
    'https://api.github.com/repos/other/repo', 'https://api.github.com/repositories/abc', 'https://api.github.com/repositories/1/readme',
    'https://api.github.com/repositories/1?x=1', '/repositories/1', 'https://user@api.github.com/repositories/1',
  ]) {
    const { fetchFn, calls } = recorder(() => redirect(301, location));
    expect(await fetchRepo(fetchFn, memoryCache(), parts), location).toEqual({ kind: 'unavailable' });
    expect(calls, location).toHaveLength(1);
  }
});

it('follows one rename redirect to api.github.com/repositories/<id> and a second redirect fails', async () => {
  for (const status of [301, 302, 307]) {
    const target = 'https://api.github.com/repositories/4242';
    const { fetchFn, calls } = recorder((url) => (url === REPO_URL ? redirect(status, target) : Response.json(repoJson({ name: 'renamed' }))));
    const result = await fetchRepo(fetchFn, memoryCache(), parts);
    expect(result.kind, String(status)).toBe('ok');
    expect(calls.map((call) => call.url)).toEqual([REPO_URL, target]);
    expect(headersOf(calls[1]?.init).accept).toBe('application/vnd.github+json');
    expect(calls[1]?.init?.redirect).toBe('manual');
  }
  const twice = recorder((url) => redirect(301, url === REPO_URL ? 'https://api.github.com/repositories/1' : 'https://api.github.com/repositories/2'));
  expect(await fetchRepo(twice.fetchFn, memoryCache(), parts)).toEqual({ kind: 'unavailable' });
  expect(twice.calls).toHaveLength(2);
  const permanent = recorder(() => redirect(308, 'https://api.github.com/repositories/4242'));
  expect(await fetchRepo(permanent.fetchFn, memoryCache(), parts)).toEqual({ kind: 'unavailable' });
  expect(permanent.calls).toHaveLength(1);
});

it('allows the readme redirect only to the readme form of repositories/<id>', async () => {
  const { fetchFn, calls } = recorder((url) => (url === README_URL ? redirect(301, 'https://api.github.com/repositories/4242/readme') : new Response(README)));
  expect(await fetchReadme(fetchFn, memoryCache(), parts)).toEqual({ kind: 'ok', text: README });
  expect(calls).toHaveLength(2);
  const wrong = recorder(() => redirect(301, 'https://api.github.com/repositories/4242'));
  expect(await fetchReadme(wrong.fetchFn, memoryCache(), parts)).toEqual({ kind: 'unavailable' });
});

it('sends If-None-Match from the cache and answers a 304 from the cached body without reading a body', async () => {
  const cache = memoryCache();
  const first = recorder(() => Response.json(repoJson(), { headers: { ETag: '"v1"' } }));
  const fresh = await fetchRepo(first.fetchFn, cache, parts);
  expect(fresh.kind).toBe('ok');
  expect(headersOf(first.calls[0]?.init)).not.toHaveProperty('if-none-match');
  expect([...cache.entries.values()][0]).toMatchObject({ etag: '"v1"' });

  const second = recorder(() => new Response(null, { status: 304 }));
  const cached = await fetchRepo(second.fetchFn, cache, parts);
  expect(cached).toEqual(fresh);
  expect(headersOf(second.calls[0]?.init)['if-none-match']).toBe('"v1"');
  expect(Object.keys(headersOf(second.calls[0]?.init)).sort()).toEqual(['accept', 'if-none-match', 'user-agent', 'x-github-api-version']);
  expect(second.calls).toHaveLength(1);
});

it('stores the ETag and body in github_cache through the D1 cache', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const cache = createGithubCache(opened.db, '2026-11-30T08:00:00Z');
  expect(await cache.get('repo:owner/repo')).toBeNull();
  const first = recorder(() => Response.json(repoJson(), { headers: { ETag: '"v9"' } }));
  expect((await fetchRepo(first.fetchFn, cache, parts)).kind).toBe('ok');
  const row = await opened.db.prepare('SELECT key, etag, http_status, fetched_at FROM github_cache').first<Record<string, unknown>>();
  expect(row).toMatchObject({ etag: '"v9"', http_status: 200, fetched_at: '2026-11-30T08:00:00Z' });
  const second = recorder(() => new Response(null, { status: 304 }));
  expect((await fetchRepo(second.fetchFn, cache, parts)).kind).toBe('ok');
  expect(headersOf(second.calls[0]?.init)['if-none-match']).toBe('"v9"');
  opened.close();
});

it('rejects a repo JSON over 256 KB, by header and by stream', async () => {
  const big = 'x'.repeat(262145);
  const declared = recorder(() => new Response(big, { headers: { 'Content-Length': String(big.length) } }));
  expect(await fetchRepo(declared.fetchFn, memoryCache(), parts)).toEqual({ kind: 'unavailable' });
  const stream = recorder(() => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(200000));
      controller.enqueue(new Uint8Array(62145));
      controller.close();
    },
  })));
  expect(await fetchRepo(stream.fetchFn, memoryCache(), parts)).toEqual({ kind: 'unavailable' });
  const exact = recorder(() => new Response(' '.repeat(262144)));
  expect((await fetchRepo(exact.fetchFn, memoryCache(), parts)).kind).toBe('ok');
});

it('truncates a README over 256 KB instead of rejecting it, and never splits a multi-byte character', async () => {
  const text = `${'a'.repeat(262143)}\u20AC and the rest of a very long README`;
  const { fetchFn } = recorder(() => new Response(text));
  const result = await fetchReadme(fetchFn, memoryCache(), parts);
  expect(result.kind).toBe('ok');
  if (result.kind !== 'ok') return;
  expect(result.text).toBe('a'.repeat(262143));
  expect(result.text).not.toContain('\uFFFD');
  expect(new TextEncoder().encode(result.text).length).toBeLessThanOrEqual(262144);

  const exact = `${'a'.repeat(262141)}\u20AC`;
  const whole = await fetchReadme(recorder(() => new Response(exact)).fetchFn, memoryCache(), parts);
  expect(whole).toEqual({ kind: 'ok', text: exact });
});

it('keeps a README that is not valid UTF-8 readable instead of failing', async () => {
  const { fetchFn } = recorder(() => new Response(new Uint8Array([72, 105, 0xff, 33])));
  const result = await fetchReadme(fetchFn, memoryCache(), parts);
  expect(result.kind).toBe('ok');
});

it('times out after 5 seconds using fake timers', async () => {
  vi.useFakeTimers();
  const hang: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const pending = fetchRepo(hang, memoryCache(), parts);
  await vi.advanceTimersByTimeAsync(5000);
  await expect(pending).resolves.toEqual({ kind: 'unavailable' });
});

it('never sends an auth header or any other header, on either request', async () => {
  const { fetchFn, calls } = recorder((url) => (url === REPO_URL ? Response.json(repoJson()) : new Response(README)));
  const cache = memoryCache();
  await fetchRepo(fetchFn, cache, parts);
  await fetchReadme(fetchFn, cache, parts);
  for (const call of calls) {
    const names = Object.keys(headersOf(call.init));
    expect(names.every((name) => ['accept', 'user-agent', 'x-github-api-version', 'if-none-match'].includes(name))).toBe(true);
    expect(JSON.stringify(call.init)).not.toMatch(/auth|token|bearer/iu);
  }
});
