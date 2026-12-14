import { beforeAll, expect, it, vi } from 'vitest';
import { countD1 } from '../../tests/helpers/d1-count';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { serializeCpSite } from '../../src/lib/cp/site-data';
import { createAccessKeyCache } from '../src/access-certs';
import { createAiApp } from '../src/ai';
import { createCpApp } from '../src/cp';
import { createPrompt, createSkill, createTemplate, type D1Database } from '../src/db';
import { buildExport } from '../src/export';
import { ITEMS_URL, SCHEDULED_QUERY_BUDGET, SYNC_BATCH_STATEMENTS, syncFromMain } from '../src/sync';
import { createToken } from '../src/tokens';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
const NOW = '2026-12-10T00:00:00Z';
const SHA = 'a'.repeat(64);
const clock = () => Date.parse(NOW);
const random = (length: number) => new Uint8Array(length);
const emptySite = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] });
type Dimension = 'prompt' | 'skill' | 'template';

async function seed(db: D1Database, dimension: Dimension, count: number): Promise<void> {
  if (dimension === 'template') await db.prepare('INSERT INTO media(sha256,mime,bytes,width,height,data,created_at) VALUES(?, ?, 1, 1, 1, ?, ?)').bind(SHA, 'image/png', new Uint8Array([1]), NOW).run();
  for (let n = 0; n < count; n += 1) {
    const id = String(n).padStart(11, '0');
    if (dimension === 'prompt') {
      expect((await createPrompt(db, { videoId: id, title: 'Title', hasPrompt: true, promptSha256: SHA, category: 'other', publishedAt: NOW }, NOW)).ok).toBe(true);
      await db.prepare('UPDATE prompts SET status = ?, approved_sha256 = ? WHERE video_id = ?').bind('approved', SHA, id).run();
    } else if (dimension === 'skill') {
      const skillId = `sk_${String(n).padStart(26, '0')}`;
      expect((await createSkill(db, { id: skillId, repoOwner: 'owner', repoName: `repo${n}`, displayName: 'Skill', descriptionEn: 'Description', licenseSpdx: 'MIT', language: 'en', factsStatus: 'ok' }, 'owner', NOW)).ok).toBe(true);
      await db.prepare('UPDATE skills SET status = ? WHERE id = ?').bind('approved', skillId).run();
    } else {
      const templateId = `tp_${String(n).padStart(26, '0')}`;
      expect((await createTemplate(db, { id: templateId, slug: `demo-${n}`, kind: 'own', nameEn: 'Demo', descEn: 'Description', category: 'landing', language: 'en', previewUrl: 'https://example.com/preview', downloadUrl: 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', downloadBytes: 10, licenseSpdx: 'MIT' }, 'owner', NOW)).ok).toBe(true);
      await db.prepare('UPDATE templates SET status = ? WHERE id = ?').bind('approved', templateId).run();
      await db.prepare("INSERT INTO template_media(template_id,slot,sha256) VALUES(?, 'desktop', ?)").bind(templateId, SHA).run();
    }
  }
}

async function readQueries(dimension: Dimension, count: number, handler: 'export' | 'site' | 'mcp'): Promise<number> {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    await seed(opened.db, dimension, count);
    const token = handler === 'mcp' ? await createToken(opened.db, clock, random, { tool: 'codex', label: 'Budget', scope: 'read' }) : null;
    if (token !== null && !token.ok) throw new Error('token fixture');
    const counted = countD1(opened.db);
    if (handler === 'export') expect((await buildExport(counted.db, NOW)).ok).toBe(true);
    else {
      const app = createAiApp({ env: { DB: counted.db }, clock, random, fetchFn: async () => { throw new Error('network disabled'); } });
      const response = handler === 'site'
        ? await app.fetch(new Request('https://cue-ai.example.workers.dev/export/v1/site.json'))
        : await app.fetch(new Request('https://cue-ai.example.workers.dev/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token && token.ok ? token.value.secret : ''}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_items', arguments: { kind: dimension, status: 'live' } } }) }));
      expect(response.status).toBe(200);
    }
    return counted.queries();
  } finally {
    opened.close();
  }
}

it.each(['prompt', 'skill', 'template'] as const)('guard: %s growth leaves export, site and MCP read counts constant', async (dimension) => {
  for (const handler of ['export', 'site', 'mcp'] as const) {
    const one = await readQueries(dimension, 1, handler);
    const many = await readQueries(dimension, 120, handler);
    expect(many, `${handler}/${dimension}`).toBe(one);
    expect(many, `${handler}/${dimension}`).toBeLessThanOrEqual(SCHEDULED_QUERY_BUDGET);
  }
});

async function writeQueries(count: number, scheduled: boolean): Promise<number> {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const items = Array.from({ length: count }, (_, n) => {
      const id = String(n).padStart(11, '0');
      return { id, title: 'Title', prompt: '', model: null, category: 'other', views: 0, publishedAt: NOW,
        url: `https://www.youtube.com/watch?v=${id}`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, hidden: false };
    });
    const text = `${JSON.stringify(items)}\n`;
    const counted = countD1(opened.db);
    if (scheduled) await createCpApp({ env: { DB: counted.db, ACCESS_AUD: '', ACCESS_TEAM_DOMAIN: '', OWNER_EMAIL: '' }, fetchFn: async (url) => new Response(String(url) === ITEMS_URL ? text : emptySite), clock, random, keyCache: createAccessKeyCache() }).scheduled();
    else await syncFromMain(async (url) => ({ ok: true, text: url === ITEMS_URL ? text : emptySite }), counted.db, NOW);
    return counted.queries();
  } finally {
    opened.close();
  }
}

it.each([false, true])('guard: sync writes grow only by batch count (scheduled=%s)', async (scheduled) => {
  const one = await writeQueries(1, scheduled);
  const many = await writeQueries(120, scheduled);
  expect(many - one).toBe(Math.ceil(120 / SYNC_BATCH_STATEMENTS) - 1);
  expect(many).toBeLessThanOrEqual(SCHEDULED_QUERY_BUDGET);
});

it('counts first, all and run, including a call that throws', async () => {
  const opened = openTestD1();
  try {
    const counted = countD1(opened.db);
    await counted.db.prepare('SELECT 1').first();
    await counted.db.prepare('SELECT 1').all();
    await counted.db.prepare('CREATE TABLE counted(id INTEGER PRIMARY KEY)').run();
    expect(counted.queries()).toBe(3);
    await counted.db.prepare('INSERT INTO counted VALUES(?)').bind(1).run();
    expect(() => counted.db.prepare('INSERT INTO counted VALUES(?)').bind(1).run()).toThrow();
    expect(counted.queries()).toBe(5);
    expect(counted.counts.prepare).toBe(5);
  } finally {
    opened.close();
  }
});

it('counts five batch statements as one query without double counting', async () => {
  const opened = openTestD1();
  try {
    const counted = countD1(opened.db);
    counted.db.exec('CREATE TABLE counted(id INTEGER PRIMARY KEY)');
    const statements = Array.from({ length: 5 }, (_, id) => counted.db.prepare('INSERT INTO counted VALUES(?)').bind(id));
    expect(counted.queries()).toBe(0);
    expect(counted.counts.prepare).toBe(5);
    await counted.db.batch(statements);
    expect(counted.queries()).toBe(1);
    expect(counted.counts.batchStatements).toBe(5);
    expect(counted.counts.run).toBe(0);
    expect(() => counted.db.batch([counted.db.prepare('INSERT INTO counted VALUES(0)')])).toThrow();
    expect(counted.queries()).toBe(2);
    expect(counted.counts.batchStatements).toBe(6);
    counted.reset();
    expect(counted.counts).toEqual({ prepare: 0, first: 0, all: 0, run: 0, batch: 0, batchStatements: 0 });
    expect(counted.queries()).toBe(0);
  } finally {
    opened.close();
  }
});
