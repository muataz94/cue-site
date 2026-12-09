import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { TEMPLATE_CATEGORIES, validateSpdx } from '../../src/lib/cp/validate';
import { PROMPT_CATEGORIES, parseCpSite, serializeCpSite } from '../../src/lib/cp/site-data';
import {
  createPrompt,
  createSkill,
  createTemplate,
  deleteSkill,
  deleteTemplate,
  getPrompt,
  getSettings,
  getSkill,
  getTemplate,
  getTemplateMedia,
  listPrompts,
  listSkills,
  listTemplates,
  putMedia,
  setSetting,
  setTemplateMedia,
  toCpPrompt,
  toCpSkill,
  toCpTemplate,
  transition,
  updatePrompt,
  updateSkill,
  updateTemplate,
} from '../src/db';

const migrationPath = fileURLToPath(new URL('../migrations/0001_init.sql', import.meta.url));
const migration = readFileSync(migrationPath, 'utf8');
const dbSource = readFileSync(fileURLToPath(new URL('../src/db.ts', import.meta.url)), 'utf8');
const stateSource = readFileSync(fileURLToPath(new URL('../src/state.ts', import.meta.url)), 'utf8');
const now = '2026-11-28T10:00:00Z';
const later = '2026-11-28T11:00:00Z';
const ids = {
  skill: `sk_${'A'.repeat(26)}`,
  skill2: `sk_${'B'.repeat(26)}`,
  template: `tp_${'C'.repeat(26)}`,
  template2: `tp_${'D'.repeat(26)}`,
  token: `tk_${'E'.repeat(26)}`,
  proposal: `pr_${'F'.repeat(26)}`,
};

const bases: Record<string, Record<string, unknown>> = {
  settings: { key: 'test.key', value: '1', updated_at: now },
  prompts: {
    video_id: 'Abcdefghijk', title: 'Title', has_prompt: 1, prompt_sha256: 'a'.repeat(64), approved_sha256: null,
    category: 'ugc', category_override: null, published_at: '2026-11-26T13:00:49+00:00', status: 'draft', rev: 1,
    published_rev: null, first_seen_at: now, updated_at: now,
  },
  skills: {
    id: ids.skill, status: 'draft', rev: 1, published_rev: null, created_by: 'owner', needs_check: '[]',
    created_at: now, updated_at: now, deleted_at: null, repo_id: 1, repo_owner: 'Foo', repo_name: 'Bar',
    display_name: 'Skill', description_en: null, description_ar: null, category: 'other', tags: '[]',
    license_spdx: null, stars: null, forks: null, pushed_at: null, archived: 0, is_fork: 0, homepage_url: null,
    install_command: null, facts_status: 'pending', facts_fetched_at: null, place_skills_page: 1, place_home: 0,
    language: 'en_ar', pinned: 0, sort_order: 1000,
  },
  templates: {
    id: ids.template, status: 'draft', rev: 1, published_rev: null, created_by: 'owner', needs_check: '[]',
    created_at: now, updated_at: now, deleted_at: null, slug: 'template', kind: 'own', name_en: null, name_ar: null,
    desc_en: null, desc_ar: null, category: 'landing', tags: '[]', preview_url: null, download_url: null,
    download_bytes: null, license_spdx: null, place_templates_page: 1, place_home: 0, place_category: 1,
    place_search: 1, language: 'en_ar', show_from: null, hide_after: null, pinned: 0, sort_order: 1000,
  },
  media: {
    sha256: 'b'.repeat(64), mime: 'image/png', bytes: 1, width: 1, height: 1, data: new Uint8Array([1]), created_at: now,
  },
  template_media: { template_id: ids.template, slot: 'desktop', sha256: 'b'.repeat(64) },
  tool_tokens: {
    id: ids.token, tool: 'codex', label: 'Token', prefix: 'cue', hash: 'c'.repeat(64), scope: 'draft', enabled: 1,
    created_at: now, expires_at: later, last_used_at: null, revoked_at: null,
  },
  proposals: {
    id: ids.proposal, kind: 'skill', target_id: ids.skill, action: 'update', base_rev: 1, payload: '{}', reason: null,
    status: 'pending', token_id: ids.token, created_at: now, decided_at: null,
  },
  rate_limits: { bucket: 'token:test', window_start: 1, count: 0 },
  audit_log: { at: now, actor: 'owner', action: 'create', kind: null, target_id: null, detail: '{}', ray: null },
  sync_runs: {
    source: 'youtube', started_at: now, finished_at: null, status: null, found: null, added: null, updated: null,
    error_code: null,
  },
  github_cache: { key: 'repo:foo/bar', etag: null, body: null, http_status: null, fetched_at: now },
};

const insert = (db: ReturnType<typeof openTestD1>['db'], table: string, row: Record<string, unknown>) => {
  const columns = Object.keys(row);
  return db.prepare(`INSERT INTO ${table}(${columns.join(', ')}) VALUES(${columns.map(() => '?').join(', ')})`)
    .bind(...Object.values(row) as never[]).run();
};

const dependencies = (db: ReturnType<typeof openTestD1>['db'], table: string) => {
  if (table === 'template_media') {
    insert(db, 'templates', bases.templates);
    insert(db, 'media', bases.media);
  }
  if (table === 'proposals') insert(db, 'tool_tokens', bases.tool_tokens);
};

type CheckCase = { table: string; column: string; bad: unknown; also?: Record<string, unknown> };
const checkCases: CheckCase[] = [
  { table: 'settings', column: 'key', bad: '' },
  { table: 'settings', column: 'value', bad: '' },
  { table: 'settings', column: 'updated_at', bad: '2026-11-28 10:00:00' },

  { table: 'prompts', column: 'video_id', bad: 'bad' },
  { table: 'prompts', column: 'title', bad: '' },
  { table: 'prompts', column: 'has_prompt', bad: 2 },
  { table: 'prompts', column: 'prompt_sha256', bad: 'g'.repeat(64) },
  { table: 'prompts', column: 'approved_sha256', bad: 'g'.repeat(64) },
  { table: 'prompts', column: 'category', bad: 'bad' },
  { table: 'prompts', column: 'category_override', bad: 'bad' },
  { table: 'prompts', column: 'published_at', bad: 'bad' },
  { table: 'prompts', column: 'status', bad: 'bad' },
  { table: 'prompts', column: 'rev', bad: 1.5 },
  { table: 'prompts', column: 'published_rev', bad: 1.5 },
  { table: 'prompts', column: 'first_seen_at', bad: '2026-11-28T10:00:00.000Z' },
  { table: 'prompts', column: 'updated_at', bad: '2026-11-28 10:00:00' },
  { table: 'prompts', column: 'published_rev', bad: 2 },
  { table: 'prompts', column: 'prompt_sha256', bad: null, also: { has_prompt: 1 } },

  { table: 'skills', column: 'id', bad: `sk_${'I'.repeat(26)}` },
  { table: 'skills', column: 'status', bad: 'bad' },
  { table: 'skills', column: 'rev', bad: 1.5 },
  { table: 'skills', column: 'published_rev', bad: 1.5 },
  { table: 'skills', column: 'created_by', bad: 'admin' },
  { table: 'skills', column: 'needs_check', bad: '{}' },
  { table: 'skills', column: 'created_at', bad: '2026-11-28T10:00:00.000Z' },
  { table: 'skills', column: 'updated_at', bad: '2026-11-28 10:00:00' },
  { table: 'skills', column: 'deleted_at', bad: 'bad' },
  { table: 'skills', column: 'repo_id', bad: 1.5 },
  { table: 'skills', column: 'repo_owner', bad: '-owner' },
  { table: 'skills', column: 'repo_name', bad: '..' },
  { table: 'skills', column: 'display_name', bad: '' },
  { table: 'skills', column: 'description_en', bad: '' },
  { table: 'skills', column: 'description_ar', bad: '' },
  { table: 'skills', column: 'category', bad: '-bad' },
  { table: 'skills', column: 'tags', bad: JSON.stringify(Array(9).fill('tag')) },
  { table: 'skills', column: 'license_spdx', bad: 'bad license' },
  { table: 'skills', column: 'stars', bad: 1.5 },
  { table: 'skills', column: 'forks', bad: -1 },
  { table: 'skills', column: 'pushed_at', bad: 'bad' },
  { table: 'skills', column: 'archived', bad: 2 },
  { table: 'skills', column: 'is_fork', bad: 2 },
  { table: 'skills', column: 'homepage_url', bad: 'http://example.com' },
  { table: 'skills', column: 'install_command', bad: '' },
  { table: 'skills', column: 'facts_status', bad: 'bad' },
  { table: 'skills', column: 'facts_fetched_at', bad: 'bad' },
  { table: 'skills', column: 'place_skills_page', bad: 2 },
  { table: 'skills', column: 'place_home', bad: 2 },
  { table: 'skills', column: 'language', bad: 'bad' },
  { table: 'skills', column: 'pinned', bad: 2 },
  { table: 'skills', column: 'sort_order', bad: 1.5 },
  { table: 'skills', column: 'published_rev', bad: 2 },

  { table: 'templates', column: 'id', bad: `tp_${'I'.repeat(26)}` },
  { table: 'templates', column: 'status', bad: 'bad' },
  { table: 'templates', column: 'rev', bad: 1.5 },
  { table: 'templates', column: 'published_rev', bad: 1.5 },
  { table: 'templates', column: 'created_by', bad: 'admin' },
  { table: 'templates', column: 'needs_check', bad: '{}' },
  { table: 'templates', column: 'created_at', bad: 'bad' },
  { table: 'templates', column: 'updated_at', bad: 'bad' },
  { table: 'templates', column: 'deleted_at', bad: 'bad' },
  { table: 'templates', column: 'slug', bad: '-bad' },
  { table: 'templates', column: 'kind', bad: 'bad' },
  { table: 'templates', column: 'name_en', bad: '' },
  { table: 'templates', column: 'name_ar', bad: '' },
  { table: 'templates', column: 'desc_en', bad: '' },
  { table: 'templates', column: 'desc_ar', bad: '' },
  { table: 'templates', column: 'category', bad: 'bad' },
  { table: 'templates', column: 'tags', bad: JSON.stringify(Array(9).fill('tag')) },
  { table: 'templates', column: 'preview_url', bad: 'http://example.com' },
  { table: 'templates', column: 'download_url', bad: 'https://example.com/file' },
  { table: 'templates', column: 'download_bytes', bad: 1.5 },
  { table: 'templates', column: 'license_spdx', bad: 'bad license' },
  { table: 'templates', column: 'place_templates_page', bad: 2 },
  { table: 'templates', column: 'place_home', bad: 2 },
  { table: 'templates', column: 'place_category', bad: 2 },
  { table: 'templates', column: 'place_search', bad: 2 },
  { table: 'templates', column: 'language', bad: 'bad' },
  { table: 'templates', column: 'show_from', bad: 'bad' },
  { table: 'templates', column: 'hide_after', bad: 'bad' },
  { table: 'templates', column: 'pinned', bad: 2 },
  { table: 'templates', column: 'sort_order', bad: 1.5 },
  { table: 'templates', column: 'published_rev', bad: 2 },
  { table: 'templates', column: 'hide_after', bad: now, also: { show_from: now } },

  { table: 'media', column: 'sha256', bad: 'g'.repeat(64) },
  { table: 'media', column: 'mime', bad: 'image/svg+xml' },
  { table: 'media', column: 'bytes', bad: 1.5 },
  { table: 'media', column: 'width', bad: 2561 },
  { table: 'media', column: 'height', bad: 0 },
  { table: 'media', column: 'data', bad: new Uint8Array([1, 2]) },
  { table: 'media', column: 'created_at', bad: 'bad' },

  { table: 'template_media', column: 'slot', bad: 'tablet' },

  { table: 'tool_tokens', column: 'id', bad: `tk_${'I'.repeat(26)}` },
  { table: 'tool_tokens', column: 'tool', bad: 'bad' },
  { table: 'tool_tokens', column: 'label', bad: '' },
  { table: 'tool_tokens', column: 'prefix', bad: 'bad prefix' },
  { table: 'tool_tokens', column: 'hash', bad: 'g'.repeat(64) },
  { table: 'tool_tokens', column: 'scope', bad: 'write' },
  { table: 'tool_tokens', column: 'enabled', bad: 2 },
  { table: 'tool_tokens', column: 'created_at', bad: 'bad' },
  { table: 'tool_tokens', column: 'expires_at', bad: 'bad' },
  { table: 'tool_tokens', column: 'last_used_at', bad: 'bad' },
  { table: 'tool_tokens', column: 'revoked_at', bad: 'bad' },
  { table: 'tool_tokens', column: 'expires_at', bad: now },

  { table: 'proposals', column: 'id', bad: `pr_${'I'.repeat(26)}` },
  { table: 'proposals', column: 'kind', bad: 'bad' },
  { table: 'proposals', column: 'target_id', bad: 'x' },
  { table: 'proposals', column: 'action', bad: 'bad' },
  { table: 'proposals', column: 'base_rev', bad: 1.5 },
  { table: 'proposals', column: 'payload', bad: '[]' },
  { table: 'proposals', column: 'reason', bad: 'x'.repeat(501) },
  { table: 'proposals', column: 'status', bad: 'bad' },
  { table: 'proposals', column: 'created_at', bad: 'bad' },
  { table: 'proposals', column: 'decided_at', bad: 'bad' },
  { table: 'proposals', column: 'target_id', bad: ids.skill, also: { action: 'create' } },

  { table: 'rate_limits', column: 'bucket', bad: '' },
  { table: 'rate_limits', column: 'window_start', bad: 1.5 },
  { table: 'rate_limits', column: 'count', bad: -1 },

  { table: 'audit_log', column: 'at', bad: 'bad' },
  { table: 'audit_log', column: 'actor', bad: 'admin' },
  { table: 'audit_log', column: 'action', bad: '' },
  { table: 'audit_log', column: 'kind', bad: 'x'.repeat(33) },
  { table: 'audit_log', column: 'target_id', bad: 'x'.repeat(65) },
  { table: 'audit_log', column: 'detail', bad: '[]' },
  { table: 'audit_log', column: 'ray', bad: 'x'.repeat(65) },

  { table: 'sync_runs', column: 'source', bad: 'bad' },
  { table: 'sync_runs', column: 'started_at', bad: 'bad' },
  { table: 'sync_runs', column: 'finished_at', bad: 'bad' },
  { table: 'sync_runs', column: 'status', bad: 'bad' },
  { table: 'sync_runs', column: 'found', bad: 1.5 },
  { table: 'sync_runs', column: 'added', bad: -1 },
  { table: 'sync_runs', column: 'updated', bad: 1.5 },
  { table: 'sync_runs', column: 'error_code', bad: '' },
  { table: 'sync_runs', column: 'finished_at', bad: now, also: { started_at: later } },

  { table: 'github_cache', column: 'key', bad: '' },
  { table: 'github_cache', column: 'etag', bad: 'x'.repeat(257) },
  { table: 'github_cache', column: 'body', bad: 'x'.repeat(300001) },
  { table: 'github_cache', column: 'http_status', bad: 99 },
  { table: 'github_cache', column: 'fetched_at', bad: 'bad' },
];

describe('migration 0001', () => {
  it('has the fixed hash, ASCII LF bytes and forward-only text', () => {
    expect(createHash('sha256').update(migration).digest('hex').toUpperCase())
      .toBe('BEFFAFC1991B1C0FE9D7C0A9071B53DA732A286C660D4EC879A19BCA8602DAFA');
    expect(migration).not.toContain('\r');
    expect(migration.endsWith('\n')).toBe(true);
    expect(migration.endsWith('\n\n')).toBe(false);
    expect(Buffer.from(migration, 'ascii').toString('ascii')).toBe(migration);
    expect(migration).not.toMatch(/\b(?:BEGIN|COMMIT|PRAGMA|DROP)\b|IF NOT EXISTS/i);
  });

  it('applies once, rejects a second apply and seeds exact settings', () => {
    const test = openTestD1();
    applyMigrations(test.db);
    expect(() => applyMigrations(test.db)).toThrow();
    const rows = test.db.prepare('SELECT key, value, updated_at FROM settings ORDER BY key').all().results;
    expect(rows).toEqual([
      { key: 'ai.drafting', value: 'workers_ai', updated_at: '1970-01-01T00:00:00Z' },
      { key: 'skills.auto_publish', value: '0', updated_at: '1970-01-01T00:00:00Z' },
      { key: 'templates.auto_publish', value: '0', updated_at: '1970-01-01T00:00:00Z' },
      { key: 'youtube.auto_publish', value: '0', updated_at: '1970-01-01T00:00:00Z' },
      { key: 'youtube.reapprove_on_edit', value: '0', updated_at: '1970-01-01T00:00:00Z' },
    ]);
    test.close();
  });

  it('has one bad-row case for every CHECK clause', () => {
    expect((migration.match(/CHECK\(/g) ?? [])).toHaveLength(138);
    expect(checkCases).toHaveLength(138);
  });

  it.each(checkCases)('$table.$column rejects its CHECK violation without adding a row', ({ table, column, bad, also }) => {
    const test = openTestD1();
    applyMigrations(test.db);
    dependencies(test.db, table);
    const before = test.db.prepare(`SELECT count(*) AS count FROM ${table}`).first<{ count: number }>()?.count;
    const row = { ...bases[table], ...also, [column]: bad };
    expect(() => insert(test.db, table, row)).toThrow(/CHECK constraint failed/);
    const after = test.db.prepare(`SELECT count(*) AS count FROM ${table}`).first<{ count: number }>()?.count;
    expect(after).toBe(before);
    test.close();
  });

  it('accepts required integer, size, Unicode and timestamp boundaries', () => {
    const test = openTestD1();
    applyMigrations(test.db);
    insert(test.db, 'prompts', bases.prompts);
    insert(test.db, 'skills', { ...bases.skills, sort_order: 0, display_name: '\u0627'.repeat(80) });
    insert(test.db, 'templates', {
      ...bases.templates, id: ids.template2, slug: 'boundary', sort_order: 9999, download_bytes: 2147483648,
      name_ar: '\u0627'.repeat(80),
    });
    insert(test.db, 'media', { ...bases.media, sha256: 'd'.repeat(64), bytes: 409600, data: new Uint8Array(409600), width: 2560 });
    expect(() => insert(test.db, 'templates', { ...bases.templates, id: `tp_${'G'.repeat(26)}`, slug: 'too-large', sort_order: 10000 }))
      .toThrow(/CHECK constraint failed/);
    expect(() => insert(test.db, 'templates', { ...bases.templates, id: `tp_${'H'.repeat(26)}`, slug: 'fraction', sort_order: 1.5 }))
      .toThrow(/CHECK constraint failed/);
    expect(() => insert(test.db, 'templates', { ...bases.templates, id: `tp_${'J'.repeat(26)}`, slug: 'bytes', download_bytes: 2147483649 }))
      .toThrow(/CHECK constraint failed/);
    expect(() => insert(test.db, 'media', { ...bases.media, sha256: 'e'.repeat(64), width: 2561 }))
      .toThrow(/CHECK constraint failed/);
    expect(() => insert(test.db, 'media', { ...bases.media, sha256: 'f'.repeat(64), bytes: 409601, data: new Uint8Array(409601) }))
      .toThrow(/CHECK constraint failed/);
    expect(() => insert(test.db, 'templates', { ...bases.templates, id: `tp_${'K'.repeat(26)}`, slug: 'arabic', name_ar: '\u0627'.repeat(81) }))
      .toThrow(/CHECK constraint failed/);
    expect(() => insert(test.db, 'prompts', { ...bases.prompts, video_id: 'Lbcdefghijk', title: 'x'.repeat(201) }))
      .toThrow(/CHECK constraint failed/);
    test.close();
  });

  it('pins prompt/template enums and every approved SPDX value', () => {
    const test = openTestD1();
    applyMigrations(test.db);
    PROMPT_CATEGORIES.forEach((category, index) => insert(test.db, 'prompts', {
      ...bases.prompts, video_id: `A${String(index).padStart(10, '0')}`, category, category_override: category,
    }));
    TEMPLATE_CATEGORIES.forEach((category, index) => insert(test.db, 'templates', {
      ...bases.templates, id: `tp_${String(index).padStart(26, 'A')}`, slug: `template-${index}`, category,
    }));
    const licenses = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MPL-2.0', 'GPL-3.0',
      'CC-BY-4.0', 'CC0-1.0', 'Unlicense', 'Proprietary-free-use'];
    for (const license of licenses) expect(validateSpdx(license)).toEqual({ ok: true, value: license });
    expect(() => insert(test.db, 'prompts', { ...bases.prompts, video_id: 'B0000000000', category: 'outside' }))
      .toThrow(/CHECK constraint failed/);
    expect(() => insert(test.db, 'templates', { ...bases.templates, id: `tp_${'M'.repeat(26)}`, slug: 'outside', category: 'outside' }))
      .toThrow(/CHECK constraint failed/);
    test.close();
  });

  it.each([
    ['slug reuse', 'templates', { ...bases.templates }, { ...bases.templates, id: ids.template2 }],
    ['repository case', 'skills', { ...bases.skills }, { ...bases.skills, id: ids.skill2, repoOwner: undefined, repo_owner: 'foo', repo_name: 'bar', repo_id: 2 }],
    ['route collision', 'skills', { ...bases.skills, repo_owner: 'a-b', repo_name: 'c', repo_id: 3 }, { ...bases.skills, id: ids.skill2, repo_owner: 'a', repo_name: 'b-c', repo_id: 4 }],
    ['repo id', 'skills', { ...bases.skills, repo_id: 5 }, { ...bases.skills, id: ids.skill2, repo_owner: 'Other', repo_name: 'Repo', repo_id: 5 }],
  ])('%s is unique only while the first row is live', (_name, table, first, second) => {
    const test = openTestD1();
    applyMigrations(test.db);
    const cleanFirst = Object.fromEntries(Object.entries(first).filter(([, entry]) => entry !== undefined));
    const cleanSecond = Object.fromEntries(Object.entries(second).filter(([, entry]) => entry !== undefined));
    insert(test.db, table, cleanFirst);
    expect(() => insert(test.db, table, cleanSecond)).toThrow(/UNIQUE constraint failed/);
    const key = table === 'skills' ? 'id' : 'id';
    test.db.prepare(`UPDATE ${table} SET deleted_at = ? WHERE ${key} = ?`).bind(now, cleanFirst.id as string).run();
    expect(() => insert(test.db, table, cleanSecond)).not.toThrow();
    test.close();
  });

  it('enforces primary, unique and foreign keys', () => {
    const test = openTestD1();
    applyMigrations(test.db);
    insert(test.db, 'tool_tokens', bases.tool_tokens);
    expect(() => insert(test.db, 'tool_tokens', bases.tool_tokens)).toThrow(/UNIQUE constraint failed/);
    expect(() => insert(test.db, 'tool_tokens', { ...bases.tool_tokens, id: `tk_${'G'.repeat(26)}` }))
      .toThrow(/UNIQUE constraint failed/);
    expect(() => insert(test.db, 'template_media', bases.template_media)).toThrow(/FOREIGN KEY constraint failed/);
    expect(() => insert(test.db, 'proposals', { ...bases.proposals, token_id: `tk_${'H'.repeat(26)}` }))
      .toThrow(/FOREIGN KEY constraint failed/);
    test.close();
  });

  it('rejects null for every NOT NULL column without a default', () => {
    const blocks = [...migration.matchAll(/CREATE TABLE ([a-z_]+)\((.*?)(?=\nCREATE (?:TABLE|INDEX|UNIQUE INDEX)|$)/gs)];
    const required = blocks.flatMap((match) => match[2].split('\n').flatMap((line) => {
      const column = /^\s+([a-z_]+)\s+.*\bNOT NULL\b(?!.*\bDEFAULT\b)/.exec(line);
      return column === null ? [] : [{ table: match[1], column: column[1] }];
    }));
    expect(required.length).toBeGreaterThan(0);
    for (const { table, column } of required) {
      const test = openTestD1();
      applyMigrations(test.db);
      dependencies(test.db, table);
      expect(() => insert(test.db, table, { ...bases[table], [column]: null }), `${table}.${column}`)
        .toThrow(/NOT NULL constraint failed/);
      test.close();
    }
  });
});

describe('node:sqlite D1 adapter', () => {
  it.each([true, undefined, 1n, {}, Number.NaN, Number.POSITIVE_INFINITY])('rejects unsupported bind value %s', (bad) => {
    const test = openTestD1();
    expect(() => test.db.prepare('SELECT ? AS value').bind(bad as never)).toThrow(TypeError);
    test.close();
  });

  it('returns null, reports changes and rolls back a failed batch', async () => {
    const test = openTestD1();
    test.db.exec('CREATE TABLE sample(id INTEGER PRIMARY KEY, value TEXT UNIQUE)');
    expect(test.db.prepare('SELECT * FROM sample').first()).toBeNull();
    expect(test.db.prepare('INSERT INTO sample(value) VALUES(?)').bind('one').run().meta.changes).toBe(1);
    const statements = [
      test.db.prepare('INSERT INTO sample(value) VALUES(?)').bind('two'),
      test.db.prepare('INSERT INTO sample(value) VALUES(?)').bind('one'),
    ];
    await expect(Promise.resolve().then(() => test.db.batch(statements))).rejects.toThrow(/UNIQUE constraint failed/);
    expect(test.db.prepare('SELECT count(*) AS count FROM sample').first()).toEqual({ count: 1 });
    test.close();
  });

  it('returns BLOB columns as number arrays', () => {
    const test = openTestD1();
    test.db.exec('CREATE TABLE blobs(data BLOB)');
    test.db.prepare('INSERT INTO blobs(data) VALUES(?)').bind(new Uint8Array([1, 2, 3])).run();
    expect(test.db.prepare('SELECT data FROM blobs').first()).toEqual({ data: [1, 2, 3] });
    test.close();
  });
});

const unwrap = <T>(result: { ok: true; value: T } | { ok: false }): T => {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error('expected success');
  return result.value;
};

const fullSkill = (id = ids.skill) => ({
  id, repoOwner: id === ids.skill ? 'Foo' : 'Other', repoName: id === ids.skill ? 'Bar' : 'Repo',
  displayName: 'Full skill', descriptionEn: 'English description', descriptionAr: '\u0648\u0635\u0641',
  category: 'other', tags: ['tool'], licenseSpdx: 'MIT', stars: 10, forks: 2, pushedAt: now,
  archived: false, isFork: false, homepageUrl: 'https://example.com/', installCommand: 'npm install example',
  placeSkillsPage: true, placeHome: true, language: 'en_ar' as const, pinned: true, sortOrder: 2,
  repoId: id === ids.skill ? 100 : 101, factsStatus: 'ok' as const, factsFetchedAt: now, needsCheck: [],
});

const fullTemplate = (id = ids.template, kind: 'own' | 'curated' = 'own') => ({
  id, slug: id === ids.template ? 'full-template' : 'curated-template', kind,
  nameEn: 'Template', nameAr: '\u0642\u0627\u0644\u0628', descEn: 'English description', descAr: '\u0648\u0635\u0641',
  category: 'landing' as const, tags: ['landing'], previewUrl: 'https://example.com/preview',
  downloadUrl: kind === 'own'
    ? 'https://github.com/muataz94/cue-templates/releases/download/v1/template.zip'
    : 'https://github.com/example/template',
  downloadBytes: kind === 'own' ? 123 : null, licenseSpdx: 'MIT', placeTemplatesPage: true, placeHome: true,
  placeCategory: true, placeSearch: true, language: 'en_ar' as const, showFrom: null, hideAfter: null,
  pinned: true, sortOrder: 3, needsCheck: [],
});

const setup = () => {
  const test = openTestD1();
  applyMigrations(test.db);
  return test;
};

const approveSkill = async (db: ReturnType<typeof openTestD1>['db'], id = ids.skill) => {
  let row = unwrap(await createSkill(db, fullSkill(id), 'owner', now));
  row = unwrap(await transition(db, 'skill', id, { to: 'pending_review', rev: row.rev, actor: 'owner' }, later)) as typeof row;
  row = unwrap(await transition(db, 'skill', id, { to: 'approved', rev: row.rev, actor: 'owner' }, '2026-11-28T12:00:00Z')) as typeof row;
  return row;
};

const addMedia = async (db: ReturnType<typeof openTestD1>['db'], fill: string, byte: number) =>
  unwrap(await putMedia(db, {
    sha256: fill.repeat(64), mime: 'image/png', bytes: 1, width: 100, height: 80, data: new Uint8Array([byte]),
  }, now));

const approveTemplate = async (
  db: ReturnType<typeof openTestD1>['db'],
  id = ids.template,
  kind: 'own' | 'curated' = 'own',
) => {
  let row = unwrap(await createTemplate(db, fullTemplate(id, kind), 'owner', now));
  const desktop = await addMedia(db, id === ids.template ? '1' : '2', id === ids.template ? 1 : 2);
  row = unwrap(await setTemplateMedia(db, id, row.rev, 'desktop', desktop.sha256, later));
  row = unwrap(await transition(db, 'template', id, { to: 'pending_review', rev: row.rev, actor: 'owner' }, '2026-11-28T12:00:00Z')) as typeof row;
  row = unwrap(await transition(db, 'template', id, { to: 'approved', rev: row.rev, actor: 'owner' }, '2026-11-28T13:00:00Z')) as typeof row;
  return row;
};

describe('repository CRUD and validation', () => {
  it('preserves nullable skill descriptions from D1 rows', async () => {
    const test = setup();
    insert(test.db, 'skills', bases.skills);
    expect(unwrap(await getSkill(test.db, ids.skill)).descriptionEn).toBeNull();
    test.close();
  });

  it('gets and sets only allowlisted settings', async () => {
    const test = setup();
    expect(unwrap(await getSettings(test.db))).toEqual({
      youtubeAutoPublish: false, skillsAutoPublish: false, templatesAutoPublish: false,
      youtubeReapproveOnEdit: false, aiDrafting: 'workers_ai',
    });
    expect(unwrap(await setSetting(test.db, 'youtube.auto_publish', '1', now)).youtubeAutoPublish).toBe(true);
    expect(await setSetting(test.db, 'bad', '1', now)).toEqual({ ok: false, code: 'validation_failed', field: 'key' });
    expect(await setSetting(test.db, 'youtube.auto_publish', 'yes', now))
      .toEqual({ ok: false, code: 'validation_failed', field: 'value' });
    test.close();
  });

  it('creates, reads, lists and updates all three entity kinds', async () => {
    const test = setup();
    const prompt = unwrap(await createPrompt(test.db, {
      videoId: 'Abcdefghijk', title: 'Prompt title', hasPrompt: true, promptSha256: 'a'.repeat(64),
      category: 'ugc', publishedAt: '2026-11-26T13:00:49+00:00',
    }, now));
    expect(prompt.rev).toBe(1);
    expect(unwrap(await updatePrompt(test.db, prompt.videoId, 1, { categoryOverride: 'product' }, later)))
      .toMatchObject({ categoryOverride: 'product', rev: 2 });
    const skill = unwrap(await createSkill(test.db, fullSkill(), 'owner', now));
    expect(unwrap(await updateSkill(test.db, skill.id, 1, { displayName: 'Changed' }, later)))
      .toMatchObject({ displayName: 'Changed', rev: 2 });
    const template = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    expect(unwrap(await updateTemplate(test.db, template.id, 1, { nameEn: 'Changed template' }, later)))
      .toMatchObject({ nameEn: 'Changed template', rev: 2 });
    expect(unwrap(await listPrompts(test.db))).toHaveLength(1);
    expect(unwrap(await listSkills(test.db))).toHaveLength(1);
    expect(unwrap(await listTemplates(test.db))).toHaveLength(1);
    test.close();
  });

  it('stores 13a-cleaned text and rejects hostile names and URLs', async () => {
    const test = setup();
    const cleaned = unwrap(await createSkill(test.db, { ...fullSkill(), displayName: `Safe\u202E` }, 'owner', now));
    expect(cleaned.displayName).toBe('Safe');
    expect(await createSkill(test.db, { ...fullSkill(ids.skill2), displayName: '<b>x</b>' }, 'owner', now))
      .toEqual({ ok: false, code: 'validation_failed', field: 'displayName' });
    expect(await createSkill(test.db, { ...fullSkill(ids.skill2), homepageUrl: 'http://example.com' }, 'owner', now))
      .toEqual({ ok: false, code: 'validation_failed', field: 'homepageUrl' });
    expect(await createTemplate(test.db, {
      ...fullTemplate(ids.template2), downloadUrl: 'https://github.com/example/repo/releases/download/v1/file.zip',
    }, 'owner', now)).toEqual({ ok: false, code: 'validation_failed', field: 'downloadUrl' });
    const curated = unwrap(await createTemplate(test.db, fullTemplate(ids.template2, 'curated'), 'owner', now));
    expect(await updateTemplate(test.db, curated.id, curated.rev, { kind: 'own' }, later))
      .toEqual({ ok: false, code: 'validation_failed', field: 'downloadUrl' });
    test.close();
  });

  it('rejects every forbidden update key without changing rows or echoing input', async () => {
    const test = setup();
    const skill = unwrap(await createSkill(test.db, fullSkill(), 'owner', now));
    const template = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    const prompt = unwrap(await createPrompt(test.db, {
      videoId: 'Abcdefghijk', title: 'Prompt', hasPrompt: true, promptSha256: 'a'.repeat(64),
      category: 'ugc', publishedAt: '2026-11-26T13:00:49+00:00',
    }, now));
    const forbidden = ['id', 'status', 'rev', 'publishedRev', 'createdBy', 'deletedAt', 'factsStatus', '__proto__', 'constructor'];
    for (const key of forbidden) {
      const fields = Object.create(null) as Record<string, unknown>;
      Object.defineProperty(fields, key, { value: 'ZZHOSTILEZZ', enumerable: true });
      expect(await updateSkill(test.db, skill.id, skill.rev, fields, later)).toEqual({ ok: false, code: 'validation_failed' });
      expect(await updateTemplate(test.db, template.id, template.rev, fields, later)).toEqual({ ok: false, code: 'validation_failed' });
      expect(`${JSON.stringify(await updatePrompt(test.db, prompt.videoId, prompt.rev, fields, later))}`).not.toContain('ZZHOSTILEZZ');
    }
    expect(unwrap(await getSkill(test.db, skill.id))).toEqual(skill);
    expect(unwrap(await getTemplate(test.db, template.id))).toEqual(template);
    test.close();
  });

  it('orders and paginates lists with exclusive cursors and bounded limits', async () => {
    const test = setup();
    const first = unwrap(await createSkill(test.db, fullSkill(), 'owner', now));
    const second = unwrap(await createSkill(test.db, fullSkill(ids.skill2), 'owner', later));
    expect(unwrap(await listSkills(test.db, { limit: 1 }))).toEqual([second]);
    expect(unwrap(await listSkills(test.db, { after: { updatedAt: second.updatedAt, id: second.id } }))).toEqual([first]);
    expect(await listSkills(test.db, { limit: 0 })).toEqual({ ok: false, code: 'validation_failed', field: 'limit' });
    test.close();
  });
});

describe('revision, deletion and transition rules', () => {
  it('returns conflicts for stale update, transition, delete and media writes', async () => {
    const test = setup();
    const skill = unwrap(await createSkill(test.db, fullSkill(), 'owner', now));
    const updated = unwrap(await updateSkill(test.db, skill.id, 1, { displayName: 'New' }, later));
    expect(await updateSkill(test.db, skill.id, 1, { displayName: 'Stale' }, later))
      .toEqual({ ok: false, code: 'conflict', currentRev: 2 });
    expect(await transition(test.db, 'skill', skill.id, { to: 'pending_review', rev: 1, actor: 'owner' }, later))
      .toEqual({ ok: false, code: 'conflict', currentRev: 2 });
    expect(await deleteSkill(test.db, skill.id, 1, later)).toEqual({ ok: false, code: 'conflict', currentRev: 2 });
    const template = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    const media = await addMedia(test.db, '3', 3);
    expect(await setTemplateMedia(test.db, template.id, 2, 'desktop', media.sha256, later))
      .toEqual({ ok: false, code: 'conflict', currentRev: 1 });
    expect(updated.rev).toBe(2);
    test.close();
  });

  it('soft deletes rows, keeps them in SQL and excludes every later operation', async () => {
    const test = setup();
    const skill = unwrap(await createSkill(test.db, fullSkill(), 'owner', now));
    expect(unwrap(await deleteSkill(test.db, skill.id, skill.rev, later))).toEqual({ rev: 2 });
    expect(await getSkill(test.db, skill.id)).toEqual({ ok: false, code: 'not_found' });
    expect(unwrap(await listSkills(test.db))).toEqual([]);
    expect(test.db.prepare('SELECT deleted_at, rev FROM skills WHERE id = ?').bind(skill.id).first())
      .toEqual({ deleted_at: later, rev: 2 });
    expect(await updateSkill(test.db, skill.id, 2, { displayName: 'No' }, later)).toEqual({ ok: false, code: 'not_found' });
    expect(await transition(test.db, 'skill', skill.id, { to: 'pending_review', rev: 2, actor: 'owner' }, later))
      .toEqual({ ok: false, code: 'not_found' });
    expect(await deleteSkill(test.db, skill.id, 2, later)).toEqual({ ok: false, code: 'not_found' });
    const template = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    unwrap(await deleteTemplate(test.db, template.id, template.rev, later));
    expect(await updateTemplate(test.db, template.id, 2, { nameEn: 'No' }, later)).toEqual({ ok: false, code: 'not_found' });
    expect(await setTemplateMedia(test.db, template.id, 2, 'desktop', null, later)).toEqual({ ok: false, code: 'not_found' });
    expect(await transition(test.db, 'template', template.id, { to: 'pending_review', rev: 2, actor: 'owner' }, later))
      .toEqual({ ok: false, code: 'not_found' });
    test.close();
  });

  it('publishes without incrementing rev and moves edited published rows to approved', async () => {
    const test = setup();
    let skill = await approveSkill(test.db);
    const approvedRev = skill.rev;
    skill = unwrap(await transition(test.db, 'skill', skill.id, { to: 'published', rev: skill.rev, actor: 'system' }, later)) as typeof skill;
    expect(skill).toMatchObject({ status: 'published', rev: approvedRev, publishedRev: approvedRev });
    skill = unwrap(await updateSkill(test.db, skill.id, skill.rev, { displayName: 'Edited live' }, '2026-11-28T14:00:00Z'));
    expect(skill).toMatchObject({ status: 'approved', rev: approvedRev + 1 });
    skill = unwrap(await transition(test.db, 'skill', skill.id, { to: 'hidden', rev: skill.rev, actor: 'owner' }, '2026-11-28T15:00:00Z')) as typeof skill;
    const hidden = unwrap(await updateSkill(test.db, skill.id, skill.rev, { displayName: 'Edited hidden' }, '2026-11-28T16:00:00Z'));
    expect(hidden.status).toBe('hidden');
    test.close();
  });
});

describe('approval guards and export alignment', () => {
  it('returns exact kind-guard fields for incomplete rows', async () => {
    const test = setup();
    let prompt = unwrap(await createPrompt(test.db, {
      videoId: 'Abcdefghijk', title: 'No prompt', hasPrompt: false, promptSha256: null,
      category: 'ugc', publishedAt: '2026-11-26T13:00:49+00:00',
    }, now));
    prompt = unwrap(await transition(test.db, 'prompt', prompt.videoId, { to: 'pending_review', rev: 1, actor: 'owner' }, later)) as typeof prompt;
    expect(await transition(test.db, 'prompt', prompt.videoId, { to: 'approved', rev: prompt.rev, actor: 'owner' }, later))
      .toEqual({ ok: false, code: 'guard_failed', field: 'hasPrompt' });
    let skill = unwrap(await createSkill(test.db, { ...fullSkill(), factsStatus: 'pending' }, 'owner', now));
    skill = unwrap(await transition(test.db, 'skill', skill.id, { to: 'pending_review', rev: 1, actor: 'owner' }, later)) as typeof skill;
    expect(await transition(test.db, 'skill', skill.id, { to: 'approved', rev: skill.rev, actor: 'owner' }, later))
      .toEqual({ ok: false, code: 'guard_failed', field: 'factsStatus' });
    let template = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    template = unwrap(await transition(test.db, 'template', template.id, { to: 'pending_review', rev: 1, actor: 'owner' }, later)) as typeof template;
    expect(await transition(test.db, 'template', template.id, { to: 'approved', rev: template.rev, actor: 'owner' }, later))
      .toEqual({ ok: false, code: 'guard_failed', field: 'media.desktop' });
    test.close();
  });

  it('guards incomplete template export fields and leaves approved edits unchanged', async () => {
    const test = setup();
    const approved = await approveTemplate(test.db);
    const before = unwrap(await getTemplate(test.db, approved.id));
    expect(await updateTemplate(test.db, approved.id, approved.rev, { previewUrl: null }, later))
      .toEqual({ ok: false, code: 'guard_failed', field: 'templates[0].previewUrl' });
    expect(unwrap(await getTemplate(test.db, approved.id))).toEqual(before);
    test.close();
  });

  it.each([
    ['preview URL', { previewUrl: null }, 'templates[0].previewUrl'],
    ['placements', { placeTemplatesPage: false, placeHome: false, placeCategory: false, placeSearch: false }, 'templates[0].placeTemplatesPage'],
    ['language text', { nameAr: null }, 'templates[0].language'],
    ['release bytes', { downloadBytes: null }, 'templates[0].downloadBytes'],
  ])('rejects an incomplete %s at approval', async (_name, fields, field) => {
    const test = setup();
    let row = unwrap(await createTemplate(test.db, { ...fullTemplate(), ...fields }, 'owner', now));
    const media = await addMedia(test.db, '4', 4);
    row = unwrap(await setTemplateMedia(test.db, row.id, row.rev, 'desktop', media.sha256, later));
    row = unwrap(await transition(test.db, 'template', row.id, { to: 'pending_review', rev: row.rev, actor: 'owner' }, '2026-11-28T12:00:00Z')) as typeof row;
    expect(await transition(test.db, 'template', row.id, { to: 'approved', rev: row.rev, actor: 'owner' }, '2026-11-28T13:00:00Z'))
      .toEqual({ ok: false, code: 'guard_failed', field });
    test.close();
  });

  it('approves complete rows, copies prompt hash and maps losslessly to Task 13b', async () => {
    const test = setup();
    let prompt = unwrap(await createPrompt(test.db, {
      videoId: 'Abcdefghijk', title: 'Prompt', hasPrompt: true, promptSha256: 'a'.repeat(64),
      category: 'ugc', publishedAt: '2026-11-26T13:00:49+00:00',
    }, now));
    prompt = unwrap(await updatePrompt(test.db, prompt.videoId, prompt.rev, { categoryOverride: 'product' }, later));
    prompt = unwrap(await transition(test.db, 'prompt', prompt.videoId, { to: 'pending_review', rev: prompt.rev, actor: 'owner' }, '2026-11-28T12:00:00Z')) as typeof prompt;
    prompt = unwrap(await transition(test.db, 'prompt', prompt.videoId, { to: 'approved', rev: prompt.rev, actor: 'owner' }, '2026-11-28T13:00:00Z')) as typeof prompt;
    expect(prompt.approvedSha256).toBe(prompt.promptSha256);
    const skill = await approveSkill(test.db);
    let own = await approveTemplate(test.db);
    const phone = await addMedia(test.db, '5', 5);
    own = unwrap(await setTemplateMedia(test.db, own.id, own.rev, 'phone', phone.sha256, '2026-11-28T14:00:00Z'));
    const curated = await approveTemplate(test.db, ids.template2, 'curated');
    const ownMedia = unwrap(await getTemplateMedia(test.db, own.id));
    const curatedMedia = unwrap(await getTemplateMedia(test.db, curated.id));
    const settings = unwrap(await getSettings(test.db));
    const site = {
      version: 1 as const,
      youtube: { autoPublish: settings.youtubeAutoPublish },
      prompts: [toCpPrompt(prompt)], skills: [toCpSkill(skill)],
      templates: [toCpTemplate(own, ownMedia), toCpTemplate(curated, curatedMedia)],
    };
    const text = serializeCpSite(site);
    const parsed = parseCpSite(text);
    expect(parsed).toEqual(site);
    expect(Object.keys(parsed.skills[0])).toEqual(Object.keys(JSON.parse(text).skills[0]));
    expect(Object.keys(parsed.templates[0])).toEqual(Object.keys(JSON.parse(text).templates[0]));
    expect(parsed.skills[0].descriptionEn).toBe(skill.descriptionEn);
    expect(parsed.templates[0].downloadBytes).toBe(own.downloadBytes);
    expect(parsed.templates.find((entry) => entry.id === own.id)?.media.phone?.file).toBe(`${phone.sha256}.png`);
    expect(parsed.templates.find((entry) => entry.id === curated.id)?.media.phone).toBeNull();
    test.close();
  });
});

const sourceProblems = (dbText: string, stateText: string): string[] => {
  const problems: string[] = [];
  if ((dbText.match(/^import\b/gm) ?? []).length !== 3) problems.push('db-import-count');
  const paths = [...dbText.matchAll(/from ['"]([^'"]+)['"]/g)].map((match) => match[1]);
  if (JSON.stringify(paths) !== JSON.stringify(['./state', '../../src/lib/cp/validate', '../../src/lib/cp/site-data'])) {
    problems.push('db-import-path');
  }
  if ((stateText.match(/^import\b/gm) ?? []).length !== 0) problems.push('state-import');
  const banned = /node:|\bprocess\b|\bBuffer\b|\bfetch\b|Date\.now|new Date\(\s*\)|Math\.random|\bcrypto\b|\brequire\s*\(|\bimport\s*\(|\beval\s*\(|new Function/;
  if (banned.test(dbText) || banned.test(stateText)) problems.push('banned-api');
  const sqlBlock = /const SQL = \{([\s\S]*?)\n\} as const;/.exec(dbText)?.[1] ?? '';
  if (/[`${}]|\+/.test(sqlBlock)) problems.push('dynamic-sql');
  const prepares = [...dbText.matchAll(/\.prepare\(([^)]+)\)/g)].map((match) => match[1]);
  if (prepares.some((argument) => !/^SQL\.[A-Za-z]+$/.test(argument))) problems.push('prepare-argument');
  const revisionUpdates = ['promptUpdate', 'skillUpdate', 'skillDelete', 'templateUpdate', 'templateDelete'];
  if (revisionUpdates.some((name) => !new RegExp(`${name}: '[^\\n]* AND rev = \\?`).test(dbText))) {
    problems.push('revision-predicate');
  }
  return problems;
};

describe('Task 13c source guards', () => {
  it('pins imports, Worker-safe APIs and static prepared SQL', () => {
    expect(sourceProblems(dbSource, stateSource)).toEqual([]);
  });

  it('contains no counters or banned popularity copy', () => {
    const all = [migration, dbSource, stateSource, readFileSync(fileURLToPath(new URL('../../tests/helpers/d1-sqlite.ts', import.meta.url)), 'utf8')].join('\n');
    expect(all).not.toMatch(/most (?:used|copied)/i);
    const columns = [...migration.matchAll(/^\s+([a-z_]+)\s+/gm)].map((match) => match[1]);
    expect(columns.filter((column) => /views|copies|uses/i.test(column))).toEqual([]);
    expect(columns.filter((column) => /count/i.test(column))).toEqual(['count']);
  });

  it('keeps every new source ASCII-only', () => {
    const paths = [
      '../migrations/0001_init.sql', '../src/db.ts', '../src/state.ts', '../../tests/helpers/d1-sqlite.ts',
      './db.test.ts', './state.test.ts',
    ];
    for (const path of paths) {
      const text = readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
      expect(text, path).toMatch(/^[\x00-\x7F]*$/);
    }
  });

  it('detects scratch import and SQL violations', () => {
    expect(sourceProblems(`${dbSource}\nimport 'node:fs';`, stateSource)).toContain('db-import-count');
    expect(sourceProblems(dbSource.replace('SQL.settings)', "'SELECT 1')"), stateSource)).toContain('prepare-argument');
    expect(sourceProblems(dbSource.replace("settings: 'SELECT", 'settings: `SELECT'), stateSource)).toContain('dynamic-sql');
  });
});

describe('D1 repository', () => {
  it('loads the node:sqlite adapter before the repository exists', () => {
    const test = openTestD1();
    expect(test.db.prepare('SELECT 1 AS value').first()).toEqual({ value: 1 });
    test.close();
  });

  it('pins the public repository surface', () => {
    expect([
      createPrompt, createSkill, createTemplate, deleteSkill, deleteTemplate, getPrompt, getSettings, getSkill,
      getTemplate, getTemplateMedia, listPrompts, listSkills, listTemplates, putMedia, setSetting, setTemplateMedia,
      toCpPrompt, toCpSkill, toCpTemplate, transition, updatePrompt, updateSkill, updateTemplate,
    ]).toHaveLength(23);
  });
});

describe('audit additions (PR #26)', () => {
  it('leaves template media unchanged when a media write loses the rev race', async () => {
    const test = setup();
    const row = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    const a = await addMedia(test.db, '6', 6);
    const b = await addMedia(test.db, '7', 7);
    const results = await Promise.all([
      setTemplateMedia(test.db, row.id, row.rev, 'desktop', a.sha256, later),
      setTemplateMedia(test.db, row.id, row.rev, 'desktop', b.sha256, later),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toEqual([{ ok: false, code: 'conflict', currentRev: row.rev + 1 }]);
    expect(unwrap(await getTemplateMedia(test.db, row.id)).desktop?.sha256).toBe(results[0].ok ? a.sha256 : b.sha256);
    expect(unwrap(await getTemplate(test.db, row.id)).rev).toBe(row.rev + 1);
    test.close();
  });

  it('adds exactly 1 to rev on every media slot write', async () => {
    const test = setup();
    const row = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    const media = await addMedia(test.db, '8', 8);
    const set = unwrap(await setTemplateMedia(test.db, row.id, row.rev, 'desktop', media.sha256, later));
    expect(set.rev).toBe(row.rev + 1);
    expect(unwrap(await getTemplate(test.db, row.id)).rev).toBe(row.rev + 1);
    const cleared = unwrap(await setTemplateMedia(test.db, row.id, set.rev, 'desktop', null, later));
    expect(cleared.rev).toBe(set.rev + 1);
    expect(unwrap(await getTemplateMedia(test.db, row.id)).desktop).toBeNull();
    test.close();
  });

  it('keeps putMedia idempotent for the same bytes and rejects other bytes under the same hash', async () => {
    const test = setup();
    const first = await addMedia(test.db, '9', 9);
    expect(await putMedia(test.db, { sha256: first.sha256, mime: 'image/png', bytes: 1, width: 100, height: 80, data: [9] }, later))
      .toEqual({ ok: true, value: first });
    expect(await putMedia(test.db, { sha256: first.sha256, mime: 'image/png', bytes: 1, width: 100, height: 80, data: new Uint8Array([8]) }, later))
      .toEqual({ ok: false, code: 'validation_failed', field: 'sha256' });
    test.close();
  });

  it('guards approved skill edits, re-guards hidden to approved and moves edited published prompts to approved', async () => {
    const test = setup();
    const skill = await approveSkill(test.db);
    const before = unwrap(await getSkill(test.db, skill.id));
    expect(await updateSkill(test.db, skill.id, skill.rev, { descriptionAr: null }, later))
      .toMatchObject({ ok: false, code: 'guard_failed' });
    expect(unwrap(await getSkill(test.db, skill.id))).toEqual(before);
    const hidden = unwrap(await transition(test.db, 'skill', skill.id, { to: 'hidden', rev: skill.rev, actor: 'owner' }, later));
    const broken = unwrap(await updateSkill(test.db, skill.id, hidden.rev, { descriptionAr: null }, later));
    expect(broken.status).toBe('hidden');
    expect(await transition(test.db, 'skill', skill.id, { to: 'approved', rev: broken.rev, actor: 'owner' }, later))
      .toMatchObject({ ok: false, code: 'guard_failed' });
    let prompt = unwrap(await createPrompt(test.db, {
      videoId: 'Abcdefghijk', title: 'P', hasPrompt: true, promptSha256: 'a'.repeat(64),
      category: 'ugc', publishedAt: '2026-11-26T13:00:49+00:00',
    }, now));
    for (const [to, actor] of [['pending_review', 'owner'], ['approved', 'owner'], ['published', 'system']] as const) {
      prompt = unwrap(await transition(test.db, 'prompt', prompt.videoId, { to, rev: prompt.rev, actor }, later)) as typeof prompt;
    }
    expect(unwrap(await updatePrompt(test.db, prompt.videoId, prompt.rev, { categoryOverride: null }, later)))
      .toMatchObject({ status: 'approved', rev: prompt.rev + 1 });
    test.close();
  });

  it('guards media changes on approved templates and filters lists by status and deletion', async () => {
    const test = setup();
    const row = await approveTemplate(test.db);
    expect(await setTemplateMedia(test.db, row.id, row.rev, 'desktop', null, later))
      .toEqual({ ok: false, code: 'guard_failed', field: 'media.desktop' });
    expect(unwrap(await getTemplateMedia(test.db, row.id)).desktop).not.toBeNull();
    expect(unwrap(await listTemplates(test.db, { status: 'approved' }))).toHaveLength(1);
    expect(unwrap(await listTemplates(test.db, { status: 'draft' }))).toEqual([]);
    unwrap(await deleteTemplate(test.db, row.id, row.rev, later));
    expect(unwrap(await listTemplates(test.db))).toEqual([]);
    test.close();
  });

  it('maps null descriptions and jpeg/webp media without a lossy step', async () => {
    const test = setup();
    const skill = unwrap(await createSkill(test.db, { ...fullSkill(), language: 'ar', descriptionEn: null }, 'owner', now));
    expect(toCpSkill(skill).descriptionEn).toBeNull();
    const row = unwrap(await createTemplate(test.db, fullTemplate(), 'owner', now));
    const jpeg = unwrap(await putMedia(test.db, { sha256: 'e'.repeat(64), mime: 'image/jpeg', bytes: 1, width: 2, height: 3, data: new Uint8Array([1]) }, now));
    const webp = unwrap(await putMedia(test.db, { sha256: 'f'.repeat(64), mime: 'image/webp', bytes: 1, width: 4, height: 5, data: new Uint8Array([2]) }, now));
    expect(toCpTemplate(row, { desktop: jpeg, phone: webp }).media).toEqual({
      desktop: { file: `${'e'.repeat(64)}.jpg`, width: 2, height: 3 },
      phone: { file: `${'f'.repeat(64)}.webp`, width: 4, height: 5 },
    });
    test.close();
  });

  it('enforces the remaining ID, licence-shape, boundary and single foreign-key cases', () => {
    const test = setup();
    for (const id of [...['L', 'O', 'U', 'a'].map((c) => `sk_${c}${'A'.repeat(25)}`), `sk_${'A'.repeat(25)}`]) {
      expect(() => insert(test.db, 'skills', { ...bases.skills, id }), id).toThrow(/CHECK constraint failed/);
    }
    expect(() => insert(test.db, 'skills', { ...bases.skills, created_by: `token:tk_${'A'.repeat(25)}` }))
      .toThrow(/CHECK constraint failed/);
    const licenses = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MPL-2.0', 'GPL-3.0',
      'CC-BY-4.0', 'CC0-1.0', 'Unlicense', 'Proprietary-free-use'];
    licenses.forEach((license, index) => insert(test.db, 'templates', {
      ...bases.templates, id: `tp_${String(index).padStart(26, 'B')}`, slug: `licence-${index}`, license_spdx: license,
    }));
    insert(test.db, 'templates', bases.templates);
    expect(() => insert(test.db, 'template_media', bases.template_media)).toThrow(/FOREIGN KEY constraint failed/);
    insert(test.db, 'media', bases.media);
    expect(() => insert(test.db, 'template_media', { ...bases.template_media, template_id: ids.template2 }))
      .toThrow(/FOREIGN KEY constraint failed/);
    insert(test.db, 'template_media', bases.template_media);
    insert(test.db, 'skills', { ...bases.skills, tags: JSON.stringify(Array(8).fill('tag')) });
    insert(test.db, 'prompts', { ...bases.prompts, title: 'x'.repeat(200) });
    test.close();
  });

  it('rejects duplicates, bad schedules, impossible dates, hostile keys and over-limit pages', async () => {
    const test = setup();
    const hostile = await createSkill(test.db, { ...fullSkill(), ZZHOSTILEZZ: 'ZZHOSTILEZZ' }, 'owner', now);
    expect(hostile).toEqual({ ok: false, code: 'validation_failed' });
    expect(await createSkill(test.db, { ...fullSkill(), needsCheck: ['tags', 'tags'] }, 'owner', now))
      .toEqual({ ok: false, code: 'validation_failed', field: 'needsCheck' });
    expect(await createTemplate(test.db, { ...fullTemplate(), showFrom: later, hideAfter: now }, 'owner', now))
      .toEqual({ ok: false, code: 'validation_failed', field: 'hideAfter' });
    expect(await createSkill(test.db, { ...fullSkill(), pushedAt: '2026-02-30T00:00:00Z' }, 'owner', now))
      .toEqual({ ok: false, code: 'validation_failed', field: 'pushedAt' });
    expect(await createPrompt(test.db, {
      videoId: 'Abcdefghijk', title: 'P', hasPrompt: false, promptSha256: 'a'.repeat(64),
      category: 'ugc', publishedAt: '2026-11-26T13:00:49+00:00',
    }, now)).toEqual({ ok: false, code: 'validation_failed', field: 'promptSha256' });
    expect(await listSkills(test.db, { limit: 51 })).toEqual({ ok: false, code: 'validation_failed', field: 'limit' });
    unwrap(await createSkill(test.db, fullSkill(), 'owner', now));
    expect(await createSkill(test.db, fullSkill(), 'owner', now)).toEqual({ ok: false, code: 'duplicate' });
    const bare = openTestD1();
    await expect(getSkill(bare.db, ids.skill)).rejects.toThrow(/^internal$/);
    bare.close();
    test.close();
  });
});
