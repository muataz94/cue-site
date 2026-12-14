import { beforeAll, expect, it, vi } from 'vitest';
import { serializeCpSite, type CpSite, type CpSkill, type CpTemplate } from '../../src/lib/cp/site-data';
import { countD1 } from '../../tests/helpers/d1-count';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createPrompt, createSkill, createTemplate, type D1Database } from '../src/db';
import { buildExport } from '../src/export';
import { createAiApp } from '../src/ai';
import { createToken } from '../src/tokens';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
const NOW = '2026-12-10T00:00:00Z';
const videoId = (n: number) => String(n).padStart(11, '0');
const templateId = (n: number) => `tp_${String(n).padStart(26, '0')}`;
const SHA = 'a'.repeat(64);
const PHONE = 'b'.repeat(64);

async function fixture(db: D1Database, p: number, s: number, t: number, live: number, mixed = false) {
  const expected: CpSite = { version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] };
  for (let n = 0; n < p; n += 1) {
    expect((await createPrompt(db, { videoId: videoId(n), title: '<script>literal</script>', hasPrompt: true, promptSha256: SHA, category: 'other', publishedAt: NOW }, NOW)).ok).toBe(true);
    const status = mixed && n % 3 === 0 ? 'draft' : n % 2 ? 'published' : 'approved';
    await db.prepare('UPDATE prompts SET status = ?, approved_sha256 = ? WHERE video_id = ?').bind(status, SHA, videoId(n)).run();
    if (status !== 'draft') expected.prompts.push({ id: videoId(n), category: null, rev: 1 });
  }
  for (let n = 0; n < s; n += 1) {
    const id = `sk_${String(n).padStart(26, '0')}`;
    const status = mixed && n % 3 === 0 ? 'pending_review' : n % 2 ? 'published' : 'approved';
    expect((await createSkill(db, { id, repoOwner: 'owner', repoName: `repo${n}`, displayName: `Skill ${n}`, descriptionEn: 'Literal <script> text', language: 'en', licenseSpdx: 'MIT', factsStatus: 'ok', tags: [] }, 'owner', NOW)).ok).toBe(true);
    await db.prepare('UPDATE skills SET status = ? WHERE id = ?').bind(status, id).run();
    if (status !== 'pending_review') {
      const row: CpSkill = {
        id, repoOwner: 'owner', repoName: `repo${n}`, displayName: `Skill ${n}`, descriptionEn: 'Literal <script> text', descriptionAr: null,
        category: 'other', tags: [], licenseSpdx: 'MIT', stars: null, forks: null, pushedAt: null, archived: false, isFork: false,
        homepageUrl: null, installCommand: null, placeSkillsPage: true, placeHome: false, language: 'en', pinned: false, sortOrder: 1000, rev: 1,
      };
      expected.skills.push(row);
    }
  }
  for (const sha of [SHA, PHONE]) {
    await db.prepare('INSERT INTO media(sha256,mime,bytes,width,height,data,created_at) VALUES(?, ?, 1, 1, 1, ?, ?)').bind(sha, 'image/png', new Uint8Array([1]), NOW).run();
  }
  for (let n = 0; n < t; n += 1) {
    const id = templateId(n);
    const status = n < live || n === live + 1 || n === live + 2 || n === live + 3 ? 'approved' : 'draft';
    expect((await createTemplate(db, {
      id, slug: `demo-${n}`, kind: 'own', nameEn: `Demo ${n}`, descEn: 'Literal <script> text', category: 'landing', language: 'en',
      previewUrl: 'https://example.com/preview', downloadUrl: 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', downloadBytes: 10, licenseSpdx: 'MIT',
    }, 'owner', NOW)).ok).toBe(true);
    await db.prepare('UPDATE templates SET status = ?, deleted_at = ?, hide_after = ? WHERE id = ?')
      .bind(status, n === live + 1 ? NOW : null, n === live + 2 ? NOW : null, id).run();
    if (n !== live + 3) await db.prepare("INSERT INTO template_media(template_id,slot,sha256) VALUES(?, 'desktop', ?)").bind(id, SHA).run();
    if (n % 2 === 0) await db.prepare("INSERT INTO template_media(template_id,slot,sha256) VALUES(?, 'phone', ?)").bind(id, PHONE).run();
    if (n < live) {
      const row: CpTemplate = {
        id, slug: `demo-${n}`, kind: 'own', nameEn: `Demo ${n}`, nameAr: null, descEn: 'Literal <script> text', descAr: null, category: 'landing', tags: [],
        previewUrl: 'https://example.com/preview', downloadUrl: 'https://github.com/muataz94/cue-templates/releases/download/v1/demo.zip', downloadBytes: 10,
        licenseSpdx: 'MIT', placeTemplatesPage: true, placeHome: false, placeCategory: true, placeSearch: true, language: 'en', pinned: false, sortOrder: 1000,
        media: { desktop: { file: `${SHA}.png`, width: 1, height: 1 }, phone: n % 2 === 0 ? { file: `${PHONE}.png`, width: 1, height: 1 } : null }, rev: 1,
      };
      expected.templates.push(row);
    }
  }
  return expected;
}

it('T1: preserves canonical export bytes and the exact media set for mixed tables', async () => {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const expected = await fixture(opened.db, 120, 60, 30, 20, true);
    const metadataIds: string[] = [];
    const prepare = opened.db.prepare.bind(opened.db);
    vi.spyOn(opened.db, 'prepare').mockImplementation((sql) => {
      const statement = prepare(sql);
      if (sql.includes('template_media') && sql.startsWith('SELECT')) {
        expect(sql).not.toMatch(/\bm\.data\b|\bm\.\*/);
        const all = statement.all.bind(statement);
        vi.spyOn(statement, 'all').mockImplementation(async <T>() => {
          const result = await all<T>();
          for (const row of result.results) {
            if (row !== null && typeof row === 'object' && 'template_id' in row) metadataIds.push(String(row.template_id));
          }
          return result;
        });
      }
      return statement;
    });
    const counted = countD1(opened.db);
    const result = await buildExport(counted.db, NOW);
    expect(result).toEqual({ ok: true, text: serializeCpSite(expected), media: new Set([SHA, PHONE]) });
    expect(metadataIds).not.toContain(templateId(21));
    expect(counted.queries()).toBeLessThanOrEqual(50);
    expect(await buildExport(opened.db, NOW)).toEqual(result);
  } finally {
    opened.close();
  }
});

async function measure(p: number, live: number): Promise<number> {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const expected = await fixture(opened.db, p, 0, live, live);
    const counted = countD1(opened.db);
    const result = await buildExport(counted.db, NOW);
    expect(result).toEqual({ ok: true, text: serializeCpSite(expected), media: live === 0 ? new Set() : new Set([SHA, PHONE]) });
    return counted.queries();
  } finally {
    opened.close();
  }
}

it('T3: export queries stay constant at L=1 and L=30 and below 10', async () => {
  const one = await measure(1, 1);
  const thirty = await measure(1, 30);
  console.info('B96 export L=1/L=30 queries', one, thirty);
  expect(thirty).toBeLessThanOrEqual(10);
  expect(thirty).toBe(one);
});

it('T3: export queries stay constant at P=1 and P=260', async () => {
  const one = await measure(1, 0);
  const many = await measure(260, 0);
  console.info('B96 export P=1/P=260 queries', one, many);
  expect(many).toBe(one);
});

async function measureAi(live: number, route: 'site' | 'mcp'): Promise<number> {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    await fixture(opened.db, 1, 0, live, live);
    const clock = () => Date.parse(NOW);
    const random = (length: number) => new Uint8Array(length);
    const token = await createToken(opened.db, clock, random, { tool: 'codex', label: 'Budget', scope: 'read' });
    if (!token.ok) throw new Error('token fixture');
    const counted = countD1(opened.db);
    const app = createAiApp({ env: { DB: counted.db }, clock, random, fetchFn: async () => { throw new Error('network disabled'); } });
    const response = route === 'site'
      ? await app.fetch(new Request('https://cue-ai.example.workers.dev/export/v1/site.json'))
      : await app.fetch(new Request('https://cue-ai.example.workers.dev/mcp', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token.value.secret}` },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_items', arguments: { kind: 'template', status: 'live' } } }),
      }));
    expect(response.status).toBe(200);
    if (route === 'site') expect((await response.json() as CpSite).templates).toHaveLength(live);
    else expect((await response.json() as { result: { content: { text: string }[] } }).result.content[0].text).toContain(templateId(live - 1));
    return counted.queries();
  } finally {
    opened.close();
  }
}

it.each(['site', 'mcp'] as const)('T9: cue-ai %s query count stays constant for L=1 and L=30', async (route) => {
  const one = await measureAi(1, route);
  const thirty = await measureAi(30, route);
  console.info('B96 cue-ai', route, 'L=1/L=30 queries', one, thirty);
  expect(thirty).toBe(one);
  expect(thirty).toBeLessThanOrEqual(45);
});
