import type { D1Database } from '../db';
import { boundedFetch, errorResponse, jsonResponse } from '../http';
import { ITEMS_URL, SITE_URL, syncFromMain } from '../sync';

const SQL = {
  lastYoutube: 'SELECT started_at FROM sync_runs WHERE source = \'youtube\' ORDER BY id DESC LIMIT 1',
  runs: 'SELECT * FROM sync_runs ORDER BY id DESC LIMIT 50',
} as const;

export const makeFetchText = (fetchFn: typeof fetch) => async (url: string) => {
  if (url !== ITEMS_URL && url !== SITE_URL) return { ok: false as const, code: 'upstream_unavailable' as const };
  const result = await boundedFetch(fetchFn, url, { maxBytes: 1048576, timeoutMs: 5000, headers: {} });
  if (!result.ok) return result;
  return result.status === 200 ? { ok: true as const, text: result.text } : { ok: false as const, code: 'upstream_unavailable' as const };
};

export async function runSync(db: D1Database, fetchFn: typeof fetch, now: string, epochSeconds: number): Promise<Response> {
  const last = await db.prepare(SQL.lastYoutube).first<{ started_at: string }>();
  if (last !== null) {
    const seconds = Math.floor(Date.parse(last.started_at) / 1000);
    if (Number.isFinite(seconds) && epochSeconds - seconds < 60) return errorResponse('rate_limited', { retryAfter: 60 - Math.max(0, epochSeconds - seconds) });
  }
  return jsonResponse(200, await syncFromMain(makeFetchText(fetchFn), db, now));
}

export async function readSyncRuns(db: D1Database): Promise<Response> {
  return jsonResponse(200, { items: (await db.prepare(SQL.runs).all<Record<string, unknown>>()).results });
}
