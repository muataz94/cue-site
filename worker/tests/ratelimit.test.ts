import { beforeAll, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { hitRateLimit, pruneRateLimits } from '../src/ratelimit';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('rejects only after the limit and resets in a new window', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  await expect(hitRateLimit(opened.db, 'owner', 2, 600, 601)).resolves.toEqual({ ok: true, count: 1 });
  await expect(hitRateLimit(opened.db, 'owner', 2, 600, 601)).resolves.toEqual({ ok: true, count: 2 });
  await expect(hitRateLimit(opened.db, 'owner', 2, 600, 601)).resolves.toEqual({ ok: false, retryAfter: 599 });
  await expect(hitRateLimit(opened.db, 'owner', 2, 600, 1200)).resolves.toEqual({ ok: true, count: 1 });
  await pruneRateLimits(opened.db, 1200);
  opened.close();
});
