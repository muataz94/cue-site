import { createHash } from 'node:crypto';
import { beforeAll, expect, it, vi } from 'vitest';
import { serializeCpSite } from '../../src/lib/cp/site-data';
import { countD1 } from '../../tests/helpers/d1-count';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createSkill, createTemplate, getSettings, getSkill, getTemplate, toCpSkill, toCpTemplate, type D1Database } from '../src/db';
import { createAccessKeyCache } from '../src/access-certs';
import { createCpApp } from '../src/cp';
import { ITEMS_URL, planBatches, SCHEDULED_QUERY_BUDGET, SCHEDULED_TAIL_RESERVE, syncFromMain } from '../src/sync';
import { README, repoJson } from '../../tests/fixtures/cp/github-fake';
import { retryPendingFacts } from '../src/skill-import';
import { refreshStaleSkill } from '../src/skill-facts';
import { pruneRateLimits } from '../src/ratelimit';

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

async function measureSync(n: number, unchanged: boolean): Promise<number> {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const input = Array.from({ length: n }, (_, index) => item(index));
    if (unchanged) await syncFromMain(source(input), opened.db, NOW);
    const counted = countD1(opened.db);
    const result = await syncFromMain(source(input), counted.db, NOW);
    expect(result.youtube).toEqual({ status: unchanged ? 'no_change' : 'ok', found: n, added: unchanged ? 0 : n, updated: 0, errorCode: null });
    expect(await prompts(opened.db)).toHaveLength(n);
    return counted.queries();
  } finally {
    opened.close();
  }
}

it('T4: writes V=120 new prompts in at most 20 queries', async () => {
  const one = await measureSync(1, false);
  const many = await measureSync(120, false);
  console.info('B96 new V=1/V=120 queries', one, many);
  expect(many).toBeLessThanOrEqual(20);
});

it('T4: unchanged V=1 and V=120 use the same query count', async () => {
  const one = await measureSync(1, true);
  const many = await measureSync(120, true);
  console.info('B96 unchanged V=1/V=120 queries', one, many);
  expect(many).toBe(one);
});

async function measurePublish(published: number, approved: number): Promise<number> {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const entries = [];
    for (let n = 0; n < published + approved; n += 1) {
      await seedPrompt(opened.db, n, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: n < published ? 'published' : 'approved', published_rev: n < published ? 1 : null });
      entries.push({ id: id(n), category: null, rev: 1 });
    }
    const site = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: entries, skills: [], templates: [] });
    const counted = countD1(opened.db);
    const result = await syncFromMain(source([], site), counted.db, NOW);
    expect(result.publishCheck).toEqual({ status: 'ok', found: published + approved, added: 0, updated: approved, errorCode: null });
    expect((await prompts(opened.db)).every((row) => (row as Record<string, unknown>).status === 'published')).toBe(true);
    return counted.queries();
  } finally {
    opened.close();
  }
}

it('T4: publish queries do not grow with 120 published entries and 60 approvals', async () => {
  const one = await measurePublish(1, 1);
  const many = await measurePublish(120, 60);
  console.info('B96 publish small/large queries', one, many);
  expect(many).toBe(one);
  expect(many).toBeLessThanOrEqual(20);
});

it('T4: the real scheduled handler stays within its 45-query budget at V=E=120', async () => {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const entries = [];
    for (let n = 1000; n < 1120; n += 1) {
      await seedPrompt(opened.db, n, { has_prompt: 1, prompt_sha256: SHA, approved_sha256: SHA, status: 'published', published_rev: 1 });
      entries.push({ id: id(n), category: null, rev: 1 });
    }
    const site = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: entries, skills: [], templates: [] });
    const input = itemsText(Array.from({ length: 120 }, (_, n) => item(n)));
    const counted = countD1(opened.db);
    await createCpApp({ env: { DB: counted.db, ACCESS_AUD: '', ACCESS_TEAM_DOMAIN: '', OWNER_EMAIL: '' },
      fetchFn: async (url) => new Response(String(url) === ITEMS_URL ? input : site), clock: () => Date.parse(NOW),
      random: (length) => new Uint8Array(length), keyCache: createAccessKeyCache(),
    }).scheduled();
    console.info('B96 scheduled V=E=120 queries', counted.queries());
    expect(counted.queries()).toBeLessThanOrEqual(SCHEDULED_QUERY_BUDGET);
    expect(await prompts(opened.db)).toHaveLength(240);
  } finally {
    opened.close();
  }
});

it('pins SCHEDULED_QUERY_BUDGET=45 and SCHEDULED_TAIL_RESERVE=15', () => {
  expect(SCHEDULED_QUERY_BUDGET).toBe(45);
  expect(SCHEDULED_TAIL_RESERVE).toBe(15);
});

it.each([
  [0, []], [1, [1]], [99, [99]], [100, [100]], [101, [100, 1]], [200, [100, 100]],
])('T5: plans exact chunks for %i statements', (statements, expected) => {
  expect(planBatches(statements as number, 100, 10)).toEqual(expected);
});

it('T5: plans only chunks that fit, and none with zero queries left', () => {
  expect(planBatches(301, 100, 2)).toEqual([100, 100]);
  expect(planBatches(301, 100, 0)).toEqual([]);
});

it('T7: a CHECK failure rolls back its chunk and leaves no finished run', async () => {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    opened.db.exec("CREATE TEMP TRIGGER reject_last BEFORE INSERT ON prompts WHEN NEW.video_id = '00000000119' BEGIN SELECT RAISE(ABORT, 'CHECK constraint failed: injected'); END");
    const counted = countD1(opened.db);
    await expect(syncFromMain(source(Array.from({ length: 120 }, (_, n) => item(n))), counted.db, NOW)).rejects.toThrow(/CHECK/);
    expect(counted.queries()).toBeLessThanOrEqual(20);
    expect(await prompts(opened.db)).toHaveLength(100);
    expect((await opened.db.prepare('SELECT * FROM prompts WHERE video_id >= ?').bind(id(100)).all()).results).toEqual([]);
    expect((await opened.db.prepare('SELECT * FROM sync_runs').all()).results).toEqual([]);
  } finally {
    opened.close();
  }
});

it('T6: a near-1 MB first import stays within budget and resumes to no_change', async () => {
  const input: ReturnType<typeof item>[] = [];
  let bytes = 3; // [] plus LF
  for (let n = 0; ; n += 1) {
    const next = item(n);
    const size = JSON.stringify(next).length + Number(n > 0);
    if (bytes + size > 1048576) break;
    input.push(next);
    bytes += size;
  }
  expect(bytes).toBeLessThanOrEqual(1048576);
  expect(bytes + JSON.stringify(item(input.length)).length + 1).toBeGreaterThan(1048576);
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    let runs = 0;
    let totalAdded = 0;
    let last;
    do {
      const counted = countD1(opened.db);
      last = await syncFromMain(source(input), counted.db, NOW);
      expect(counted.queries()).toBeLessThanOrEqual(SCHEDULED_QUERY_BUDGET - SCHEDULED_TAIL_RESERVE);
      totalAdded += last.youtube.added;
      const count = (await opened.db.prepare('SELECT COUNT(*) AS n FROM prompts').first<{ n: number }>())?.n;
      expect(count).toBe(totalAdded);
      if (runs === 0) {
        expect(last.youtube.status).toBe('ok');
        expect(last.youtube.errorCode).toBe('query_budget');
        expect(last.youtube.found).toBe(input.length);
      }
      runs += 1;
    } while (last.youtube.status !== 'no_change' && runs < 10);
    expect(last.youtube).toEqual({ status: 'no_change', found: input.length, added: 0, updated: 0, errorCode: null });
    expect(totalAdded).toBe(input.length);
    console.info('B96 near-1 MB import', { items: input.length, bytes, runs });
  } finally {
    opened.close();
  }
});

it('T8: a revision changed between read and write is neither updated nor counted', async () => {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    await seedPrompt(opened.db, 0);
    const prepare = opened.db.prepare.bind(opened.db);
    let raced = false;
    vi.spyOn(opened.db, 'prepare').mockImplementation((sql) => {
      if (!raced && sql.startsWith('UPDATE prompts SET title')) {
        raced = true;
        prepare('UPDATE prompts SET rev = rev + 1 WHERE video_id = ?').bind(id(0)).run();
      }
      return prepare(sql);
    });
    const counted = countD1(opened.db);
    const result = await syncFromMain(source([item(0, 'new prompt')]), counted.db, NOW);
    expect(raced).toBe(true);
    expect(result.youtube).toEqual({ status: 'no_change', found: 1, added: 0, updated: 0, errorCode: null });
    expect(await prompts(opened.db)).toEqual([rawPrompt(0, { rev: 2 })]);
  } finally {
    opened.close();
  }
});
const itemsText = (items: unknown[]) => `${JSON.stringify(items)}\n`;
const emptySite = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] });
const source = (items: unknown[], site = emptySite) => async (url: string) => ({ ok: true as const, text: url === ITEMS_URL ? itemsText(items) : site });

async function seedTail(db: D1Database, pending: boolean): Promise<string> {
  const skillId = `sk_${String(Number(pending)).padStart(26, '0')}`;
  expect((await createSkill(db, { id: skillId, repoOwner: 'owner', repoName: pending ? 'pending' : 'stale', displayName: 'Skill',
    factsStatus: pending ? 'pending' : 'ok', factsFetchedAt: null, repoId: pending ? null : 4242,
    stars: 1, descriptionEn: 'Description', descriptionAr: 'Description',
  }, 'owner', BEFORE)).ok).toBe(true);
  await db.prepare('UPDATE skills SET status = ? WHERE id = ?').bind(pending ? 'pending_review' : 'published', skillId).run();
  return skillId;
}
const tailFetch = (duplicate = false): typeof fetch => async (url) => {
  const text = String(url);
  if (text.endsWith('/readme')) return new Response(README);
  return Response.json(repoJson({ id: text.endsWith('/pending') && !duplicate ? 1234 : 4242, name: text.endsWith('/pending') ? 'pending' : 'stale', owner: { login: 'owner' }, archived: true }));
};
const tailDeps = (db: D1Database, fetchFn: typeof fetch) => ({ db, fetchFn, clock: () => Date.parse(NOW), random: (length: number) => new Uint8Array(length), ai: undefined, settings: { aiDrafting: 'off' as const } });

it('tail: scheduled success costs exactly 13 queries through countD1', async () => {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    await seedTail(opened.db, true);
    await seedTail(opened.db, false);
    const counted = countD1(opened.db);
    const settings = await getSettings(counted.db);
    expect(settings.ok).toBe(true);
    const deps = tailDeps(counted.db, tailFetch());
    expect((await retryPendingFacts(deps)).retried).toBe(1);
    expect((await refreshStaleSkill(deps)).outcome).toBe('ok');
    await pruneRateLimits(counted.db, Date.parse(NOW) / 1000 - 86400);
    expect(counted.queries()).toBe(13);
  } finally {
    opened.close();
  }
});

it('tail: retry UNIQUE catch costs exactly 7 queries, including the thrown call', async () => {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const pendingId = await seedTail(opened.db, true);
    await seedTail(opened.db, false);
    const counted = countD1(opened.db);
    expect(await retryPendingFacts(tailDeps(counted.db, tailFetch(true)))).toEqual({ retried: 1, id: pendingId });
    expect(counted.queries()).toBe(7);
    expect(await opened.db.prepare('SELECT facts_status, facts_fetched_at FROM skills WHERE id = ?').bind(pendingId).first()).toEqual({ facts_status: 'pending', facts_fetched_at: NOW });
  } finally {
    opened.close();
  }
});

it('tail: refresh write_failed costs exactly 6 queries, including the thrown call', async () => {
  const opened = openTestD1();
  try {
    applyMigrations(opened.db);
    const staleId = await seedTail(opened.db, false);
    opened.db.exec("CREATE TEMP TRIGGER fail_facts BEFORE UPDATE OF stars ON skills BEGIN SELECT RAISE(ABORT, 'injected write failure'); END");
    const counted = countD1(opened.db);
    expect(await refreshStaleSkill(tailDeps(counted.db, tailFetch()))).toEqual({ refreshed: 1, id: staleId, outcome: 'error' });
    expect(counted.queries()).toBe(6);
    expect((await opened.db.prepare('SELECT error_code FROM sync_runs').all()).results).toEqual([{ error_code: 'write_failed' }]);
  } finally {
    opened.close();
  }
});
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
