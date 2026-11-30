import { beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('guards admin routes and exposes settings to the owner', async () => {
  const opened = await openCpApp();
  const denied = await opened.app.fetch(new Request('https://cue-cp.example.workers.dev/api/admin/settings'));
  expect(denied.status).toBe(401);
  expect(denied.headers.get('Cache-Control')).toBe('no-store');
  expect(await denied.json()).not.toHaveProperty('reason');
  const allowed = await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/settings'));
  expect(allowed.status).toBe(200);
  expect(await allowed.json()).toHaveProperty('settings.youtubeAutoPublish', false);
  opened.close();
});

const skill = {
  repoOwner: 'owner', repoName: 'repo', displayName: 'NAME_SENTINEL_123', descriptionEn: null,
  descriptionAr: null, category: 'other', tags: [], licenseSpdx: null, homepageUrl: null,
  installCommand: null, placeSkillsPage: true, placeHome: false, language: 'en_ar', pinned: false, sortOrder: 1000,
};

it('creates, gets, lists, patches and soft-deletes a skill with one audit each', async () => {
  const opened = await openCpApp();
  const createdResponse = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill));
  expect(createdResponse.status).toBe(201);
  const created = await createdResponse.json();
  const id = created.item.id;
  expect(id).toMatch(/^sk_/);

  expect((await opened.app.fetch(opened.ownerRequest('GET', `/api/admin/skills/${id}`))).status).toBe(200);
  const listed = await (await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/skills?status=draft'))).json();
  expect(listed.items).toHaveLength(1);

  const patched = await opened.app.fetch(opened.ownerRequest('PATCH', `/api/admin/skills/${id}`, {
    rev: 1, fields: { displayName: 'Updated' },
  }));
  expect(patched.status).toBe(200);
  expect((await patched.json()).item.rev).toBe(2);

  const stale = await opened.app.fetch(opened.ownerRequest('PATCH', `/api/admin/skills/${id}`, {
    rev: 1, fields: { displayName: 'Stale' },
  }));
  expect(stale.status).toBe(409);
  expect((await stale.json()).error.current_rev).toBe(2);

  const deleted = await opened.app.fetch(opened.ownerRequest('DELETE', `/api/admin/skills/${id}`, { rev: 2 }));
  expect(deleted.status).toBe(200);
  expect((await opened.app.fetch(opened.ownerRequest('GET', `/api/admin/skills/${id}`))).status).toBe(404);

  const audits = (await opened.db.prepare('SELECT action, detail FROM audit_log ORDER BY id').all<{ action: string; detail: string }>()).results;
  expect(audits.map((row) => row.action)).toEqual(['create', 'update', 'delete']);
  expect(JSON.stringify(audits)).not.toContain('SENTINEL');
  opened.close();
});

it('rejects a forged write before rate-limit or audit writes', async () => {
  const opened = await openCpApp();
  const response = await opened.app.fetch(new Request('https://cue-cp.example.workers.dev/api/admin/skills', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example', 'X-Cue-CSRF': '1' }, body: '{}',
  }));
  expect(response.status).toBe(403);
  const rate = await opened.db.prepare('SELECT COUNT(*) AS count FROM rate_limits').first<{ count: number }>();
  const audit = await opened.db.prepare('SELECT COUNT(*) AS count FROM audit_log').first<{ count: number }>();
  expect(rate?.count).toBe(0);
  expect(audit?.count).toBe(0);
  opened.close();
});

it('uses whole-second timestamps for writes', async () => {
  const opened = await openCpApp();
  opened.setNow(1_800_000_000_123);
  const created = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill));
  expect(created.status).toBe(201);
  const id = (await created.json()).item.id;
  expect(await opened.db.prepare('SELECT created_at, updated_at FROM skills WHERE id = ?').bind(id).first())
    .toMatchObject({ created_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/), updated_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/) });
  expect((await opened.app.fetch(opened.ownerRequest('PATCH', '/api/admin/settings', { key: 'youtube.auto_publish', value: '1' }))).status).toBe(200);
  expect((await opened.app.fetch(opened.ownerRequest('POST', `/api/admin/skills/${id}/transition`, { rev: 1, to: 'pending_review' }))).status).toBe(200);
  opened.close();
});

it('allows 600 owner requests and limits request 601', async () => {
  const opened = await openCpApp();
  for (let count = 0; count < 600; count += 1) {
    expect((await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/settings'))).status).toBe(200);
  }
  const limited = await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/settings'));
  expect(limited.status).toBe(429);
  expect(limited.headers.get('Retry-After')).not.toBeNull();
  opened.close();
});

it('answers a duplicate skill repo with a generic taken body field (audit L3: db.ts supplies no field)', async () => {
  const opened = await openCpApp();
  expect((await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill))).status).toBe(201);
  const again = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill));
  expect(again.status).toBe(400);
  expect(await again.json()).toMatchObject({ error: { code: 'validation_failed', fields: { body: 'taken' } } });
  opened.close();
});

it('records the real previous status in the transition audit row (audit L4)', async () => {
  const opened = await openCpApp();
  const id = (await (await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill))).json()).item.id;
  expect((await opened.app.fetch(opened.ownerRequest('POST', `/api/admin/skills/${id}/transition`, { rev: 1, to: 'pending_review' }))).status).toBe(200);
  const row = await opened.db.prepare("SELECT detail FROM audit_log WHERE action = 'transition'").first<{ detail: string }>();
  expect(JSON.parse(row?.detail ?? '{}')).toEqual({ from: 'draft', to: 'pending_review', rev: 2 });
  opened.close();
});

it('reports the latest run per source in the overview even when one source ran many times since (audit L5)', async () => {
  const opened = await openCpApp();
  const insert = opened.db.prepare("INSERT INTO sync_runs(source, started_at, finished_at, status, found, added, updated, error_code) VALUES(?, ?, ?, 'ok', 0, 0, 0, NULL)");
  await insert.bind('publish_check', '2026-11-29T01:00:00Z', '2026-11-29T01:00:01Z').run();
  for (let n = 1; n <= 30; n += 1) {
    const at = `2026-11-29T02:00:${String(n).padStart(2, '0')}Z`;
    await insert.bind('youtube', at, at).run();
  }
  const overview = await (await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/overview'))).json();
  expect(overview.lastRuns.publish_check).toMatchObject({ source: 'publish_check', started_at: '2026-11-29T01:00:00Z' });
  expect(overview.lastRuns.youtube).toMatchObject({ source: 'youtube', started_at: '2026-11-29T02:00:30Z' });
  opened.close();
});
