import { listSkills, listTemplates, toCpSkill, toCpTemplate, type D1Database, type MediaMeta } from './db';
import { errorResponse, jsonResponse, readBytesBody } from './http';
import { hitRateLimit } from './ratelimit';
import { authenticateToken, hashToken } from './tokens';
import type { PublicToken } from './tokens';
import { isoNow } from './clock';
import { validateDraft } from './ai-draft';
import { importSkill } from './skill-import';
import { allRows, auditTokenWrite, createProposal, getTokenItem, listMyProposals, liveTokenItems, withdrawProposal } from './proposals';

type Deps = { db: D1Database; clock: () => number; random: (length: number) => Uint8Array; fetchFn: typeof fetch };
const SQL = {
  failed: 'SELECT count FROM rate_limits WHERE bucket = ? AND window_start = ?',
  media: 'SELECT tm.template_id, tm.slot, m.sha256, m.mime, m.bytes, m.width, m.height, m.created_at FROM template_media tm JOIN media m ON m.sha256 = tm.sha256 WHERE tm.template_id IN (SELECT value FROM json_each(?)) ORDER BY tm.template_id, tm.slot',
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
const toolResult = (value: unknown, isError = false) => ({ content: [{ type: 'text', text: JSON.stringify(value) }], ...(isError ? { isError: true } : {}) });
const toolError = (error: { code: string; fields?: Record<string, string>; current_rev?: number }) => toolResult({
  error: error.code, ...(error.fields === undefined ? {} : { fields: error.fields }), ...(error.current_rev === undefined ? {} : { current_rev: error.current_rev }),
}, true);
const invalidTool = (field: string, rule = 'invalid') => toolError({ code: 'validation_failed', fields: { [field]: rule } });
const isKind = (value: unknown): value is 'prompt' | 'skill' | 'template' => value === 'prompt' || value === 'skill' || value === 'template';
const parameters: Record<string, string[]> = {
  list_items: ['kind', 'status', 'cursor'], get_item: ['kind', 'id'], import_skill: ['url', 'draft'],
  propose_create: ['kind', 'fields'], propose_update: ['kind', 'id', 'base_rev', 'fields'], propose_delete: ['kind', 'id', 'reason'],
  list_my_proposals: ['status', 'cursor'], withdraw_proposal: ['id'],
};

type Media = { desktop: MediaMeta | null; phone: MediaMeta | null };
// One query for a page of templates; mirrors db.ts getTemplateMedia, whose mapper is private (PR #35 M-2, B90).
async function templateMedia(db: D1Database, ids: string[]): Promise<Map<string, Media>> {
  const result = new Map<string, Media>();
  if (ids.length === 0) return result;
  for (const row of (await db.prepare(SQL.media).bind(JSON.stringify(ids)).all<Record<string, unknown>>()).results) {
    const mime = row.mime === 'image/webp' || row.mime === 'image/png' || row.mime === 'image/jpeg' ? row.mime : null;
    const slot = row.slot;
    if (mime === null || (slot !== 'desktop' && slot !== 'phone')) throw new Error('internal');
    const entry = result.get(String(row.template_id)) ?? { desktop: null, phone: null };
    entry[slot] = { sha256: String(row.sha256), mime, bytes: Number(row.bytes), width: Number(row.width), height: Number(row.height), createdAt: String(row.created_at) };
    result.set(String(row.template_id), entry);
  }
  return result;
}

async function callTool(name: string, args: Record<string, unknown>, token: PublicToken, deps: Deps) {
  const allowed = parameters[name];
  if (allowed === undefined || Object.keys(args).some((key) => !allowed.includes(key))) return invalidTool('body', 'unknown_key');
  if (name === 'get_item' || name === 'list_items') {
    if (!isKind(args.kind)) return invalidTool('kind');
    if (name === 'get_item') {
      if (typeof args.id !== 'string') return invalidTool('id');
      const item = await getTokenItem(deps.db, deps.clock, token.id, args.kind, args.id);
      return item === null ? toolError({ code: 'not_found' }) : toolResult(item);
    }
    if (args.status !== 'live' && args.status !== 'mine') return invalidTool('status');
    const cursor = args.cursor === undefined ? null : args.cursor;
    if (cursor !== null && (typeof cursor !== 'string' || (args.kind === 'prompt'
      ? cursor.length !== 11 || !/^[A-Za-z0-9_-]{11}$/.test(cursor)
      : cursor.length !== 29 || !(args.kind === 'skill' ? /^sk_[0-9A-HJKMNP-TV-Z]{26}$/ : /^tp_[0-9A-HJKMNP-TV-Z]{26}$/).test(cursor)))) return invalidTool('cursor');
    let items: Record<string, unknown>[] = [];
    if (args.status === 'live') {
      items = (await liveTokenItems(deps.db, isoNow(deps.clock()), args.kind)).filter((row) => typeof row.id === 'string' && (cursor === null || row.id > cursor));
      items.sort((a, b) => String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0);
    } else if (args.kind !== 'prompt') {
      const own = <T extends { id: string; createdBy: string }>(rows: T[], limit: number) => rows
        .filter((row) => row.createdBy === `token:${token.id}` && (cursor === null || row.id > cursor))
        .sort((x, y) => x.id < y.id ? -1 : x.id > y.id ? 1 : 0).slice(0, limit);
      if (args.kind === 'skill') {
        items = own(await allRows(listSkills, deps.db), 51).map((row) => ({ ...toCpSkill(row), status: row.status, needsCheck: row.needsCheck }));
      } else {
        const rows = own(await allRows(listTemplates, deps.db), 41);
        const media = await templateMedia(deps.db, rows.slice(0, 40).map((row) => row.id));
        items = rows.map((row) => ({ ...toCpTemplate(row, media.get(row.id) ?? { desktop: null, phone: null }), status: row.status, needsCheck: row.needsCheck }));
      }
    }
    const size = args.status === 'mine' && args.kind === 'template' ? 40 : 50;
    const last = items[size - 1]?.id;
    return toolResult({ items: items.slice(0, size), nextCursor: items.length > size && typeof last === 'string' ? last : null });
  }
  if (name === 'import_skill') {
    if (typeof args.url !== 'string') return invalidTool('url');
    const limited = await hitRateLimit(deps.db, `imp:${token.id}`, 20, 86400, Math.floor(deps.clock() / 1000));
    if (!limited.ok) return toolError({ code: 'rate_limited' });
    const draft = args.draft === undefined ? null : validateDraft(args.draft);
    const result = await importSkill({ ...deps, ai: undefined, settings: { aiDrafting: 'off' }, createdBy: `token:${token.id}` }, args.url, draft ?? undefined);
    if (!result.ok) return result.code === 'validation_failed' ? invalidTool('url', result.reason) : toolError({ code: result.code });
    await auditTokenWrite(deps.db, isoNow(deps.clock()), token.id, 'mcp_import', result.skill.id, 'skill');
    const skill = await getTokenItem(deps.db, deps.clock, token.id, 'skill', result.skill.id);
    if (skill === null) throw new Error('internal');
    return toolResult({ skill, warnings: result.warnings });
  }
  if (name === 'list_my_proposals') {
    const result = await listMyProposals(deps.db, token.id, args);
    return result.ok ? toolResult(result.value) : toolError(result);
  }
  if (name === 'withdraw_proposal') {
    const result = await withdrawProposal(deps, token.id, args.id);
    return result.ok ? toolResult(result.value) : toolError(result);
  }
  const result = await createProposal(deps, token.id, { ...args, action: name === 'propose_create' ? 'create' : name === 'propose_update' ? 'update' : 'delete' });
  return result.ok ? toolResult(result.value) : toolError(result);
}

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
    // MCP reserves _meta on every request: accept a plain object, never read, store or echo it (PR #35 L-2).
    const only = (keys: string[]) => Object.keys(params).every((key) => key === '_meta' || keys.includes(key)) &&
      (!Object.hasOwn(params, '_meta') || plain(params._meta));
    if (body.method === 'initialize') {
      if (!only(['protocolVersion', 'capabilities', 'clientInfo']) ||
        (params.protocolVersion !== undefined && typeof params.protocolVersion !== 'string') ||
        (params.capabilities !== undefined && !plain(params.capabilities)) ||
        (params.clientInfo !== undefined && !plain(params.clientInfo))) return badParams(body.id);
      return rpcResult(body.id, {
        protocolVersion: params.protocolVersion === '2025-03-26' ? '2025-03-26' : '2025-06-18',
        capabilities: { tools: {} }, serverInfo: { name: 'cue', version: '1' },
      });
    }
    if (body.method === 'ping') return only([]) ? rpcResult(body.id, {}) : badParams(body.id);
    if (body.method === 'tools/list') return only(['cursor']) && (params.cursor === undefined || typeof params.cursor === 'string') ? rpcResult(body.id, { tools: token.scope === 'read' ? tools.slice(0, 2) : tools }) : badParams(body.id);
    if (body.method === 'tools/call') {
      if (!only(['name', 'arguments']) || typeof params.name !== 'string' || !plain(params.arguments)) return badParams(body.id);
      const index = tools.findIndex((tool) => tool.name === params.name);
      if (index < 0) return badParams(body.id);
      if (token.scope === 'read' && index >= 2) return errorResponse('forbidden');
      return rpcResult(body.id, await callTool(params.name, params.arguments, token, deps));
    }
    return rpcError(body.id, -32601, 'Method not found');
  } catch {
    return errorResponse('internal');
  }
}
