import { beforeAll, expect, it, vi } from 'vitest';
import { parseCpSite, serializeCpSite } from '../../src/lib/cp/site-data';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAiApp } from '../src/ai';
import { buildExport } from '../src/export';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const NOW = '2026-11-29T08:00:00Z';
const SHA = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);
type Db = ReturnType<typeof openTestD1>['db'];

const seedMedia = (db: Db, sha: string): void => {
  db.prepare('INSERT OR IGNORE INTO media(sha256,mime,bytes,width,height,data,created_at) VALUES(?, ?, ?, ?, ?, ?, ?)')
    .bind(sha, 'image/png', 1, 1, 1, new Uint8Array([1]), NOW).run();
};
const seedTemplate = (db: Db, n: number, status: string, deletedAt: string | null = null, placements = 1): string => {
  const id = `tp_${String(n).padStart(26, '0')}`;
  db.prepare("INSERT INTO templates(id,status,rev,published_rev,created_by,needs_check,created_at,updated_at,deleted_at,slug,kind,name_en,name_ar,desc_en,desc_ar,category,tags,preview_url,download_url,download_bytes,license_spdx,place_templates_page,place_home,place_category,place_search,language,show_from,hide_after,pinned,sort_order) VALUES(?, ?, 1, NULL, 'owner', '[]', ?, ?, ?, ?, 'own', 'Demo', NULL, 'Description', NULL, 'landing', '[]', 'https://example.com/preview', 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', 10, 'MIT', ?, 0, 0, 0, 'en', NULL, NULL, 0, 1000)")
    .bind(id, status, NOW, NOW, deletedAt, `slug-${n}`, placements).run();
  seedMedia(db, SHA);
  db.prepare("INSERT INTO template_media(template_id,slot,sha256) VALUES(?, 'desktop', ?)").bind(id, SHA).run();
  return id;
};
const seedSkill = (db: Db, n: number, status: string, deletedAt: string | null = null): void => {
  db.prepare("INSERT INTO skills(id,status,rev,published_rev,created_by,needs_check,created_at,updated_at,deleted_at,repo_owner,repo_name,repo_id,display_name,description_en,description_ar,category,tags,license_spdx,homepage_url,install_command,place_skills_page,place_home,language,pinned,sort_order,facts_status,stars,forks,pushed_at,archived,is_fork,facts_fetched_at) VALUES(?, ?, 1, NULL, 'owner', '[]', ?, ?, ?, ?, ?, ?, 'Skill', 'Desc', NULL, 'other', '[]', NULL, NULL, NULL, 1, 0, 'en', 0, 1000, 'ok', 1, 1, ?, 0, 0, ?)")
    .bind(`sk_${String(n).padStart(26, '0')}`, status, NOW, NOW, deletedAt, `owner${n}`, `repo${n}`, n, NOW, NOW).run();
};
const seedPrompt = (db: Db, id: string, status: string): void => {
  db.prepare("INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES(?,'Title',1,?,?,'other',NULL,'2026-11-29T08:00:00Z',?,1,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z')")
    .bind(id, SHA, SHA, status).run();
};

it('exports only approved and published rows of every kind (13g)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const statuses = ['hidden', 'rejected', 'draft', 'pending_review', 'approved', 'published'];
  statuses.forEach((status, index) => {
    seedTemplate(opened.db, index + 1, status);
    seedSkill(opened.db, index + 1, status);
    seedPrompt(opened.db, `prompt${index}abcde`.slice(0, 11), status);
  });
  seedTemplate(opened.db, 20, 'approved', NOW);
  seedSkill(opened.db, 20, 'approved', NOW);
  const result = await buildExport(opened.db, '2026-11-29T09:00:00Z');
  expect(result.ok).toBe(true);
  const site = parseCpSite(result.ok ? result.text : '');
  expect(site.templates).toHaveLength(2);
  expect(site.skills).toHaveLength(2);
  expect(site.prompts).toHaveLength(2);
  opened.close();
});

it('reports the autoPublish setting in the export (13g)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  opened.db.exec("UPDATE settings SET value = '1' WHERE key = 'youtube.auto_publish'");
  const result = await buildExport(opened.db, NOW);
  expect(result.ok && parseCpSite(result.text).youtube.autoPublish).toBe(true);
  opened.close();
});

it('answers 500 internal with no partial body when the export fails (13g)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db, 1, 'approved', null, 0);
  let calls = 0;
  const db = { prepare: (sql: string) => { calls += 1; if (calls > 2) throw new Error('boom'); return opened.db.prepare(sql); } } as unknown as Db;
  const response = await createAiApp({ env: { DB: db }, clock: () => 1_800_000_000_000 }).fetch(new Request('https://cue-ai.example/export/v1/site.json'));
  expect(response.status).toBe(500);
  const body = await response.text();
  expect(JSON.parse(body)).toEqual({ error: { code: 'internal', message: 'Internal server error.' } });
  expect(body).not.toContain('"version"');
  opened.close();
});

it('answers 500 when a stored row cannot be serialised (13g)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db, 1, 'approved', null, 0);
  const response = await createAiApp({ env: { DB: opened.db }, clock: () => 1_800_000_000_000 }).fetch(new Request('https://cue-ai.example/export/v1/site.json'));
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain('"version"');
  opened.close();
});

it('serves referenced media with nosniff and refuses unreferenced media (13g)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db, 1, 'approved');
  seedMedia(opened.db, OTHER);
  const app = createAiApp({ env: { DB: opened.db }, clock: () => 1_800_000_000_000 });
  const referenced = await app.fetch(new Request(`https://cue-ai.example/export/v1/media/${SHA}`));
  expect(referenced.status).toBe(200);
  expect(referenced.headers.get('X-Content-Type-Options')).toBe('nosniff');
  expect(referenced.headers.get('Content-Type')).toBe('image/png');
  const unreferenced = await app.fetch(new Request(`https://cue-ai.example/export/v1/media/${OTHER}`));
  expect(unreferenced.status).toBe(404);
  opened.close();
});

const CLOCK = 1_800_000_000_000;
const siteGet = (path: string) => new Request(`https://cue-ai.example/export/v1/${path}`);
const useMedia = (db: Db, templateId: string, sha: string): void => {
  seedMedia(db, sha);
  db.prepare('DELETE FROM template_media WHERE template_id = ?').bind(templateId).run();
  db.prepare("INSERT INTO template_media(template_id,slot,sha256) VALUES(?, 'desktop', ?)").bind(templateId, sha).run();
};

it('serves site.json bytes that equal serializeCpSite of the same data (13g bytes, re-audit N2)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db, 1, 'approved');
  seedSkill(opened.db, 1, 'approved');
  seedPrompt(opened.db, 'abcdefghijk', 'approved');
  const body = await (await createAiApp({ env: { DB: opened.db }, clock: () => CLOCK }).fetch(siteGet('site.json'))).text();
  const built = await buildExport(opened.db, '2027-01-15T08:00:00Z');
  expect(built.ok && built.text).toBe(body);
  const site = parseCpSite(body);
  expect([site.templates.length, site.skills.length, site.prompts.length]).toEqual([1, 1, 1]);
  expect(serializeCpSite(site)).toBe(body);
  opened.close();
});

it('answers 404 for media referenced only by a hidden or a future template (13g media, re-audit N2)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const hidden = seedTemplate(opened.db, 1, 'hidden');
  const future = seedTemplate(opened.db, 2, 'approved');
  const live = seedTemplate(opened.db, 3, 'approved');
  useMedia(opened.db, hidden, SHA);
  useMedia(opened.db, future, OTHER);
  useMedia(opened.db, live, 'c'.repeat(64));
  opened.db.prepare('UPDATE templates SET show_from = ? WHERE id = ?').bind('2099-01-01T00:00:00Z', future).run();
  const app = createAiApp({ env: { DB: opened.db }, clock: () => CLOCK });
  expect((await app.fetch(siteGet(`media/${SHA}`))).status).toBe(404);
  expect((await app.fetch(siteGet(`media/${OTHER}`))).status).toBe(404);
  expect((await app.fetch(siteGet(`media/${'c'.repeat(64)}`))).status).toBe(200);
  opened.close();
});
