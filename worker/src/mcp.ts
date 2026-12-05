import type { D1Database } from './db';
import { errorResponse, jsonResponse, readBytesBody } from './http';
import { hitRateLimit } from './ratelimit';
import { authenticateToken, hashToken } from './tokens';

type Deps = { db: D1Database; clock: () => number; random: (length: number) => Uint8Array; fetchFn: typeof fetch };
const SQL = {
  failed: 'SELECT count FROM rate_limits WHERE bucket = ? AND window_start = ?',
};
const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const input = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
const text = { type: 'string' };
const nullableText = { type: ['string', 'null'] };
const tags = { type: 'array', items: text, maxItems: 8 };
const kind = { enum: ['prompt', 'skill', 'template'] };
const proposalKind = { enum: ['skill', 'template'] };
const fields = {
  displayName: text, descriptionEn: nullableText, descriptionAr: nullableText, category: text, tags,
  nameEn: nullableText, nameAr: nullableText, descEn: nullableText, descAr: nullableText,
  previewUrl: nullableText, downloadUrl: nullableText, licenseSpdx: nullableText,
};
const tools = [
  { name: 'list_items', inputSchema: input({ kind, status: { enum: ['live', 'mine'] }, cursor: text }, ['kind', 'status']) },
  { name: 'get_item', inputSchema: input({ kind, id: text }, ['kind', 'id']) },
  { name: 'import_skill', inputSchema: input({ url: text, draft: input({ descriptionEn: text, descriptionAr: text, category: text, tags }, ['descriptionEn', 'descriptionAr', 'category', 'tags']) }, ['url']) },
  { name: 'propose_create', inputSchema: input({ kind: proposalKind, fields: input({ ...fields, repoOwner: text, repoName: text, slug: text, kind: { enum: ['own', 'curated'] } }) }, ['kind', 'fields']) },
  { name: 'propose_update', inputSchema: input({ kind: proposalKind, id: text, base_rev: { type: 'integer', minimum: 1 }, fields: input(fields) }, ['kind', 'id', 'base_rev', 'fields']) },
  { name: 'propose_delete', inputSchema: input({ kind: proposalKind, id: text, reason: { type: 'string', maxLength: 500 } }, ['kind', 'id', 'reason']) },
  { name: 'list_my_proposals', inputSchema: input({ status: { enum: ['pending', 'approved', 'rejected', 'conflict', 'withdrawn'] }, cursor: text }) },
  { name: 'withdraw_proposal', inputSchema: input({ id: text }, ['id']) },
];
const rpcError = (id: unknown, code: number, message: string) => jsonResponse(200, { jsonrpc: '2.0', id, error: { code, message } });
const rpcResult = (id: unknown, result: unknown) => jsonResponse(200, { jsonrpc: '2.0', id, result });
const badParams = (id: unknown) => rpcError(id, -32602, 'Invalid params');

export async function handleMcp(request: Request, deps: Deps): Promise<Response> {
  try {
    if (request.method !== 'POST') {
      const response = jsonResponse(405, { error: { code: 'method_not_allowed', message: 'Method not allowed.' } });
      response.headers.set('Allow', 'POST');
      return response;
    }
    if (request.headers.has('origin')) return errorResponse('forbidden');
    const epochSeconds = Math.floor(deps.clock() / 1000);
    const ip = request.headers.get('cf-connecting-ip');
    const bucket = 'authfail:' + (ip === null ? 'unknown' : (await hashToken(ip)).slice(0, 16));
    const windowStart = Math.floor(epochSeconds / 600) * 600;
    const failed = await deps.db.prepare(SQL.failed).bind(bucket, windowStart).first<{ count: number }>();
    if (failed !== null && failed.count >= 30) return errorResponse('rate_limited', { retryAfter: windowStart + 600 - epochSeconds });
    const header = request.headers.get('authorization') ?? '';
    const match = /^bearer (\S+)$/i.exec(header);
    const token = await authenticateToken(deps.db, deps.clock, match?.[1]);
    if (token === null) {
      await hitRateLimit(deps.db, bucket, 30, 600, epochSeconds);
      const response = errorResponse('unauthorized');
      response.headers.set('www-authenticate', 'bearer');
      return response;
    }
    const limited = await hitRateLimit(deps.db, `tok:${token.id}`, 60, 600, epochSeconds);
    if (!limited.ok) return errorResponse('rate_limited', { retryAfter: limited.retryAfter });
    if (request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return jsonResponse(415, { error: { code: 'unsupported_media_type', message: 'Content type must be application/json.' } });
    }
    const read = await readBytesBody(request, 65536);
    if (!read.ok) return errorResponse(read.code);
    let body: unknown;
    try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(read.bytes)); }
    catch { return rpcError(null, -32700, 'Parse error'); }
    if (!plain(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string' ||
      Object.keys(body).some((key) => !['jsonrpc', 'id', 'method', 'params'].includes(key)) ||
      (Object.hasOwn(body, 'id') && body.id !== null && typeof body.id !== 'string' && !(typeof body.id === 'number' && Number.isFinite(body.id)))) {
      return rpcError(null, -32600, 'Invalid Request');
    }
    if (!Object.hasOwn(body, 'id')) return new Response(null, { status: 202, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
    const params = body.params === undefined ? {} : body.params;
    if (!plain(params)) return badParams(body.id);
    if (body.method === 'initialize') {
      if (Object.keys(params).some((key) => !['protocolVersion', 'capabilities', 'clientInfo'].includes(key)) ||
        (params.protocolVersion !== undefined && typeof params.protocolVersion !== 'string') ||
        (params.capabilities !== undefined && !plain(params.capabilities)) ||
        (params.clientInfo !== undefined && !plain(params.clientInfo))) return badParams(body.id);
      return rpcResult(body.id, {
        protocolVersion: params.protocolVersion === '2025-03-26' ? '2025-03-26' : '2025-06-18',
        capabilities: { tools: {} }, serverInfo: { name: 'cue', version: '1' },
      });
    }
    if (body.method === 'ping') return Object.keys(params).length === 0 ? rpcResult(body.id, {}) : badParams(body.id);
    if (body.method === 'tools/list') return Object.keys(params).length === 0 ? rpcResult(body.id, { tools: token.scope === 'read' ? tools.slice(0, 2) : tools }) : badParams(body.id);
    if (body.method === 'tools/call') {
      if (Object.keys(params).some((key) => key !== 'name' && key !== 'arguments') || typeof params.name !== 'string' || !plain(params.arguments)) return badParams(body.id);
      const index = tools.findIndex((tool) => tool.name === params.name);
      if (index < 0) return badParams(body.id);
      if (token.scope === 'read' && index >= 2) return errorResponse('forbidden');
    }
    return rpcError(body.id, -32601, 'Method not found');
  } catch {
    return errorResponse('internal');
  }
}
