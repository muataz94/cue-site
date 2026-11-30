import { beforeAll, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { openCpApp } from '../../tests/helpers/cp-app';
import { listAudit, writeAudit } from '../src/audit';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const skill = {
  repoOwner: 'owner', repoName: 'repo', displayName: 'NAME_SENTINEL_123', descriptionEn: null, descriptionAr: null, category: 'other',
  tags: [], licenseSpdx: null, homepageUrl: null, installCommand: null, placeSkillsPage: true, placeHome: false,
  language: 'en_ar', pinned: false, sortOrder: 1000,
};

it('writes bounded value-free audit details and lists newest first (re-audit N3)', async () => {
  const opened = await openCpApp();
  const created = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', skill));
  expect(created.status).toBe(201);
  const id = (await created.json()).item.id;
  const patched = await opened.app.fetch(opened.ownerRequest('PATCH', `/api/admin/skills/${id}`, { rev: 1, fields: { displayName: 'NAME_SENTINEL_456' } }));
  expect(patched.status).toBe(200);
  const stored = await opened.db.prepare('SELECT detail FROM audit_log').all<{ detail: string }>();
  expect(stored.results).toHaveLength(2);
  for (const row of stored.results) expect(row.detail).not.toContain('SENTINEL');
  const listed = await listAudit(opened.db, {});
  expect(listed.items.map((entry) => entry.action)).toEqual(['update', 'create']);
  expect(listed.items[1]?.detail).toMatchObject({ fields: expect.arrayContaining(['displayName']) });
  expect(JSON.stringify(listed.items)).not.toContain('SENTINEL');
  opened.close();
});

it('pages 60 audit rows as 50 plus a cursor, then 10, with LIMIT in every query (audit L5)', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  for (let n = 0; n < 60; n += 1) {
    await writeAudit(opened.db, { at: '2026-11-29T08:00:00Z', actor: 'owner', action: 'create', kind: 'skill', targetId: n % 2 === 0 ? 'sk_a' : 'sk_b', detail: {}, ray: null });
  }
  const seen: string[] = [];
  const spy = { prepare: (sql: string) => { seen.push(sql); return opened.db.prepare(sql); } } as unknown as typeof opened.db;
  const first = await listAudit(spy, {});
  expect(first.items).toHaveLength(50);
  expect(first.nextCursor).toBe(first.items[49]?.id);
  const second = await listAudit(spy, { cursor: first.nextCursor ?? 0 });
  expect(second.items).toHaveLength(10);
  expect(second.nextCursor).toBeNull();
  const filtered = await listAudit(spy, { target: 'sk_a' });
  expect(filtered.items).toHaveLength(30);
  await listAudit(spy, { cursor: 1000, target: 'sk_a' });
  expect(seen).toHaveLength(4);
  for (const sql of seen) expect(sql).toMatch(/\bLIMIT 51\b/);
  opened.close();
});
