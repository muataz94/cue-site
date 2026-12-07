import type { D1Database } from '../db';
import { errorResponse, jsonResponse, readJsonBody } from '../http';
import { createToken, listTokens, revokeToken, setTokenEnabled } from '../tokens';

export async function adminTokens(
  req: Request, id: string | undefined, revoke: boolean,
  deps: { db: D1Database; clock: () => number; random: (length: number) => Uint8Array },
): Promise<Response> {
  if (req.method === 'GET' && id === undefined) return jsonResponse(200, { tokens: await listTokens(deps.db) });
  if (!((req.method === 'POST' && (id === undefined || revoke)) || (req.method === 'PATCH' && id !== undefined && !revoke))) return errorResponse('not_found');
  const read = await readJsonBody(req);
  if (!read.ok) return errorResponse(read.code);
  if (id === undefined) {
    const result = await createToken(deps.db, deps.clock, deps.random, read.value);
    return result.ok ? jsonResponse(201, result.value) : errorResponse(result.code, { fields: result.fields });
  }
  if (Object.keys(read.value).some((key) => revoke || key !== 'enabled')) return errorResponse('validation_failed', { fields: { body: 'unknown_key' } });
  const result = revoke ? await revokeToken(deps.db, deps.clock, id) : await setTokenEnabled(deps.db, deps.clock, id, read.value.enabled);
  return result.ok ? jsonResponse(200, { token: result.value }) : errorResponse(result.code, { fields: result.fields });
}
