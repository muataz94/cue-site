import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createSkill, createTemplate, listSkillsByAuthor, listTemplatesByAuthor, type D1Database } from '../src/db';
import { isoNow } from '../src/clock';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
afterEach(() => vi.restoreAllMocks());

const migrations = fileURLToPath(new URL('../migrations/', import.meta.url));
const read = (name: string) => readFileSync(`${migrations}${name}`, 'utf8');
const now = isoNow(1_800_000_000_000);
const author = `token:tk_${'0'.repeat(26)}`;
const opens: ReturnType<typeof openTestD1>[] = [];
const migrated = () => { const opened = openTestD1(); applyMigrations(opened.db); opens.push(opened); return opened.db; };
afterEach(() => { for (const opened of opens.splice(0)) opened.close(); });

async function seed(db: D1Database) {
  for (let n = 1; n <= 6; n += 1) {
    const by = n % 2 === 0 ? author : 'owner';
    expect((await createSkill(db, { id: `sk_${String(n).padStart(26, '0')}`, repoOwner: 'owner', repoName: `idx-${n}`, displayName: 'Skill', category: 'other', factsStatus: 'ok' }, by, now)).ok).toBe(true);
    expect((await createTemplate(db, { id: `tp_${String(n).padStart(26, '0')}`, slug: `idx-${n}`, kind: 'curated', category: 'other', nameEn: 'Name' }, by, now)).ok).toBe(true);
  }
}
async function capturedSql(db: D1Database, call: () => Promise<unknown>) {
  const spy = vi.spyOn(db, 'prepare');
  try { await call(); return spy.mock.calls.map((entry) => String(entry[0])); } finally { spy.mockRestore(); }
}

it('lists 0001 then 0002 in the migration directory', () => {
  const names = readdirSync(migrations).filter((name) => name.endsWith('.sql')).sort();
  expect(names).toEqual([...names].sort());
  for (const name of names) expect(name).toMatch(/^\d{4}_[a-z0-9_]+\.sql$/);
  expect(names).toContain('0001_init.sql');
  expect(names).toContain('0002_created_by_indexes.sql');
  expect(names.indexOf('0001_init.sql')).toBe(0);
  expect(names.indexOf('0001_init.sql')).toBeLessThan(names.indexOf('0002_created_by_indexes.sql'));
});

it.each([['skills', 'skills_created_by'], ['templates', 'templates_created_by']])('creates the partial %s index on (created_by, id)', async (table, name) => {
  const db = migrated();
  const row = await db.prepare("SELECT tbl_name, sql FROM sqlite_master WHERE type = 'index' AND name = ?").bind(name).first<{ tbl_name: string; sql: string }>();
  expect(row?.tbl_name).toBe(table);
  expect(row?.sql).toContain('WHERE deleted_at IS NULL');
  const columns = (await db.prepare(`PRAGMA index_info(${name})`).all<{ name: string }>()).results.map((column) => column.name);
  expect(columns).toEqual(['created_by', 'id']);
});

it('is used by the exact SQL that listSkillsByAuthor and listTemplatesByAuthor prepare', async () => {
  const db = migrated();
  await seed(db);
  for (const [call, name] of [
    [() => listSkillsByAuthor(db, author, null, 51), 'skills_created_by'],
    [() => listTemplatesByAuthor(db, author, null, 51), 'templates_created_by'],
  ] as const) {
    const sql = await capturedSql(db, call);
    expect(sql).toHaveLength(1);
    const plan = (await db.prepare(`EXPLAIN QUERY PLAN ${sql[0] ?? ''}`).bind(author, null, null, 51).all<{ detail: string }>()).results.map((row) => row.detail).join('\n');
    expect(plan).toContain(name);
  }
});

it('runs again without change (IF NOT EXISTS) and keeps by-author results identical to a database without it', async () => {
  const db = migrated();
  const schema = async (target: D1Database) => (await target.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY name").all()).results;
  const before = await schema(db);
  await db.exec(read('0002_created_by_indexes.sql'));
  expect(await schema(db)).toEqual(before);
  const plain = openTestD1();
  opens.push(plain);
  await plain.db.exec(read('0001_init.sql'));
  await seed(db);
  await seed(plain.db);
  for (const by of [author, 'owner']) {
    expect(await listSkillsByAuthor(db, by, null, 51)).toEqual(await listSkillsByAuthor(plain.db, by, null, 51));
    expect(await listTemplatesByAuthor(db, by, `tp_${String(1).padStart(26, '0')}`, 51)).toEqual(await listTemplatesByAuthor(plain.db, by, `tp_${String(1).padStart(26, '0')}`, 51));
  }
  expect((await listSkillsByAuthor(db, author, null, 51)).ok).toBe(true);
});
