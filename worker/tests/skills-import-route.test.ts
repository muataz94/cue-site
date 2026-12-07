import { beforeAll, expect, it, vi } from 'vitest';
import { GOOD_DRAFT, README, aiFake, aiReply, recorder, repoJson, type FakeAi } from '../../tests/fixtures/cp/github-fake';
import { AUD, ENV, NOW, OWNER, TEAM, jwksOf, makeRsaKey, signJwt } from '../../tests/helpers/access-jwt';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAccessKeyCache } from '../src/access-certs';
import { createCpApp } from '../src/cp';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const BASE = 'https://cue-cp.example.workers.dev';
const IMPORT = '/api/admin/skills/import';
type GithubHandler = (url: string) => Response | Promise<Response>;
const defaultGithub: GithubHandler = (url) => {
  if (url === 'https://api.github.com/repos/owner/repo') return Response.json(repoJson());
  if (url === 'https://api.github.com/repos/owner/repo/readme') return new Response(README);
  return new Response('', { status: 404 });
};

function openImportApp(options: { github?: GithubHandler; ai?: FakeAi } = {}) {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const key = makeRsaKey('key-a');
  let byte = 1;
  const upstream: string[] = [];
  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    if (url === `https://${TEAM}/cdn-cgi/access/certs`) return Response.json(jwksOf(key));
    upstream.push(url);
    return (options.github ?? defaultGithub)(url);
  };
  const app = createCpApp({
    env: { DB: opened.db, ...ENV, ...(options.ai === undefined ? {} : { AI: options.ai }) },
    fetchFn,
    clock: () => NOW * 1000,
    random: (length) => new Uint8Array(length).fill(byte++ % 250),
    keyCache: createAccessKeyCache(),
  });
  const token = () => signJwt({
    header: { alg: 'RS256', kid: key.kid, typ: 'JWT' },
    payload: { iss: `https://${TEAM}`, aud: AUD, exp: NOW + 600, iat: NOW, email: OWNER, type: 'app' },
    key,
  });
  const request = (method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Request => new Request(`${BASE}${path}`, {
    method,
    headers: {
      'Cf-Access-Jwt-Assertion': token(),
      ...(method === 'GET' ? {} : { 'Content-Type': 'application/json', Origin: BASE, 'Sec-Fetch-Site': 'same-origin', 'X-Cue-CSRF': '1' }),
      ...extra,
    },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });
  const count = async (table: string): Promise<number> =>
    (await opened.db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).first<{ count: number }>())?.count ?? -1;
  return { ...opened, app, request, upstream, count };
}
const importUrl = (url: unknown) => ({ url });

it('imports a repository through the full pipeline: 201, a pending_review skill, and an audit create with only id and repo', async () => {
  const { app, request, db, upstream, close } = openImportApp();
  const response = await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo')));
  expect(response.status, await response.clone().text()).toBe(201);
  const body = await response.json();
  expect(body.skill).toMatchObject({ status: 'pending_review', createdBy: 'owner', repoOwner: 'owner', repoName: 'repo', factsStatus: 'ok' });
  expect(body.warnings).toEqual([]);
  expect(upstream).toEqual(['https://api.github.com/repos/owner/repo', 'https://api.github.com/repos/owner/repo/readme']);
  const audits = await db.prepare('SELECT actor, action, kind, target_id, detail FROM audit_log').all<Record<string, string>>();
  expect(audits.results).toHaveLength(1);
  expect(audits.results[0]).toMatchObject({ actor: 'owner', action: 'create', kind: 'skill', target_id: body.skill.id });
  expect(JSON.parse(audits.results[0]?.detail ?? '{}')).toEqual({ id: body.skill.id, repo: 'owner/repo' });
  close();
});

it('refuses a forged or unauthenticated import before any upstream call, row or audit entry', async () => {
  const { app, request, upstream, count, close } = openImportApp();
  const bare = await app.fetch(new Request(`${BASE}${IMPORT}`, { method: 'POST', body: '{}' }));
  expect(bare.status).toBe(403);
  const real = request('POST', IMPORT, importUrl('https://github.com/owner/repo'));
  const noJwt = new Headers(real.headers);
  noJwt.delete('Cf-Access-Jwt-Assertion');
  expect((await app.fetch(new Request(real.url, { method: 'POST', headers: noJwt, body: JSON.stringify(importUrl('https://github.com/owner/repo')) }))).status).toBe(401);
  const noCsrf = new Headers(real.headers);
  noCsrf.delete('X-Cue-CSRF');
  expect((await app.fetch(new Request(real.url, { method: 'POST', headers: noCsrf, body: JSON.stringify(importUrl('https://github.com/owner/repo')) }))).status).toBe(403);
  expect(upstream).toEqual([]);
  expect([await count('skills'), await count('audit_log')]).toEqual([0, 0]);
  close();
});

it('caps the body: an oversized body answers 413 with no upstream call', async () => {
  const { app, request, upstream, close } = openImportApp();
  const big = JSON.stringify({ url: `https://github.com/owner/repo/tree/${'a'.repeat(70000)}` });
  expect((await app.fetch(request('POST', IMPORT, big))).status).toBe(413);
  expect(upstream).toEqual([]);
  close();
});

it('answers 400 for an unknown key, a missing url, a non-string url and every hostile URL, with zero upstream calls', async () => {
  const { app, request, upstream, count, close } = openImportApp();
  for (const body of [{ url: 'https://github.com/owner/repo', status: 'approved' }, {}, { url: 7 }, { url: null }, { url: ['https://github.com/owner/repo'] }]) {
    const response = await app.fetch(request('POST', IMPORT, body));
    expect(response.status, JSON.stringify(body)).toBe(400);
    expect((await response.json()).error.code).toBe('validation_failed');
  }
  for (const url of ['http://github.com/owner/repo', 'https://github.com.evil/owner/repo', 'https://user@github.com/owner/repo', 'https://github.com/%2e%2e/repo', 'https://gist.github.com/owner/abc', 'https://raw.githubusercontent.com/owner/repo/main/x', 'https://127.0.0.1/owner/repo', 'https://github.com/owner/..']) {
    const response = await app.fetch(request('POST', IMPORT, importUrl(url)));
    expect(response.status, url).toBe(400);
    expect(await response.json(), url).toMatchObject({ error: { code: 'validation_failed', fields: { url: 'invalid' } } });
  }
  expect(upstream).toEqual([]);
  expect(await count('skills')).toBe(0);
  close();
});

it('answers a private or missing repository with 400 and the fixed message', async () => {
  const { app, request, count, close } = openImportApp({ github: () => new Response('', { status: 404 }) });
  const response = await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo')));
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: { code: 'validation_failed', message: 'Repository not found or private', fields: { url: 'not_found' } } });
  expect(await count('skills')).toBe(0);
  close();
});

it('answers a duplicate with 400 and url taken', async () => {
  const { app, request, close } = openImportApp();
  expect((await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo')))).status).toBe(201);
  const again = await app.fetch(request('POST', IMPORT, importUrl('https://github.com/Owner/Repo.git')));
  expect(again.status).toBe(400);
  expect(await again.json()).toMatchObject({ error: { fields: { url: 'taken' } } });
  close();
});

it('answers 202 with a rate_limited skill when GitHub limits the request', async () => {
  for (const status of [403, 429]) {
    const { app, request, close } = openImportApp({ github: () => new Response('', { status }) });
    const response = await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo')));
    expect(response.status, String(status)).toBe(202);
    const body = await response.json();
    expect(body.skill).toMatchObject({ factsStatus: 'rate_limited', status: 'pending_review' });
    // No facts yet, so no no_license warning (audit L5).
    expect(body.warnings, String(status)).toEqual([]);
    close();
  }
});

it('answers 502 when GitHub is unavailable and writes nothing', async () => {
  const { app, request, count, close } = openImportApp({ github: () => new Response('', { status: 503 }) });
  const response = await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo')));
  expect(response.status).toBe(502);
  expect((await response.json()).error.code).toBe('upstream_unavailable');
  expect([await count('skills'), await count('audit_log')]).toEqual([0, 0]);
  close();
});

it('keeps README text, AI output and the submitted URL out of audit_log and out of every error response', async () => {
  const secretReadme = `# T\n\nREADME_SENTINEL_TEXT\n\n\`\`\`\nnpx skills add owner/repo\n\`\`\`\n`;
  const { ai } = aiFake(aiReply({ ...GOOD_DRAFT, descriptionEn: 'AI_SENTINEL_TEXT is great' }));
  const { app, request, db, close } = openImportApp({
    ai,
    github: (url) => (url.endsWith('/readme') ? new Response(secretReadme) : Response.json(repoJson())),
  });
  const ok = await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo/tree/URL_SENTINEL_PATH')));
  expect(ok.status).toBe(201);
  const audits = await db.prepare('SELECT detail FROM audit_log').all<{ detail: string }>();
  for (const row of audits.results) for (const sentinel of ['README_SENTINEL', 'AI_SENTINEL', 'URL_SENTINEL']) expect(row.detail).not.toContain(sentinel);

  const errors = [
    await app.fetch(request('POST', IMPORT, importUrl('https://evil.example/URL_SENTINEL_PATH'))),
    await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo/tree/URL_SENTINEL_PATH'))),
    await app.fetch(request('POST', IMPORT, { url: 'https://github.com/owner/repo', URL_SENTINEL_PATH: 1 })),
  ];
  for (const response of errors) {
    expect(response.status).toBe(400);
    const text = await response.text();
    for (const sentinel of ['README_SENTINEL', 'AI_SENTINEL', 'URL_SENTINEL']) expect(text).not.toContain(sentinel);
  }
  close();
});

it('leaves the 13m to 13p routes as the generic 404', async () => {
  const { app, request, close } = openImportApp();
  for (const [method, path] of [
    ['GET', '/mcp'], ['POST', '/mcp'], ['GET', '/api/admin/tokens'], ['POST', '/api/admin/tokens'], ['DELETE', '/api/admin/tokens/tk_x'],
    ['POST', '/api/admin/proposals/abc/approve'], ['POST', '/api/admin/proposals/abc/reject'], ['GET', IMPORT],
  ] as const) {
    if ((path === '/api/admin/tokens' && (method === 'GET' || method === 'POST')) || path.startsWith('/api/admin/proposals/')) {
      const denied = request(method, path, method === 'GET' ? undefined : {});
      denied.headers.delete('Cf-Access-Jwt-Assertion');
      expect((await app.fetch(denied)).status, `${method} ${path}`).toBe(401);
      continue;
    }
    const response = await app.fetch(request(method, path, method === 'GET' ? undefined : {}));
    expect(response.status, `${method} ${path}`).toBe(404);
    expect(await response.json(), `${method} ${path}`).toEqual({ error: { code: 'not_found', message: 'Not found.' } });
  }
  close();
});

// ---- approval with approveAnyway ----

async function importAndGetId(app: ReturnType<typeof openImportApp>['app'], request: ReturnType<typeof openImportApp>['request']): Promise<string> {
  const response = await app.fetch(request('POST', IMPORT, importUrl('https://github.com/owner/repo')));
  expect(response.status, await response.clone().text()).toBe(201);
  return (await response.json()).skill.id;
}
const approve = (request: ReturnType<typeof openImportApp>['request'], id: string, body: Record<string, unknown>) =>
  request('POST', `/api/admin/skills/${id}/transition`, { rev: 1, to: 'approved', ...body });

it('approves a licensed skill with no extra key, and refuses a no-licence skill without approveAnyway: true', async () => {
  const licensed = openImportApp({ ai: aiFake(aiReply(GOOD_DRAFT)).ai });
  const licensedId = await importAndGetId(licensed.app, licensed.request);
  const ok = await licensed.app.fetch(approve(licensed.request, licensedId, {}));
  expect(ok.status, await ok.clone().text()).toBe(200);
  expect((await ok.json()).item.status).toBe('approved');
  licensed.close();

  const unlicensed = openImportApp({ ai: aiFake(aiReply(GOOD_DRAFT)).ai, github: (url) => (url.endsWith('/readme') ? new Response(README) : Response.json(repoJson({ license: null }))) });
  const id = await importAndGetId(unlicensed.app, unlicensed.request);
  const refused = await unlicensed.app.fetch(approve(unlicensed.request, id, {}));
  expect(refused.status).toBe(400);
  expect(await refused.json()).toMatchObject({ error: { code: 'validation_failed', fields: { approveAnyway: 'required' } } });
  const falsy = await unlicensed.app.fetch(approve(unlicensed.request, id, { approveAnyway: false }));
  expect(falsy.status).toBe(400);
  const allowed = await unlicensed.app.fetch(approve(unlicensed.request, id, { approveAnyway: true }));
  expect(allowed.status, await allowed.clone().text()).toBe(200);
  expect((await allowed.json()).item.status).toBe('approved');
  unlicensed.close();
});

it('still needs facts_status ok and valid fields to approve, even with approveAnyway', async () => {
  const limited = openImportApp({ github: () => new Response('', { status: 429 }) });
  const response = await limited.app.fetch(limited.request('POST', IMPORT, importUrl('https://github.com/owner/repo')));
  const id = (await response.json()).skill.id;
  const refused = await limited.app.fetch(approve(limited.request, id, { approveAnyway: true }));
  expect(refused.status).toBe(400);
  limited.close();
});

it('rejects a non-boolean approveAnyway, and approveAnyway on a template, with the generic unknown_key error', async () => {
  const { app, request, close } = openImportApp({ ai: aiFake(aiReply(GOOD_DRAFT)).ai });
  const id = await importAndGetId(app, request);
  const typed = await app.fetch(approve(request, id, { approveAnyway: 'yes' }));
  expect(typed.status).toBe(400);
  const created = await app.fetch(request('POST', '/api/admin/templates', {
    slug: 'empty', kind: 'own', nameEn: null, nameAr: null, descEn: null, descAr: null, category: 'landing', tags: [], previewUrl: null,
    downloadUrl: null, downloadBytes: null, licenseSpdx: null, placeTemplatesPage: false, placeHome: false, placeCategory: false,
    placeSearch: false, language: 'en_ar', showFrom: null, hideAfter: null, pinned: false, sortOrder: 1000,
  }));
  const templateId = (await created.json()).item.id;
  const onTemplate = await app.fetch(request('POST', `/api/admin/templates/${templateId}/transition`, { rev: 1, to: 'pending_review', approveAnyway: true }));
  expect(onTemplate.status).toBe(400);
  expect(await onTemplate.json()).toMatchObject({ error: { fields: { body: 'unknown_key' } } });
  close();
});

it('rejects approveAnyway on a skill transition other than approval and changes nothing (audit L11, B29)', async () => {
  const { app, request, db, close } = openImportApp({ ai: aiFake(aiReply(GOOD_DRAFT)).ai });
  const id = await importAndGetId(app, request);
  for (const approveAnyway of [true, false]) {
    const response = await app.fetch(request('POST', `/api/admin/skills/${id}/transition`, { rev: 1, to: 'rejected', approveAnyway }));
    expect(response.status, String(approveAnyway)).toBe(400);
    expect(await response.json(), String(approveAnyway)).toMatchObject({ error: { code: 'validation_failed', fields: { approveAnyway: 'invalid' } } });
  }
  const moves = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'transition'").first<{ count: number }>();
  expect(moves?.count).toBe(0);
  const plain = await app.fetch(request('POST', `/api/admin/skills/${id}/transition`, { rev: 1, to: 'rejected' }));
  expect(plain.status, await plain.clone().text()).toBe(200);
  expect((await plain.json()).item.status).toBe('rejected');
  close();
});

it('lets the owner PATCH an imported skill afterwards, which a stored warning code would break', async () => {
  const { app, request, close } = openImportApp({ github: (url) => (url.endsWith('/readme') ? new Response(README) : Response.json(repoJson({ license: null, archived: true, fork: true }))) });
  const id = await importAndGetId(app, request);
  const patched = await app.fetch(request('PATCH', `/api/admin/skills/${id}`, { rev: 1, fields: { displayName: 'Nicer name' } }));
  expect(patched.status, await patched.clone().text()).toBe(200);
  close();
});

// ---- cron ----

it('retries exactly one pending or rate_limited skill on each scheduled run', async () => {
  const { app, db, upstream, close } = openImportApp({
    github: (url) => {
      const name = /repos\/owner\/([^/]+)/u.exec(url)?.[1] ?? 'x';
      return url.endsWith('/readme') ? new Response(README) : Response.json(repoJson({ id: name === 'first' ? 11 : 12, name }));
    },
  });
  for (const [id, name, created] of [[`sk_${'B'.repeat(26)}`, 'second', '2026-11-02T00:00:00Z'], [`sk_${'A'.repeat(26)}`, 'first', '2026-11-01T00:00:00Z']] as const) {
    await db.prepare("INSERT INTO skills(id, status, rev, created_by, needs_check, created_at, updated_at, repo_owner, repo_name, display_name, category, tags, facts_status) VALUES(?, 'pending_review', 1, 'owner', '[]', ?, ?, 'owner', ?, ?, 'other', '[]', 'rate_limited')")
      .bind(id, created, created, name, name).run();
  }
  await app.scheduled();
  const first = upstream.filter((url) => url.startsWith('https://api.github.com/'));
  expect(first).toEqual(['https://api.github.com/repos/owner/first', 'https://api.github.com/repos/owner/first/readme']);
  const states = await db.prepare('SELECT repo_name, facts_status FROM skills ORDER BY repo_name').all<Record<string, string>>();
  expect(states.results).toEqual([{ repo_name: 'first', facts_status: 'ok' }, { repo_name: 'second', facts_status: 'rate_limited' }]);
  await app.scheduled();
  const states2 = await db.prepare('SELECT repo_name, facts_status FROM skills ORDER BY repo_name').all<Record<string, string>>();
  expect(states2.results).toEqual([{ repo_name: 'first', facts_status: 'ok' }, { repo_name: 'second', facts_status: 'ok' }]);
  close();
});

it('makes no GitHub call on a scheduled run when nothing needs facts', async () => {
  const { app, upstream, close } = openImportApp();
  await app.scheduled();
  expect(upstream.filter((url) => url.startsWith('https://api.github.com/'))).toEqual([]);
  close();
});
