import { listAudit } from '../audit';
import type { D1Database } from '../db';
import { errorResponse, jsonResponse } from '../http';

export async function readAudit(db: D1Database, url: URL): Promise<Response> {
  const rawCursor = url.searchParams.get('cursor');
  const cursor = rawCursor === null ? undefined : Number(rawCursor);
  if (cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor < 1)) return errorResponse('validation_failed', { fields: { cursor: 'invalid' } });
  const target = url.searchParams.get('target') ?? undefined;
  const result = await listAudit(db, { ...(cursor === undefined ? {} : { cursor }), ...(target === undefined ? {} : { target }) });
  return jsonResponse(200, result);
}
