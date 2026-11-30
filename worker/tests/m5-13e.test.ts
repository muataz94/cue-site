import { beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';
import { createAccessKeyCache, getAccessKeys } from '../src/access-certs';
import { createCpApp } from '../src/cp';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { AUD, ENV, NOW, OWNER, TEAM, jwksOf, makeRsaKey, signJwt } from '../../tests/helpers/access-jwt';
import { createPrompt } from '../src/db';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const BASE = 'https://cue-cp.example.workers.dev';
const tokenFor = (key: ReturnType<typeof makeRsaKey>, exp = NOW + 600) => signJwt({
  header: { alg: 'RS256', kid: key.kid, typ: 'JWT' },
  payload: { iss: `https://${TEAM}`, aud: AUD, exp, iat: NOW, email: OWNER, type: 'app' },
  key,
});
const settingsReq = (key: ReturnType<typeof makeRsaKey>, exp = NOW + 600) =>
  new Request(`${BASE}/api/admin/settings`, { headers: { 'Cf-Access-Jwt-Assertion': tokenFor(key, exp) } });

const certApp = (fetchFn: typeof fetch, clock: () => number) => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const app = createCpApp({ env: { DB: opened.db, ...ENV }, fetchFn, clock, random: (n) => new Uint8Array(n), keyCache: createAccessKeyCache() });
  return { app, close: opened.close };
};

it('does not refetch certs for a second unknown kid within five minutes (13e certs)', async () => {
  const known = makeRsaKey('known');
  let calls = 0;
  const { app, close } = certApp(async () => { calls += 1; return Response.json(jwksOf(known)); }, () => NOW * 1000);
  expect((await app.fetch(settingsReq(makeRsaKey('stranger-1')))).status).toBe(401);
  expect(calls).toBe(2);
  expect((await app.fetch(settingsReq(makeRsaKey('stranger-2')))).status).toBe(401);
  expect(calls).toBe(2);
  close();
});

it('refreshes certs after 61 minutes (13e certs)', async () => {
  const known = makeRsaKey('known');
  let calls = 0;
  let now = NOW * 1000;
  const { app, close } = certApp(async () => { calls += 1; return Response.json(jwksOf(known)); }, () => now);
  expect((await app.fetch(settingsReq(known))).status).toBe(200);
  now += 61 * 60 * 1000;
  expect((await app.fetch(settingsReq(known, NOW + 61 * 60 + 600))).status).toBe(200);
  expect(calls).toBe(2);
  close();
});

const badResponses: [string, () => Response][] = [
  ['redirect', () => new Response('', { status: 302, headers: { Location: 'https://evil.example/' } })],
  ['oversized body', () => new Response('x'.repeat(65537))],
  ['bad JSON', () => new Response('{')],
];

for (const [name, make] of badResponses) {
  it(`answers 502 with an empty cert cache on a ${name}, and keeps a loaded cache (13e certs)`, async () => {
    const known = makeRsaKey('known');
    const empty = certApp(async () => make(), () => NOW * 1000);
    const denied = await empty.app.fetch(settingsReq(known));
    expect(denied.status).toBe(502);
    expect(await denied.json()).toMatchObject({ error: { code: 'upstream_unavailable' } });
    empty.close();

    let bad = false;
    let now = NOW * 1000;
    const kept = certApp(async () => (bad ? make() : Response.json(jwksOf(known))), () => now);
    expect((await kept.app.fetch(settingsReq(known))).status).toBe(200);
    bad = true;
    now += 61 * 60 * 1000;
    expect((await kept.app.fetch(settingsReq(known, NOW + 61 * 60 + 600))).status).toBe(200);
    kept.close();
  });
}

it('refuses a bad cert response for an empty cache at the lib level too (13e certs)', async () => {
  for (const [, make] of badResponses) {
    await expect(getAccessKeys(createAccessKeyCache(), ENV, async () => make(), 0, { force: false })).resolves.toEqual({ ok: false, code: 'upstream_unavailable' });
  }
});

it('resets the owner rate limit in a new window through the app (13e rate limit)', async () => {
  const opened = await openCpApp();
  await opened.db.prepare("INSERT INTO rate_limits(bucket, window_start, count) VALUES('owner', ?, 600)").bind(NOW).run();
  expect((await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/settings'))).status).toBe(429);
  opened.setNow(NOW * 1000 + 600_000);
  expect((await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/settings'))).status).toBe(200);
  opened.close();
});

const skill = {
  repoOwner: 'owner', repoName: 'repo', displayName: 'Name', descriptionEn: null, descriptionAr: null, category: 'other',
  tags: [], licenseSpdx: null, homepageUrl: null, installCommand: null, placeSkillsPage: true, placeHome: false,
  language: 'en_ar', pinned: false, sortOrder: 1000,
};

it('rejects forbidden keys in fields and unknown top-level keys without echoing them (13e mass assignment)', async () => {
  const opened = await openCpApp();
  const id = (await (await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill))).json()).item.id;
  const valid: Record<string, unknown> = { status: 'hidden', rev: 9, id: 'sk_11111111111111111111111111', createdBy: 'system', __proto__: { polluted: true } };
  for (const key of ['status', 'rev', 'id', 'createdBy', '__proto__']) {
    const fields: Record<string, unknown> = { displayName: 'ok' };
    Object.defineProperty(fields, key, { value: Object.getOwnPropertyDescriptor(valid, key)?.value ?? valid[key], enumerable: true, configurable: true, writable: true });
    const response = await opened.app.fetch(opened.ownerRequest('PATCH', `/api/admin/skills/${id}`, { rev: 1, fields }));
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(JSON.parse(text)).toMatchObject({ error: { code: 'validation_failed', fields: { body: 'unknown_key' } } });
    expect(text).not.toContain(`"${key}"`);
  }
  const top = await opened.app.fetch(opened.ownerRequest('PATCH', `/api/admin/skills/${id}`, { rev: 1, fields: { displayName: 'ok' }, bogusTopKey: 1 }));
  expect(top.status).toBe(400);
  expect(await top.text()).not.toContain('bogusTopKey');
  expect(await opened.db.prepare('SELECT rev, status, created_by FROM skills WHERE id = ?').bind(id).first()).toMatchObject({ rev: 1, status: 'draft', created_by: 'owner' });
  opened.close();
});

const emptyTemplate = {
  slug: 'empty', kind: 'own', nameEn: null, nameAr: null, descEn: null, descAr: null, category: 'landing', tags: [],
  previewUrl: null, downloadUrl: null, downloadBytes: null, licenseSpdx: null, placeTemplatesPage: false, placeHome: false,
  placeCategory: false, placeSearch: false, language: 'en_ar', showFrom: null, hideAfter: null, pinned: false, sortOrder: 1000,
};

it('rejects owner publish, lists every missing template field and refuses a prompt without a prompt (13e transitions)', async () => {
  const opened = await openCpApp();
  const skillId = (await (await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill))).json()).item.id;
  const published = await opened.app.fetch(opened.ownerRequest('POST', `/api/admin/skills/${skillId}/transition`, { rev: 1, to: 'published' }));
  expect(published.status).toBe(400);
  expect(await published.json()).toMatchObject({ error: { fields: { to: 'not_allowed' } } });

  const created = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/templates', emptyTemplate));
  expect(created.status, await created.clone().text()).toBe(201);
  const templateId = (await created.json()).item.id;
  const pending = await opened.app.fetch(opened.ownerRequest('POST', `/api/admin/templates/${templateId}/transition`, { rev: 1, to: 'pending_review' }));
  expect(pending.status).toBe(200);
  const approved = await opened.app.fetch(opened.ownerRequest('POST', `/api/admin/templates/${templateId}/transition`, { rev: 2, to: 'approved' }));
  expect(approved.status).toBe(400);
  const fields = Object.keys((await approved.json()).error.fields);
  expect(fields).toEqual(expect.arrayContaining(['nameEn', 'descEn', 'previewUrl', 'media.desktop', 'downloadUrl', 'licenseSpdx', 'placements']));

  expect((await createPrompt(opened.db, { videoId: 'abcdefghijk', title: 'T', hasPrompt: false, promptSha256: null, category: 'other', publishedAt: '2026-11-01T00:00:00Z' }, '2026-11-29T08:00:00Z')).ok).toBe(true);
  const toPending = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/prompts/abcdefghijk/transition', { rev: 1, to: 'pending_review' }));
  expect(toPending.status, await toPending.clone().text()).toBe(200);
  const noPrompt = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/prompts/abcdefghijk/transition', { rev: 2, to: 'approved' }));
  expect(noPrompt.status).toBe(400);
  opened.close();
});

it('sets each of the five settings and rejects a bad key or value (13e settings)', async () => {
  const opened = await openCpApp();
  for (const [key, value] of [['youtube.auto_publish', '1'], ['skills.auto_publish', '1'], ['templates.auto_publish', '1'], ['youtube.reapprove_on_edit', '1'], ['ai.drafting', 'off']]) {
    expect((await opened.app.fetch(opened.ownerRequest('PATCH', '/api/admin/settings', { key, value }))).status).toBe(200);
  }
  expect((await opened.app.fetch(opened.ownerRequest('PATCH', '/api/admin/settings', { key: 'nope', value: '1' }))).status).toBe(400);
  expect((await opened.app.fetch(opened.ownerRequest('PATCH', '/api/admin/settings', { key: 'youtube.auto_publish', value: 'yes' }))).status).toBe(400);
  opened.close();
});

it('puts the CSP and security headers on success and error responses (13e headers)', async () => {
  const opened = await openCpApp();
  const ok = await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/settings'));
  const missing = await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/skills/sk_00000000000000000000000000'));
  const denied = await opened.app.fetch(new Request(`${BASE}/api/admin/settings`));
  expect([ok.status, missing.status, denied.status]).toEqual([200, 404, 401]);
  for (const response of [ok, missing, denied]) {
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  }
  opened.close();
});

it('answers 500 internal with the generic message when the database throws (13e errors)', async () => {
  const opened = await openCpApp();
  const key = makeRsaKey('k');
  const db = { prepare: () => { throw new Error('SECRET_DB_DETAIL'); } } as unknown as typeof opened.db;
  const app = createCpApp({ env: { DB: db, ...ENV }, fetchFn: async () => Response.json(jwksOf(key)), clock: () => NOW * 1000, random: (n) => new Uint8Array(n), keyCache: createAccessKeyCache() });
  const response = await app.fetch(settingsReq(key));
  expect(response.status).toBe(500);
  const text = await response.text();
  expect(JSON.parse(text)).toMatchObject({ error: { code: 'internal', message: 'Internal server error.' } });
  expect(text).not.toContain('SECRET_DB_DETAIL');
  opened.close();
});

it('guards PATCH, DELETE, upload and media routes of every kind against missing auth and forged writes (13e guard)', async () => {
  const opened = await openCpApp();
  const id = await (async () => (await (await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/templates', emptyTemplate))).json()).item.id)();
  const routes: [string, string][] = [
    ['PATCH', `/api/admin/templates/${id}`], ['DELETE', `/api/admin/templates/${id}`],
    ['POST', `/api/admin/templates/${id}/transition`], ['PUT', `/api/admin/templates/${id}/media/desktop?rev=1`],
    ['DELETE', `/api/admin/templates/${id}/media/desktop`], ['POST', `/api/admin/templates/${id}/download/refresh`],
    ['PATCH', '/api/admin/settings'], ['POST', '/api/admin/sync/youtube'], ['GET', `/api/admin/templates/${id}`],
    ['GET', `/media/${'a'.repeat(64)}`], ['GET', '/api/admin/audit'], ['GET', '/api/admin/review'],
  ];
  for (const [method, path] of routes) {
    const bare = await opened.app.fetch(new Request(`${BASE}${path}`, { method, ...(method === 'GET' ? {} : { body: '{}' }) }));
    expect(bare.status, `${method} ${path} bare`).toBe(method === 'GET' ? 401 : 403);
    if (method !== 'GET') {
      const real = method === 'PUT' ? opened.ownerRawRequest(method, path, new Uint8Array(2), 'image/png') : opened.ownerRequest(method, path, {});
      const noJwt = new Headers(real.headers);
      noJwt.delete('Cf-Access-Jwt-Assertion');
      const anon = await opened.app.fetch(new Request(real.url, { method, headers: noJwt, body: '{}' }));
      expect(anon.status, `${method} ${path} without a token`).toBe(401);
      const headers = new Headers(real.headers);
      headers.delete('X-Cue-CSRF');
      const forged = await opened.app.fetch(new Request(real.url, { method, headers, body: '{}' }));
      expect(forged.status, `${method} ${path} without the CSRF header`).toBe(403);
    }
  }
  expect(await opened.db.prepare('SELECT rev, status FROM templates WHERE id = ?').bind(id).first()).toMatchObject({ rev: 1, status: 'draft' });
  opened.close();
});

const promptInput = (videoId: string) => ({ videoId, title: 'T', hasPrompt: false, promptSha256: null, category: 'other' as const, publishedAt: '2026-11-01T00:00:00Z' });
const auditCount = async (opened: Awaited<ReturnType<typeof openCpApp>>): Promise<number> =>
  (await opened.db.prepare('SELECT COUNT(*) AS count FROM audit_log').first<{ count: number }>())?.count ?? -1;

it('pages 51 items as 50 plus a cursor, then 1, with no overlap (13e list, re-audit N2)', async () => {
  const opened = await openCpApp();
  for (let n = 0; n < 51; n += 1) {
    expect((await createPrompt(opened.db, promptInput(`p${String(n).padStart(10, '0')}`), '2026-11-29T08:00:00Z')).ok).toBe(true);
  }
  const first = await (await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/prompts'))).json();
  expect(first.items).toHaveLength(50);
  expect(typeof first.nextCursor).toBe('string');
  const second = await (await opened.app.fetch(opened.ownerRequest('GET', `/api/admin/prompts?cursor=${encodeURIComponent(first.nextCursor)}`))).json();
  expect(second.items).toHaveLength(1);
  expect(second.nextCursor).toBeNull();
  const ids = [...first.items, ...second.items].map((entry: { videoId: string }) => entry.videoId);
  expect(new Set(ids).size).toBe(51);
  opened.close();
});

it('patches a prompt category override and refuses any other prompt field (13e prompts, re-audit N2)', async () => {
  const opened = await openCpApp();
  await createPrompt(opened.db, promptInput('abcdefghijk'), '2026-11-29T08:00:00Z');
  const patched = await opened.app.fetch(opened.ownerRequest('PATCH', '/api/admin/prompts/abcdefghijk', { rev: 1, fields: { categoryOverride: 'asmr' } }));
  expect(patched.status, await patched.clone().text()).toBe(200);
  expect(await opened.db.prepare('SELECT category_override, rev FROM prompts WHERE video_id = ?').bind('abcdefghijk').first()).toMatchObject({ category_override: 'asmr', rev: 2 });
  const other = await opened.app.fetch(opened.ownerRequest('PATCH', '/api/admin/prompts/abcdefghijk', { rev: 2, fields: { title: 'Changed' } }));
  expect(other.status).toBe(400);
  expect(await opened.db.prepare('SELECT title, rev FROM prompts WHERE video_id = ?').bind('abcdefghijk').first()).toMatchObject({ title: 'T', rev: 2 });
  opened.close();
});

it('answers 404 to DELETE of a prompt and keeps the row (13e prompts, re-audit N2)', async () => {
  const opened = await openCpApp();
  await createPrompt(opened.db, promptInput('abcdefghijk'), '2026-11-29T08:00:00Z');
  expect((await opened.app.fetch(opened.ownerRequest('DELETE', '/api/admin/prompts/abcdefghijk', { rev: 1 }))).status).toBe(404);
  expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM prompts').first<{ count: number }>())?.count).toBe(1);
  opened.close();
});

it('adds no audit row for a failed, non-forged write (13e audit, re-audit N2)', async () => {
  const opened = await openCpApp();
  const id = (await (await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill))).json()).item.id;
  const before = await auditCount(opened);
  expect(before).toBe(1);
  const invalid = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', { ...skill, repoName: 'other', tags: ['BAD TAG'] }));
  expect(invalid.status).toBe(400);
  const stale = await opened.app.fetch(opened.ownerRequest('PATCH', `/api/admin/skills/${id}`, { rev: 99, fields: { displayName: 'x' } }));
  expect(stale.status).toBe(409);
  const unknown = await opened.app.fetch(opened.ownerRequest('PATCH', `/api/admin/skills/${id}`, { rev: 1, fields: { bogus: 1 } }));
  expect(unknown.status).toBe(400);
  expect(await auditCount(opened)).toBe(before);
  opened.close();
});
