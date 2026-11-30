import { beforeAll, expect, it, vi } from 'vitest';
import { parseCpSite, serializeCpSite } from '../../src/lib/cp/site-data';
import { openCpApp } from '../../tests/helpers/cp-app';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { buildExport } from '../src/export';
import { ITEMS_URL, syncFromMain } from '../src/sync';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const ID = 'abcdefghijk';
const item = (overrides: Record<string, unknown> = {}) => ({
  id: ID, title: 'Title', prompt: '', model: null, category: 'other', views: 1,
  publishedAt: '2026-11-29T08:00:00Z', url: `https://www.youtube.com/watch?v=${ID}`,
  thumb: `https://i.ytimg.com/vi/${ID}/hqdefault.jpg`, hidden: false, ...overrides,
});
const text = (items: unknown[]): string => `${JSON.stringify(items, null, 2)}\n`;
const emptySite = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] });
const source = (itemsText: string) => async (url: string) => ({ ok: true as const, text: url === ITEMS_URL ? itemsText : emptySite });
const SHA_OLD = 'a'.repeat(64);

type Db = ReturnType<typeof openTestD1>['db'];
const seedPrompt = (db: Db, status: string, sha: string | null, approved: string | null, publishedRev: number | null = null): void => {
  db.prepare("INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES(?,'Title',?,?,?,'other',NULL,'2026-11-29T08:00:00Z',?,2,?,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z')")
    .bind(ID, sha === null ? 0 : 1, sha, approved, status, publishedRev).run();
};
const setting = (db: Db, key: string, value: string): void => { db.prepare('UPDATE settings SET value = ? WHERE key = ?').bind(value, key).run(); };
const sync = (db: Db, itemsText: string) => syncFromMain(source(itemsText), db, '2026-11-29T08:01:00Z');

it('inserts a new prompted item as approved with its digest when auto-publish is on (13f)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  setting(opened.db, 'youtube.auto_publish', '1');
  await sync(opened.db, text([item({ prompt: 'PROMPT_SENTINEL' })]));
  const row = await opened.db.prepare('SELECT status, prompt_sha256, approved_sha256 FROM prompts').first<Record<string, unknown>>();
  expect(row).toMatchObject({ status: 'approved' });
  expect(row?.approved_sha256).toBe(row?.prompt_sha256);
  opened.close();
});

it('keeps an approved prompt approved when its text changes, flags it, and gates export on reapprove_on_edit (13f)', async () => {
  const opened = await openCpApp();
  seedPrompt(opened.db, 'approved', SHA_OLD, SHA_OLD);
  const result = await sync(opened.db, text([item({ prompt: 'NEW_PROMPT_TEXT' })]));
  expect(result.youtube).toMatchObject({ updated: 1 });
  const row = await opened.db.prepare('SELECT status, prompt_sha256, approved_sha256 FROM prompts').first<Record<string, unknown>>();
  expect(row).toMatchObject({ status: 'approved', approved_sha256: SHA_OLD });
  expect(row?.prompt_sha256).not.toBe(SHA_OLD);
  const got = await (await opened.app.fetch(opened.ownerRequest('GET', `/api/admin/prompts/${ID}`))).json();
  expect(got.changedSinceApproval).toBe(true);

  setting(opened.db, 'youtube.reapprove_on_edit', '1');
  const gated = await buildExport(opened.db, '2026-11-29T09:00:00Z');
  expect(gated.ok && parseCpSite(gated.text).prompts).toHaveLength(0);
  setting(opened.db, 'youtube.reapprove_on_edit', '0');
  const open = await buildExport(opened.db, '2026-11-29T09:00:00Z');
  expect(open.ok && parseCpSite(open.text).prompts).toHaveLength(1);
  opened.close();
});

it('moves a published prompt back to approved when its title changes (13f)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedPrompt(opened.db, 'published', SHA_OLD, SHA_OLD, 2);
  await sync(opened.db, text([item({ title: 'Renamed', prompt: '' })]));
  expect(await opened.db.prepare('SELECT status FROM prompts').first()).toMatchObject({ status: 'approved' });
  opened.close();
});

const dup = [item(), item()];
const malformed: [string, string][] = [
  ['key order', text([{ title: 'Title', ...item() }])],
  ['bad id', text([item({ id: 'short' })])],
  ['bad url', text([item({ url: 'https://example.com/watch?v=abcdefghijk' })])],
  ['CRLF', text([item()]).replaceAll('\n', '\r\n')],
  ['duplicate id', text(dup)],
  ['title over 200 characters', text([item({ title: 'x'.repeat(201) })])],
  ['body over 1 MB', text([item({ prompt: 'x'.repeat(1048577) })])],
];

for (const [name, body] of malformed) {
  it(`records invalid_items and writes nothing for ${name} (13f)`, async () => {
    const opened = openTestD1();
    applyMigrations(opened.db);
    const result = await sync(opened.db, body);
    expect(result.youtube).toMatchObject({ status: 'error', errorCode: 'invalid_items' });
    expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM prompts').first<{ count: number }>())?.count).toBe(0);
    expect(await opened.db.prepare("SELECT error_code FROM sync_runs WHERE source = 'youtube'").first()).toMatchObject({ error_code: 'invalid_items' });
    opened.close();
  });
}

it('records upstream_unavailable when the items fetch fails (13f)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const result = await syncFromMain(async () => ({ ok: false as const, code: 'upstream_unavailable' as const }), opened.db, '2026-11-29T08:01:00Z');
  expect(result.youtube).toMatchObject({ status: 'error', errorCode: 'upstream_unavailable' });
  expect(await opened.db.prepare("SELECT status, error_code FROM sync_runs WHERE source = 'youtube'").first()).toMatchObject({ status: 'error', error_code: 'upstream_unavailable' });
  opened.close();
});

it('rate limits a second Sync-now within 60 seconds (13f)', async () => {
  const opened = await openCpApp();
  const first = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/sync/youtube', {}));
  expect(first.status).toBe(200);
  const second = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/sync/youtube', {}));
  expect(second.status).toBe(429);
  expect(second.headers.get('Retry-After')).not.toBeNull();
  opened.close();
});

const siteWith = (prompts: { id: string; category: null; rev: number }[]): string =>
  serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts, skills: [], templates: [] });
const syncSite = (db: Db, siteText: string) =>
  syncFromMain(async (url) => ({ ok: true as const, text: url === ITEMS_URL ? text([]) : siteText }), db, '2026-11-29T08:01:00Z');

it('does not publish an approved prompt when the live site.json carries a stale rev (13f publish check, re-audit N2)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedPrompt(opened.db, 'approved', SHA_OLD, SHA_OLD);
  const stale = await syncSite(opened.db, siteWith([{ id: ID, category: null, rev: 1 }]));
  expect(stale.publishCheck).toMatchObject({ status: 'no_change', updated: 0, errorCode: null });
  expect(await opened.db.prepare('SELECT status FROM prompts').first()).toMatchObject({ status: 'approved' });
  const current = await syncSite(opened.db, siteWith([{ id: ID, category: null, rev: 2 }]));
  expect(current.publishCheck).toMatchObject({ status: 'ok', updated: 1 });
  expect(await opened.db.prepare('SELECT status FROM prompts').first()).toMatchObject({ status: 'published' });
  opened.close();
});

it('records invalid_site and publishes nothing when the live site.json is invalid (13f publish check, re-audit N2)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedPrompt(opened.db, 'approved', SHA_OLD, SHA_OLD);
  const result = await syncSite(opened.db, '{}\n');
  expect(result.publishCheck).toMatchObject({ status: 'error', errorCode: 'invalid_site' });
  expect(await opened.db.prepare("SELECT error_code FROM sync_runs WHERE source = 'publish_check'").first()).toMatchObject({ error_code: 'invalid_site' });
  expect(await opened.db.prepare('SELECT status FROM prompts').first()).toMatchObject({ status: 'approved' });
  opened.close();
});

it('keeps the prompt text out of audit_log and out of every response body (13f privacy, re-audit N2)', async () => {
  const opened = await openCpApp();
  setting(opened.db, 'youtube.auto_publish', '1');
  await sync(opened.db, text([item({ prompt: 'PROMPT_SENTINEL_TEXT' })]));
  expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM prompts').first<{ count: number }>())?.count).toBe(1);
  const audits = await opened.db.prepare('SELECT detail FROM audit_log').all<{ detail: string }>();
  expect(audits.results.length).toBeGreaterThan(0);
  for (const row of audits.results) expect(row.detail).not.toContain('PROMPT_SENTINEL');
  for (const path of ['/api/admin/prompts', `/api/admin/prompts/${ID}`, '/api/admin/overview', '/api/admin/review', '/api/admin/audit', '/api/admin/sync/runs', '/api/admin/settings']) {
    const response = await opened.app.fetch(opened.ownerRequest('GET', path));
    expect(response.status, path).toBe(200);
    expect(await response.text(), path).not.toContain('PROMPT_SENTINEL');
  }
  const exported = await buildExport(opened.db, '2026-11-29T09:00:00Z');
  expect(exported.ok && exported.text).not.toContain('PROMPT_SENTINEL');
  opened.close();
});

it('still exports an auto-approved draft when reapprove_on_edit is on (13f export, re-audit N2)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  setting(opened.db, 'youtube.auto_publish', '1');
  setting(opened.db, 'youtube.reapprove_on_edit', '1');
  await sync(opened.db, text([item({ prompt: 'AUTO_APPROVED_TEXT' })]));
  expect(await opened.db.prepare('SELECT status FROM prompts').first()).toMatchObject({ status: 'approved' });
  const exported = await buildExport(opened.db, '2026-11-29T09:00:00Z');
  expect(exported.ok && parseCpSite(exported.text).prompts.map((entry) => entry.id)).toEqual([ID]);
  opened.close();
});
