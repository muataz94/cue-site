import { beforeAll, expect, it, vi } from 'vitest';
import { parseCpSite } from '../../src/lib/cp/site-data';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { buildExport } from '../src/export';
import worker, { createAiApp } from '../src/ai';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const NOW = '2026-11-29T08:00:00Z';
const SHA = 'a'.repeat(64);

function seedTemplate(db: ReturnType<typeof openTestD1>['db'], status = 'approved', showFrom: string | null = null, hideAfter: string | null = null, desktop = true): void {
  db.prepare("INSERT INTO templates(id,status,rev,published_rev,created_by,needs_check,created_at,updated_at,deleted_at,slug,kind,name_en,name_ar,desc_en,desc_ar,category,tags,preview_url,download_url,download_bytes,license_spdx,place_templates_page,place_home,place_category,place_search,language,show_from,hide_after,pinned,sort_order) VALUES(?, ?, 1, NULL, 'owner', '[]', ?, ?, NULL, 'demo', 'own', 'Demo', NULL, 'Description', NULL, 'landing', '[]', 'https://example.com/preview', 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', 10, 'MIT', 1, 0, 1, 1, 'en', ?, ?, 0, 1000)")
    .bind('tp_00000000000000000000000000', status, NOW, NOW, showFrom, hideAfter).run();
  if (desktop) {
    db.prepare('INSERT INTO media(sha256,mime,bytes,width,height,data,created_at) VALUES(?, ?, ?, ?, ?, ?, ?)')
      .bind(SHA, 'image/png', 1, 1, 1, new Uint8Array([1]), NOW).run();
    db.prepare("INSERT INTO template_media(template_id,slot,sha256) VALUES(?, 'desktop', ?)")
      .bind('tp_00000000000000000000000000', SHA).run();
  }
}

it('uses inclusive showFrom and exclusive hideAfter boundaries', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db, 'approved', NOW, '2026-11-29T09:00:00Z');
  expect((await buildExport(opened.db, '2026-11-29T07:59:59Z')).ok).toBe(true);
  const live = await buildExport(opened.db, NOW);
  expect(live.ok && parseCpSite(live.text).templates).toHaveLength(1);
  const ended = await buildExport(opened.db, '2026-11-29T09:00:00Z');
  expect(ended.ok && parseCpSite(ended.text).templates).toHaveLength(0);
  opened.close();
});

it('excludes a template without a desktop image and emits stable canonical bytes', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db, 'approved', null, null, false);
  const first = await buildExport(opened.db, NOW);
  const second = await buildExport(opened.db, NOW);
  expect(first).toEqual(second);
  expect(first.ok && parseCpSite(first.text).templates).toEqual([]);
  opened.close();
});

it('memoizes a D1 export for 60 seconds', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db);
  let now = 1_800_000_000_000;
  const app = createAiApp({ env: { DB: opened.db }, clock: () => now });
  const first = await (await app.fetch(new Request('https://cue-ai.example/export/v1/site.json'))).text();
  opened.db.exec("UPDATE templates SET name_en = 'Changed' WHERE id = 'tp_00000000000000000000000000'");
  const second = await (await app.fetch(new Request('https://cue-ai.example/export/v1/site.json'))).text();
  now += 60000;
  const third = await (await app.fetch(new Request('https://cue-ai.example/export/v1/site.json'))).text();
  expect(second).toBe(first);
  expect(third).toContain('Changed');
  opened.close();
});

it('the ai.ts default export memoizes across requests for 60 seconds (re-audit N1)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  seedTemplate(opened.db);
  let now = 1_800_000_000_000;
  const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
  try {
    const get = async () => (await worker.fetch(new Request('https://cue-ai.example/export/v1/site.json'), { DB: opened.db })).text();
    const first = await get();
    opened.db.exec("UPDATE templates SET name_en = 'Changed' WHERE id = 'tp_00000000000000000000000000'");
    expect(await get()).toBe(first);
    now += 60000;
    expect(await get()).toContain('Changed');
  } finally {
    clock.mockRestore();
    opened.close();
  }
});
