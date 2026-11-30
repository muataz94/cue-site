import { beforeAll, expect, it, vi } from 'vitest';
import { serializeCpSite } from '../../src/lib/cp/site-data';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAccessKeyCache } from '../src/access-certs';
import { createCpApp } from '../src/cp';
import { ITEMS_URL, SITE_URL, syncFromMain } from '../src/sync';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 'abcdefghijk', title: 'Title', prompt: '', model: null, category: 'other', views: 1,
  publishedAt: '2026-11-29T08:00:00Z', url: 'https://www.youtube.com/watch?v=abcdefghijk',
  thumb: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg', hidden: false, ...overrides,
});
const text = (items: unknown[]): string => `${JSON.stringify(items, null, 2)}\n`;
const emptySite = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] });

it('creates draft and pending-review rows, skips hidden rows and is idempotent', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const urls: string[] = [];
  const fetchText = async (url: string) => {
    urls.push(url);
    return { ok: true as const, text: url === ITEMS_URL ? text([
      item(),
      item({ id: 'prompted123', prompt: 'PROMPT_SENTINEL', url: 'https://www.youtube.com/watch?v=prompted123', thumb: 'https://i.ytimg.com/vi/prompted123/hqdefault.jpg' }),
      item({ id: 'hidden12345', hidden: true, url: 'https://www.youtube.com/watch?v=hidden12345', thumb: 'https://i.ytimg.com/vi/hidden12345/hqdefault.jpg' }),
    ]) : emptySite };
  };
  const first = await syncFromMain(fetchText, opened.db, '2026-11-29T08:00:00Z');
  expect(first.youtube).toMatchObject({ status: 'ok', found: 2, added: 2 });
  const rows = (await opened.db.prepare('SELECT video_id, status, prompt_sha256 FROM prompts ORDER BY video_id').all<Record<string, unknown>>()).results;
  expect(rows.map((row) => row.status)).toEqual(['draft', 'pending_review']);
  expect(JSON.stringify(rows)).not.toContain('PROMPT_SENTINEL');
  const second = await syncFromMain(fetchText, opened.db, '2026-11-29T08:01:00Z');
  expect(second.youtube.status).toBe('no_change');
  expect(urls).toEqual([ITEMS_URL, SITE_URL, ITEMS_URL, SITE_URL]);
  opened.close();
});

it('records invalid items without changing prompts', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const result = await syncFromMain(async (url) => ({ ok: true, text: url === ITEMS_URL ? text([{ title: 'wrong order', ...item() }]) : emptySite }), opened.db, '2026-11-29T08:00:00Z');
  expect(result.youtube).toMatchObject({ status: 'error', errorCode: 'invalid_items' });
  const count = await opened.db.prepare('SELECT COUNT(*) AS count FROM prompts').first<{ count: number }>();
  expect(count?.count).toBe(0);
  opened.close();
});

it('publishes only the exact approved revision listed on main', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  opened.db.exec("INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES('abcdefghijk','Title',1,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','other',NULL,'2026-11-29T08:00:00Z','approved',2,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z')");
  const site = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [{ id: 'abcdefghijk', category: null, rev: 2 }], skills: [], templates: [] });
  const result = await syncFromMain(async (url) => ({ ok: true, text: url === ITEMS_URL ? text([]) : site }), opened.db, '2026-11-29T08:01:00Z');
  expect(result.publishCheck.updated).toBe(1);
  const row = await opened.db.prepare('SELECT status, published_rev FROM prompts WHERE video_id = ?').bind('abcdefghijk').first<Record<string, unknown>>();
  expect(row).toMatchObject({ status: 'published', published_rev: 2 });
  opened.close();
});

it('writes whole-second timestamps through the scheduled publish check', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  opened.db.exec("INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES('abcdefghijk','Title',1,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','other',NULL,'2026-11-29T08:00:00Z','approved',2,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z')");
  const site = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [{ id: 'abcdefghijk', category: null, rev: 2 }], skills: [], templates: [] });
  const app = createCpApp({
    env: { DB: opened.db, ACCESS_AUD: '', ACCESS_TEAM_DOMAIN: '', OWNER_EMAIL: '' },
    fetchFn: async (url) => new Response(String(url) === ITEMS_URL ? text([]) : site),
    clock: () => 1_800_000_000_123,
    random: (length) => new Uint8Array(length),
    keyCache: createAccessKeyCache(),
  });
  await expect(app.scheduled()).resolves.toBeUndefined();
  expect(await opened.db.prepare('SELECT status, updated_at FROM prompts WHERE video_id = ?').bind('abcdefghijk').first())
    .toMatchObject({ status: 'published', updated_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/) });
  const runs = (await opened.db.prepare("SELECT started_at, finished_at FROM sync_runs WHERE source = 'publish_check'").all()).results;
  expect(runs).toEqual([{ started_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/), finished_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/) }]);
  opened.close();
});

it('copies the prompt digest when auto-publishing an existing draft', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  opened.db.exec("UPDATE settings SET value = '1' WHERE key = 'youtube.auto_publish'; INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES('abcdefghijk','Title',0,NULL,NULL,'other',NULL,'2026-11-29T08:00:00Z','draft',1,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z')");
  await syncFromMain(async (url) => ({ ok: true, text: url === ITEMS_URL ? text([item({ prompt: 'PROMPT_SENTINEL' })]) : emptySite }), opened.db, '2026-11-29T08:01:00Z');
  const row = await opened.db.prepare('SELECT status, prompt_sha256, approved_sha256 FROM prompts WHERE video_id = ?').bind('abcdefghijk').first<Record<string, unknown>>();
  expect(row).toMatchObject({ status: 'approved' });
  expect(row?.approved_sha256).toBe(row?.prompt_sha256);
  opened.close();
});

it('moves a removed pending prompt back to draft', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  opened.db.exec("INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES('abcdefghijk','Title',1,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',NULL,'other',NULL,'2026-11-29T08:00:00Z','pending_review',1,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z')");
  await syncFromMain(async (url) => ({ ok: true, text: url === ITEMS_URL ? text([item()]) : emptySite }), opened.db, '2026-11-29T08:01:00Z');
  expect(await opened.db.prepare('SELECT status, has_prompt FROM prompts WHERE video_id = ?').bind('abcdefghijk').first()).toMatchObject({ status: 'draft', has_prompt: 0 });
  opened.close();
});
