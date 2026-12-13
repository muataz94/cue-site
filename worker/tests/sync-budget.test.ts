import { createHash } from 'node:crypto';
import { beforeAll, expect, it, vi } from 'vitest';
import { serializeCpSite } from '../../src/lib/cp/site-data';
import { countD1 } from '../../tests/helpers/d1-count';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createSkill, createTemplate, getSkill, getTemplate, toCpSkill, toCpTemplate, type D1Database } from '../src/db';
import { ITEMS_URL, syncFromMain } from '../src/sync';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
const BEFORE = '2026-12-09T00:00:00Z';
const NOW = '2026-12-10T00:00:00Z';
const SHA = 'a'.repeat(64);
const NEW_SHA = createHash('sha256').update('new prompt').digest('hex');
const id = (n: number) => String(n).padStart(11, '0');
const item = (n: number, prompt = '', hidden = false) => ({
  id: id(n), title: 'Title', prompt, model: null, category: 'other', views: 0, publishedAt: BEFORE,
  url: `https://www.youtube.com/watch?v=${id(n)}`, thumb: `https://i.ytimg.com/vi/${id(n)}/hqdefault.jpg`, hidden,
});
const itemsText = (items: unknown[]) => `${JSON.stringify(items)}\n`;
const emptySite = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] });
const source = (items: unknown[], site = emptySite) => async (url: string) => ({ ok: true as const, text: url === ITEMS_URL ? itemsText(items) : site });
const rawPrompt = (n: number, over: Record<string, unknown> = {}) => ({
  video_id: id(n), title: 'Title', has_prompt: 0, prompt_sha256: null, approved_sha256: null, category: 'other', category_override: null,
  published_at: BEFORE, status: 'draft', rev: 1, published_rev: null, first_seen_at: BEFORE, updated_at: BEFORE, ...over,
});
const seedPrompt = (db: D1Database, n: number, over: Record<string, unknown> = {}) => db.prepare(
  'INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
).bind(...Object.values(rawPrompt(n, over)) as (string | number | null)[]).run();
const prompts = async (db: D1Database) => (await db.prepare('SELECT * FROM prompts ORDER BY video_id').all()).results;

it.each([false, true])('T2: preserves every sync row, run and audit with autoPublish=%s', async (autoPublish) => {
  const opened = openTestD1();
  try {
    const db = opened.db;
    applyMigrations(db);
    await db.prepare("UPDATE settings SET value = ? WHERE key = 'youtube.auto_publish'").bind(Number(autoPublish).toString()).run();
    await seedPrompt(db, 1, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'published', published_rev: 1 });
    await seedPrompt(db, 2);
    await seedPrompt(db, 3);
    await seedPrompt(db, 4, { has_prompt: 1, prompt_sha256: SHA, status: 'pending_review' });
    await seedPrompt(db, 6, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'approved' });
    await seedPrompt(db, 7, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'approved', rev: 2 });
    await seedPrompt(db, 8, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'published', published_rev: 1 });
    await seedPrompt(db, 9);
    const skillId = `sk_${'0'.repeat(26)}`;
    const templateId = `tp_${'0'.repeat(26)}`;
    const skill = await createSkill(db, { id: skillId, repoOwner: 'owner', repoName: 'repo', displayName: 'Skill' }, 'owner', BEFORE);
    const template = await createTemplate(db, { id: templateId, slug: 'demo', kind: 'own', category: 'landing' }, 'owner', BEFORE);
    if (!skill.ok || !template.ok) throw new Error('fixture');
    await db.prepare("UPDATE skills SET status = 'approved'").run();
    await db.prepare("UPDATE templates SET status = 'approved'").run();
    const publishedSite = serializeCpSite({ version: 1, youtube: { autoPublish: false },
      prompts: [6, 7, 8, 9, 10].map((n) => ({ id: id(n), category: null, rev: 1 })),
      skills: [toCpSkill({ ...skill.value, descriptionEn: 'Description', descriptionAr: null, language: 'en', licenseSpdx: 'MIT' })],
      templates: [toCpTemplate({ ...template.value, nameEn: 'Demo', descEn: 'Description', language: 'en', previewUrl: 'https://example.com/', downloadUrl: 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', downloadBytes: 10, licenseSpdx: 'MIT' },
        { desktop: { sha256: SHA, mime: 'image/png', bytes: 1, width: 1, height: 1, createdAt: BEFORE }, phone: null })],
    });
    const input = [item(0, 'new prompt'), item(1, 'new prompt'), item(2), item(3, 'new prompt'), item(4), item(5, 'new prompt', true)];
    const result = await syncFromMain(source(input, publishedSite), db, NOW);
    const youtube = { status: 'ok', found: 5, added: 1, updated: 3, errorCode: null };
    const publishCheck = { status: 'ok', found: 7, added: 0, updated: 3, errorCode: null };
    expect(result).toEqual({ youtube, publishCheck });
    expect(await prompts(db)).toEqual([
      rawPrompt(0, { has_prompt: 1, prompt_sha256: NEW_SHA, approved_sha256: autoPublish ? NEW_SHA : null, status: autoPublish ? 'approved' : 'pending_review', first_seen_at: NOW, updated_at: NOW }),
      rawPrompt(1, { has_prompt: 1, prompt_sha256: NEW_SHA, approved_sha256: SHA, status: 'approved', rev: 2, published_rev: 1, updated_at: NOW }),
      rawPrompt(2),
      rawPrompt(3, { has_prompt: 1, prompt_sha256: NEW_SHA, approved_sha256: autoPublish ? NEW_SHA : null, status: autoPublish ? 'approved' : 'pending_review', rev: 2, updated_at: NOW }),
      rawPrompt(4, { rev: 2, updated_at: NOW }),
      rawPrompt(6, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'published', published_rev: 1, updated_at: NOW }),
      rawPrompt(7, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'approved', rev: 2 }),
      rawPrompt(8, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'published', published_rev: 1 }), rawPrompt(9),
    ]);
    expect(await getSkill(db, skillId)).toEqual({ ok: true, value: { ...skill.value, status: 'published', publishedRev: 1, updatedAt: NOW } });
    expect(await getTemplate(db, templateId)).toEqual({ ok: true, value: { ...template.value, status: 'published', publishedRev: 1, updatedAt: NOW } });
    expect((await db.prepare('SELECT * FROM sync_runs ORDER BY id').all()).results).toEqual([
      { id: 1, source: 'youtube', started_at: NOW, finished_at: NOW, status: 'ok', found: 5, added: 1, updated: 3, error_code: null },
      { id: 2, source: 'publish_check', started_at: NOW, finished_at: NOW, status: 'ok', found: 7, added: 0, updated: 3, error_code: null },
    ]);
    expect((await db.prepare('SELECT * FROM audit_log ORDER BY id').all()).results).toEqual([
      { id: 1, at: NOW, actor: 'system', action: 'sync_run', kind: null, target_id: null, detail: JSON.stringify(youtube), ray: null },
      { id: 2, at: NOW, actor: 'system', action: 'publish_check', kind: null, target_id: null, detail: JSON.stringify(publishCheck), ray: null },
    ]);
    const before = JSON.stringify(await prompts(db));
    expect(await syncFromMain(source(input, publishedSite), db, NOW)).toEqual({
      youtube: { status: 'no_change', found: 5, added: 0, updated: 0, errorCode: null },
      publishCheck: { status: 'no_change', found: 7, added: 0, updated: 0, errorCode: null },
    });
    expect(JSON.stringify(await prompts(db))).toBe(before);
  } finally {
    opened.close();
  }
});
