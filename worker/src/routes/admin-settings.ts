import { getSettings, setSetting, type D1Database } from '../db';
import { writeAudit } from '../audit';
import { dbErrorResponse, errorResponse, jsonResponse } from '../http';

export async function readSettings(db: D1Database): Promise<Response> {
  const result = await getSettings(db);
  return result.ok ? jsonResponse(200, { settings: result.value }) : dbErrorResponse(result);
}

export async function patchSettings(
  db: D1Database,
  body: Record<string, unknown>,
  context: { now: string; actor: string; ray: string | null },
): Promise<Response> {
  if (Object.keys(body).length !== 2 || !Object.hasOwn(body, 'key') || !Object.hasOwn(body, 'value')) {
    return errorResponse('validation_failed', { fields: { body: 'unknown_key' } });
  }
  const result = await setSetting(db, body.key, body.value, context.now);
  if (!result.ok) return dbErrorResponse(result);
  await writeAudit(db, { at: context.now, actor: context.actor, action: 'setting_update', kind: null, targetId: typeof body.key === 'string' ? body.key : null, detail: { key: body.key }, ray: context.ray });
  return jsonResponse(200, { settings: result.value });
}
