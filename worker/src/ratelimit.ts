import type { D1Database } from './db';

const SQL = {
  hit: 'INSERT INTO rate_limits(bucket, window_start, count) VALUES(?, ?, 1) ON CONFLICT(bucket, window_start) DO UPDATE SET count = count + 1 RETURNING count',
  prune: 'DELETE FROM rate_limits WHERE window_start < ?',
} as const;

export async function hitRateLimit(
  db: D1Database,
  bucket: string,
  limit: number,
  windowSeconds: number,
  epochSeconds: number,
): Promise<{ ok: true; count: number } | { ok: false; retryAfter: number }> {
  const windowStart = Math.floor(epochSeconds / windowSeconds) * windowSeconds;
  const row = await db.prepare(SQL.hit).bind(bucket, windowStart).first<{ count: number }>();
  const count = row === null ? limit + 1 : Number(row.count);
  return count <= limit
    ? { ok: true, count }
    : { ok: false, retryAfter: windowStart + windowSeconds - Math.floor(epochSeconds) };
}

export async function pruneRateLimits(db: D1Database, beforeEpochSeconds: number): Promise<void> {
  await db.prepare(SQL.prune).bind(beforeEpochSeconds).run();
}
