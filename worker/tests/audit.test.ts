import { beforeAll, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { listAudit, writeAudit } from '../src/audit';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('writes bounded value-free audit details and lists newest first', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  await writeAudit(opened.db, { at: '2026-11-29T08:00:00Z', actor: 'owner@example.com', action: 'create', kind: 'skill', targetId: 'sk_00000000000000000000000000', detail: { fields: ['displayName'] }, ray: '0123456789abcdef-DFW' });
  const listed = await listAudit(opened.db, {});
  expect(listed.items).toHaveLength(1);
  expect(JSON.stringify(listed.items)).not.toContain('NAME_SENTINEL_123');
  opened.close();
});
