import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { AUD, ENV, NOW, OWNER, TEAM, jwksOf, makeRsaKey, signJwt } from '../../tests/helpers/access-jwt';
import { createAccessKeyCache } from '../src/access-certs';
import { createCpApp } from '../src/cp';
import { cpSecurityHeaders } from '../src/http';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const SPEC_CSP = "default-src 'self'; script-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none';";
const BASE = 'https://cue-cp.example.workers.dev';
const key = makeRsaKey('assets-key');
type AssetCall = { path: string; method: string };
let opened: ReturnType<typeof openTestD1>;
let calls: AssetCall[];
let assetStatus: number;

const assets = {
  fetch: async (request: Request): Promise<Response> => {
    const path = new URL(request.url).pathname;
    calls.push({ path, method: request.method });
    if (assetStatus === 404) return new Response('ASSET_NOT_FOUND_BODY', { status: 404, headers: { 'Content-Type': 'text/plain' } });
    const type = path.endsWith('.js') ? 'text/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8';
    return new Response(`ASSET ${path}`, { status: 200, headers: { 'Content-Type': type, 'Content-Security-Policy': 'default-src *', 'Cache-Control': 'public, max-age=3600' } });
  },
};
const certsFetch: typeof fetch = async (input) => String(input) === `https://${TEAM}/cdn-cgi/access/certs`
  ? Response.json(jwksOf(key)) : new Response('', { status: 404 });
const app = (withAssets = true) => createCpApp({
  env: { DB: opened.db, ...ENV, ...(withAssets ? { ASSETS: assets } : {}) },
  fetchFn: certsFetch, clock: () => NOW * 1000, random: (length) => new Uint8Array(length).fill(7), keyCache: createAccessKeyCache(),
});
const jwt = (payload: Record<string, unknown> = {}) => signJwt({
  header: { alg: 'RS256', kid: key.kid, typ: 'JWT' },
  payload: { iss: `https://${TEAM}`, aud: AUD, exp: NOW + 600, iat: NOW, email: OWNER, type: 'app', ...payload },
  key,
});
const request = (path: string, method = 'GET', token: string | null = jwt()) => new Request(`${BASE}${path}`, {
  method, headers: token === null ? {} : { 'Cf-Access-Jwt-Assertion': token },
});
const generic404 = async (response: Response) => {
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: { code: 'not_found', message: expect.any(String) } });
};

beforeEach(() => { opened = openTestD1(); applyMigrations(opened.db); calls = []; assetStatus = 200; });
afterEach(() => { vi.restoreAllMocks(); opened.close(); });

it.each(['/', '/app.js', '/lib/dom.js'])('refuses %s without the owner JWT and never calls ASSETS', async (path) => {
  const response = await app().fetch(request(path, 'GET', null));
  expect(response.status).toBe(401);
  expect((await response.json()).error.code).toBe('unauthorized');
  expect(calls).toEqual([]);
});

it('refuses a wrong-audience JWT (401) and a non-owner email (403) without calling ASSETS', async () => {
  expect((await app().fetch(request('/', 'GET', jwt({ aud: 'f'.repeat(64) })))).status).toBe(401);
  expect((await app().fetch(request('/', 'GET', jwt({ email: 'someone@example.com' })))).status).toBe(403);
  expect(calls).toEqual([]);
});

it.each([['/', 'text/html; charset=utf-8'], ['/app.js', 'text/javascript'], ['/cp.css', 'text/css'], ['/lib/dom.js', 'text/javascript']])(
  'serves %s to the owner with every CP security header and no D1 work', async (path, type) => {
    const prepare = vi.spyOn(opened.db, 'prepare');
    const response = await app().fetch(request(path));
    expect(prepare).not.toHaveBeenCalled();
    expect(calls).toEqual([{ path, method: 'GET' }]);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(`ASSET ${path}`);
    expect(response.headers.get('Content-Type')).toBe(type);
    for (const [name, value] of Object.entries(cpSecurityHeaders)) expect(response.headers.get(name), name).toBe(value);
    expect(response.headers.get('Content-Security-Policy')).toBe(SPEC_CSP);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    prepare.mockRestore();
    expect((await opened.db.prepare('SELECT COUNT(*) AS n FROM rate_limits').first<{ n: number }>())?.n).toBe(0);
  },
);

it('answers HEAD with headers and no body', async () => {
  const response = await app().fetch(request('/app.js', 'HEAD'));
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Security-Policy')).toBe(SPEC_CSP);
  expect(await response.text()).toBe('');
  expect(calls).toEqual([{ path: '/app.js', method: 'HEAD' }]);
});

it.each(['POST', 'PUT', 'DELETE', 'PATCH'])('gives the generic 404 to %s on a UI path before auth', async (method) => {
  await generic404(await app().fetch(request('/app.js', method, null)));
  await generic404(await app().fetch(request('/', method)));
  expect(calls).toEqual([]);
});

it.each(['/x.php', '/lib/a/b.js', '/.env', '/index.html/', '/APP.JS', '/lib/', '/a.json', `/${'a'.repeat(41)}.js`])('gives the generic 404 for %s without calling ASSETS', async (path) => {
  await generic404(await app().fetch(request(path)));
  await generic404(await app().fetch(request(path, 'GET', null)));
  expect(calls).toEqual([]);
});

it('treats a dot-dot encoded path as the normalised asset path, still behind the owner check (B110)', async () => {
  expect(new URL(request('/%2e%2e/app.js').url).pathname).toBe('/app.js');
  expect((await app().fetch(request('/%2e%2e/app.js', 'GET', null))).status).toBe(401);
  expect(calls).toEqual([]);
  expect((await app().fetch(request('/%2e%2e/app.js'))).status).toBe(200);
  expect(calls).toEqual([{ path: '/app.js', method: 'GET' }]);
});

it('turns an asset 404 into the generic 404 body, and gives 404 when ASSETS is absent', async () => {
  assetStatus = 404;
  const missing = await app().fetch(request('/nothing.js'));
  await generic404(missing);
  expect(calls).toEqual([{ path: '/nothing.js', method: 'GET' }]);
  calls = [];
  await generic404(await app(false).fetch(request('/app.js')));
  expect(calls).toEqual([]);
});

it('keeps the API, media and /mcp behaviour unchanged', async () => {
  const overview = await app().fetch(request('/api/admin/overview'));
  expect(overview.status).toBe(200);
  expect(overview.headers.get('Content-Security-Policy')).toBe(SPEC_CSP);
  expect((await app().fetch(request('/api/admin/overview', 'GET', null))).status).toBe(401);
  expect((await app().fetch(request(`/media/${'a'.repeat(64)}`))).status).toBe(404);
  await generic404(await app().fetch(request('/mcp', 'POST', null)));
  await generic404(await app().fetch(request('/mcp')));
  expect(calls).toEqual([]);
});


it.each([301, 302, 307, 308, 304, 206, 400, 500, 503])('maps asset status %s to the secured generic 404 without Location or body text (L-3)', async (status) => {
  assetStatus = 404;
  const reference = await app().fetch(request('/missing.js'));
  const expected = await reference.text();
  const assetFetch = vi.fn(async (_request: Request) => new Response(status === 304 ? null : 'ASSET-BODY', {
    status, headers: { 'Content-Type': 'text/plain', Location: 'https://asset.example/redirect' },
  }));
  const testApp = createCpApp({
    env: { DB: opened.db, ...ENV, ASSETS: { fetch: assetFetch } },
    fetchFn: certsFetch, clock: () => NOW * 1000, random: (length) => new Uint8Array(length).fill(7), keyCache: createAccessKeyCache(),
  });
  const prepare = vi.spyOn(opened.db, 'prepare');
  const response = await testApp.fetch(request('/app.js'));
  expect(response.status).toBe(404);
  const body = await response.text();
  expect(body).toBe(expected);
  expect(body).not.toContain('ASSET-BODY');
  for (const [name, value] of Object.entries(cpSecurityHeaders)) expect(response.headers.get(name), name).toBe(value);
  expect(response.headers.get('Location')).toBeNull();
  expect(assetFetch).toHaveBeenCalledTimes(1);
  expect(prepare).not.toHaveBeenCalled();
});

it.each(['GET', 'HEAD'])('keeps a 200 asset for %s with its content type and every CP header (L-3)', async (method) => {
  const assetFetch = vi.fn(async (_request: Request) => new Response('ASSET-BODY', { status: 200, headers: { 'Content-Type': 'text/javascript' } }));
  const testApp = createCpApp({
    env: { DB: opened.db, ...ENV, ASSETS: { fetch: assetFetch } },
    fetchFn: certsFetch, clock: () => NOW * 1000, random: (length) => new Uint8Array(length).fill(7), keyCache: createAccessKeyCache(),
  });
  const prepare = vi.spyOn(opened.db, 'prepare');
  const response = await testApp.fetch(request('/app.js', method));
  expect(response.status).toBe(200);
  expect(await response.text()).toBe(method === 'HEAD' ? '' : 'ASSET-BODY');
  expect(response.headers.get('Content-Type')).toBe('text/javascript');
  for (const [name, value] of Object.entries(cpSecurityHeaders)) expect(response.headers.get(name), name).toBe(value);
  expect(assetFetch).toHaveBeenCalledTimes(1);
  expect(prepare).not.toHaveBeenCalled();
});

