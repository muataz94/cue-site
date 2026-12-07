import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAiApp } from '../src/ai';
import { handleMcp } from '../src/mcp';
import { createToken, generateToken } from '../src/tokens';
import { createSkill } from '../src/db';
import { isoNow } from '../src/clock';
import { newId } from '../src/ids';
import { GOOD_DRAFT, README, repoJson } from '../../tests/fixtures/cp/github-fake';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
let opened: ReturnType<typeof openTestD1>;
let now: number;
let seed: number;
const random = (length: number) => Uint8Array.from({ length }, () => (seed = (seed * 73 + 19) % 256));
const fetchFn: typeof fetch = async () => { throw new Error('network disabled'); };
const clock = () => now;
let secret: string;
let tokenId: string;
beforeEach(async () => {
  opened = openTestD1();
  applyMigrations(opened.db);
  now = 1_800_000_000_000;
  seed = 23;
  const created = await createToken(opened.db, clock, random, { tool: 'codex', label: 'Client', scope: 'draft' });
  if (!created.ok) throw new Error('create failed');
  secret = created.value.secret;
  tokenId = created.value.token.id;
});
afterEach(() => opened.close());
const request = (body: unknown, token = secret, headers: Record<string, string> = {}) => new Request('https://cue-ai.example.workers.dev/mcp', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...headers }, body: JSON.stringify(body),
});
const invoke = (body: unknown, token = secret, headers: Record<string, string> = {}) => handleMcp(request(body, token, headers), { db: opened.db, clock, random, fetchFn });
const rpc = (method = 'ping', params?: unknown) => ({ jsonrpc: '2.0', id: 1, method, ...(params === undefined ? {} : { params }) });

it('wires token-only MCP into cue-ai without a session or export changes', async () => {
  const app = createAiApp({ env: { DB: opened.db }, clock, random, fetchFn });
  const response = await app.fetch(request(rpc()));
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toMatch(/^application\/json/);
  expect(response.headers.get('Mcp-Session-Id')).toBeNull();
  expect(await response.json()).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
});

it.each(['GET', 'HEAD', 'DELETE', 'PUT', 'OPTIONS'])('refuses %s with Allow POST', async (method) => {
  const response = await handleMcp(new Request('https://cue-ai.example.workers.dev/mcp', { method }), { db: opened.db, clock, random, fetchFn });
  expect(response.status).toBe(405);
  expect(response.headers.get('Allow')).toBe('POST');
});

it('refuses even an empty Origin before any token or rate-limit work', async () => {
  const prepare = vi.spyOn(opened.db, 'prepare');
  expect((await invoke(rpc(), secret, { Origin: '' })).status).toBe(403);
  expect(prepare).not.toHaveBeenCalled();
});

it('gives one generic 401 for malformed, unknown, disabled, revoked, expired and wrong-tool tokens', async () => {
  const expected = { error: { code: 'unauthorized', message: 'Authentication required.' } };
  for (const state of ['malformed', 'unknown', 'disabled', 'revoked', 'expired', 'wrong_tool']) {
    await opened.db.prepare("UPDATE tool_tokens SET enabled = 1, revoked_at = NULL, expires_at = '2027-06-01T00:00:00Z', tool = 'codex'").run();
    if (state === 'disabled') await opened.db.prepare('UPDATE tool_tokens SET enabled = 0').run();
    if (state === 'revoked') await opened.db.prepare("UPDATE tool_tokens SET revoked_at = '2026-12-01T00:00:00Z'").run();
    if (state === 'expired') now = Date.parse('2027-06-01T00:00:00Z');
    if (state === 'wrong_tool') await opened.db.prepare("UPDATE tool_tokens SET tool = 'opencode'").run();
    const value = state === 'malformed' ? 'bad' : state === 'unknown' ? generateToken('codex', random) : secret;
    const response = await invoke(rpc(), value);
    expect(response.status, state).toBe(401);
    expect(response.headers.get('WWW-Authenticate')?.toLowerCase()).toBe('bearer');
    expect(await response.json(), state).toEqual(expected);
    now = 1_800_000_000_000;
  }
});

it('blocks the 31st request by failed-auth IP before token lookup, stores no raw IP and isolates IPs', async () => {
  const ip = '198.51.100.17';
  for (let index = 0; index < 30; index += 1) expect((await invoke(rpc(), 'bad', { 'CF-Connecting-IP': ip })).status).toBe(401);
  const prepare = vi.spyOn(opened.db, 'prepare');
  const blocked = await invoke(rpc(), secret, { 'CF-Connecting-IP': ip });
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get('Retry-After')).toBe('600');
  expect(prepare.mock.calls.some(([sql]) => /tool_tokens/.test(sql))).toBe(false);
  const rows = (await opened.db.prepare('SELECT * FROM rate_limits').all()).results;
  expect(JSON.stringify(rows)).not.toContain(ip);
  expect(rows).toEqual([{ bucket: expect.stringMatching(/^authfail:[0-9a-f]{16}$/), window_start: 1_800_000_000, count: 30 }]);
  expect((await invoke(rpc(), secret, { 'CF-Connecting-IP': '198.51.100.18' })).status).toBe(200);
  now += 600000;
  expect((await invoke(rpc(), secret, { 'CF-Connecting-IP': ip })).status).toBe(200);
});

it('allows 60 calls, refuses the 61st and resets the fixed ten-minute window', async () => {
  for (let index = 0; index < 60; index += 1) expect((await invoke(rpc())).status).toBe(200);
  const blocked = await invoke(rpc());
  expect(blocked.status).toBe(429);
  expect(blocked.headers.get('Retry-After')).toBe('600');
  now += 600000;
  expect((await invoke(rpc())).status).toBe(200);
  expect((await opened.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first<{ n: number }>())?.n).toBe(1);
});

it('checks content type and declared or streamed 64 KB cap after authentication', async () => {
  expect((await invoke(rpc(), secret, { 'Content-Type': 'text/plain' })).status).toBe(415);
  const raw = (body: string, headers = {}) => new Request('https://cue-ai.example.workers.dev/mcp', {
    method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json', ...headers }, body,
  });
  const deps = { db: opened.db, clock, random, fetchFn };
  expect((await handleMcp(raw('x'.repeat(65537)), deps)).status).toBe(413);
  expect((await handleMcp(raw('x'.repeat(65537), { 'Content-Length': '1' }), deps)).status).toBe(413);
  const json = JSON.stringify(rpc());
  expect((await handleMcp(raw(' '.repeat(65536 - json.length) + json), deps)).status).toBe(200);
  const malformed = await handleMcp(raw('RAW_SENTINEL'), deps);
  expect(await malformed.json()).toEqual({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
});

it.each([
  [[], -32600], [{}, -32600], [{ jsonrpc: '2.0', method: 'ping', id: true }, -32600],
  [rpc('unknown'), -32601], [rpc('ping', []), -32602], [rpc('tools/list', { extra: 1 }), -32602],
  [rpc('initialize', { protocolVersion: 5 }), -32602],
])('rejects invalid RPC input %j with a fixed error', async (body, code) => {
  const response = await invoke(body);
  expect(response.status).toBe(200);
  expect(await response.json()).toHaveProperty('error.code', code);
});

it('answers notifications with empty 202 and never executes a tool notification', async () => {
  for (const method of ['notifications/initialized', 'anything', 'tools/call']) {
    const response = await invoke({ jsonrpc: '2.0', method, params: { name: 'propose_create', arguments: { kind: 'template', fields: { slug: 'sample', kind: 'curated', category: 'other' } } } });
    expect(response.status).toBe(202);
    expect(await response.text()).toBe('');
  }
  expect((await opened.db.prepare('SELECT COUNT(*) AS n FROM proposals').first<{ n: number }>())?.n).toBe(0);
});

it('negotiates the two specified revisions and falls back to 2025-06-18', async () => {
  for (const version of ['2025-06-18', '2025-03-26', 'future']) {
    const response = await invoke(rpc('initialize', { protocolVersion: version }));
    expect(await response.json()).toEqual({ jsonrpc: '2.0', id: 1, result: {
      protocolVersion: version === 'future' ? '2025-06-18' : version,
      capabilities: { tools: {} }, serverInfo: { name: 'cue', version: '1' },
    } });
  }
});

it('lists exactly eight draft tools or two read tools, with strict input schemas and no approval capability', async () => {
  const names = ['list_items', 'get_item', 'import_skill', 'propose_create', 'propose_update', 'propose_delete', 'list_my_proposals', 'withdraw_proposal'];
  const listed = await (await invoke(rpc('tools/list'))).json();
  expect(listed.result.tools.map((tool: { name: string }) => tool.name)).toEqual(names);
  for (const tool of listed.result.tools) {
    expect(tool.inputSchema.additionalProperties).toBe(false);
    expect(tool.name).not.toMatch(/approve|publish|hide|delete_item|schedule|place|setting|token/);
    for (const field of Object.keys(tool.inputSchema.properties.fields?.properties ?? {})) expect(field).not.toMatch(/^(?:status|place.*|language|showFrom|hideAfter|pinned|sortOrder|autoPublish|media)$/);
  }
  await opened.db.prepare("UPDATE tool_tokens SET scope = 'read' WHERE id = ?").bind(tokenId).run();
  const readList = await (await invoke(rpc('tools/list'))).json();
  expect(readList.result.tools.map((tool: { name: string }) => tool.name)).toEqual(names.slice(0, 2));
  const denied = await invoke(rpc('tools/call', { name: 'propose_create', arguments: { kind: 'template', fields: {} } }));
  expect(denied.status).toBe(403);
  expect(await denied.json()).toHaveProperty('error.code', 'forbidden');
});

async function tool(name: string, args: unknown, suppliedFetch = fetchFn) {
  const response = await handleMcp(request(rpc('tools/call', { name, arguments: args }), secret, { 'CF-Connecting-IP': '198.51.100.42' }), { db: opened.db, clock, random, fetchFn: suppliedFetch });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toHaveProperty('result.content.0.text');
  return { ...body.result, value: JSON.parse(body.result.content[0].text) };
}

it('keeps every entity row byte-unchanged for proposal create/update/delete/withdraw and audits only ids', async () => {
  const id = newId('sk', now, random);
  expect((await createSkill(opened.db, { id, repoOwner: 'owner', repoName: 'existing', displayName: 'Name' }, `token:${tokenId}`, isoNow(now))).ok).toBe(true);
  const snapshot = async () => JSON.stringify(await Promise.all(['skills', 'templates', 'prompts'].map(async (table) => (await opened.db.prepare(`SELECT * FROM ${table} ORDER BY 1`).all()).results)));
  const before = await snapshot();
  const created = await tool('propose_create', { kind: 'template', fields: { slug: 'sample', kind: 'curated', category: 'other', nameEn: 'PAYLOAD_SENTINEL', previewUrl: 'https://example.com/URL_SENTINEL' } });
  expect(created.value.proposal.status).toBe('pending');
  expect((await tool('propose_create', { kind: 'skill', fields: { repoOwner: 'owner', repoName: 'new', displayName: 'PAYLOAD_SENTINEL' } })).value.proposal.status).toBe('pending');
  expect((await tool('propose_update', { kind: 'skill', id, base_rev: 1, fields: { displayName: 'PAYLOAD_SENTINEL' } })).value.proposal.status).toBe('pending');
  expect((await tool('propose_delete', { kind: 'skill', id, reason: 'REASON_SENTINEL' })).value.proposal.status).toBe('pending');
  expect((await tool('withdraw_proposal', { id: created.value.proposal.id })).value.proposal.status).toBe('withdrawn');
  expect(await snapshot()).toBe(before);
  const audit = (await opened.db.prepare("SELECT actor, action, detail FROM audit_log WHERE actor <> 'owner' ORDER BY id").all<{ actor: string; action: string; detail: string }>()).results;
  expect(audit).toHaveLength(5);
  expect(audit.every((row) => row.actor === `token:${tokenId}`)).toBe(true);
  const prefix = (await opened.db.prepare('SELECT prefix FROM tool_tokens').first<{ prefix: string }>())?.prefix;
  const detail = JSON.stringify(audit);
  for (const sentinel of ['PAYLOAD_SENTINEL', 'URL_SENTINEL', 'REASON_SENTINEL', 'https://', secret, secret.slice(-43), prefix ?? 'missing', '198.51.100.42']) expect(detail).not.toContain(sentinel);
});

it('refuses stale proposal revisions, prompts, unknown keys and oversized reasons without a proposal', async () => {
  const id = newId('sk', now, random);
  await createSkill(opened.db, { id, repoOwner: 'owner', repoName: 'existing', displayName: 'Name' }, `token:${tokenId}`, isoNow(now));
  expect(await tool('propose_update', { kind: 'skill', id, base_rev: 2, fields: { displayName: 'New' } })).toMatchObject({ isError: true, value: { error: 'conflict', current_rev: 1 } });
  expect(await tool('propose_create', { kind: 'prompt', fields: {} })).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
  expect(await tool('propose_delete', { kind: 'skill', id, reason: 'x'.repeat(501) })).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
  expect(await tool('propose_create', { kind: 'template', fields: { slug: 'sample', kind: 'curated', category: 'other' }, status: 'approved' })).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
  expect((await opened.db.prepare('SELECT COUNT(*) AS n FROM proposals').first<{ n: number }>())?.n).toBe(0);
});

it('limits proposals to 30 per UTC day and resets with the injected clock', async () => {
  for (let index = 0; index < 30; index += 1) expect((await tool('propose_create', { kind: 'template', fields: { slug: `sample-${index}`, kind: 'curated', category: 'other' } })).isError).not.toBe(true);
  expect(await tool('propose_create', { kind: 'template', fields: { slug: 'blocked', kind: 'curated', category: 'other' } })).toMatchObject({ isError: true, value: { error: 'rate_limited' } });
  now += 86400000;
  expect((await tool('propose_create', { kind: 'template', fields: { slug: 'tomorrow', kind: 'curated', category: 'other' } })).isError).not.toBe(true);
  expect((await opened.db.prepare('SELECT COUNT(*) AS n FROM proposals').first<{ n: number }>())?.n).toBe(31);
});

const github: typeof fetch = async (input, init) => {
  expect(new Headers(init?.headers).has('Authorization')).toBe(false);
  expect(init?.redirect).toBe('manual');
  const path = new URL(String(input)).pathname;
  if (path.endsWith('/readme')) return new Response(README);
  const name = path.split('/')[3] ?? 'repo';
  return Response.json(repoJson({ id: name === 'repo' ? 4242 : 5000 + Number(name.replace('repo-', '')), name, owner: { login: 'owner' } }));
};

it('imports one token-owned pending-review skill without AI and rejects URL-bearing drafts', async () => {
  const response = await tool('import_skill', { url: 'https://github.com/owner/repo', draft: { ...GOOD_DRAFT, descriptionEn: 'https://example.com/DRAFT_SENTINEL' } }, github);
  expect(response.isError).not.toBe(true);
  expect(response.value.skill).toMatchObject({ status: 'pending_review', descriptionEn: null, descriptionAr: null, category: 'other', tags: [] });
  expect(response.value.skill.needsCheck).toContain('description_en');
  expect((await opened.db.prepare('SELECT created_by, status FROM skills').all()).results).toEqual([{ created_by: `token:${tokenId}`, status: 'pending_review' }]);
  const audit = (await opened.db.prepare("SELECT actor, action, detail FROM audit_log WHERE action = 'mcp_import'").all<{ actor: string; action: string; detail: string }>()).results;
  expect(audit).toHaveLength(1);
  expect(audit[0]?.actor).toBe(`token:${tokenId}`);
  expect(JSON.stringify(audit)).not.toMatch(/DRAFT_SENTINEL|https:/);
});

it('limits imports to 20 per UTC day, preserves no-draft blanks and resets the day', async () => {
  const ai = vi.fn(() => { throw new Error('AI must not run'); });
  vi.stubGlobal('AI', { run: ai });
  for (let index = 0; index < 20; index += 1) {
    const result = await tool('import_skill', { url: `https://github.com/owner/repo-${index}` }, github);
    expect(result.isError).not.toBe(true);
    expect(result.value.skill.descriptionEn).toBeNull();
  }
  expect(await tool('import_skill', { url: 'https://github.com/owner/repo-20' }, github)).toMatchObject({ isError: true, value: { error: 'rate_limited' } });
  now += 86400000;
  expect((await tool('import_skill', { url: 'https://github.com/owner/repo-20' }, github)).isError).not.toBe(true);
  expect(ai).not.toHaveBeenCalled();
  expect((await opened.db.prepare('SELECT COUNT(*) AS n FROM skills').first<{ n: number }>())?.n).toBe(21);
});

it('accepts a plain-object _meta on every method and a string tools/list cursor, never echoing _meta (PR #35 L-2)', async () => {
  const sentinel = 'META_SENTINEL_9q2';
  const args = { name: 'list_items', arguments: { kind: 'skill', status: 'mine' } };
  const normal = await (await invoke(rpc('tools/call', args))).json();
  expect(normal).toHaveProperty('result.content.0.text');
  expect(await (await invoke(rpc('tools/call', { ...args, _meta: { progressToken: 'p1' } }))).json()).toEqual(normal);
  const withSentinel = await (await invoke(rpc('tools/call', { ...args, _meta: { progressToken: sentinel } }))).text();
  expect(withSentinel).not.toContain(sentinel);
  expect(JSON.parse(withSentinel)).toEqual(normal);
  for (const meta of [1, [], null, 'x']) {
    expect((await (await invoke(rpc('tools/call', { ...args, _meta: meta }))).json()).error.code).toBe(-32602);
    for (const method of ['ping', 'initialize', 'tools/list']) expect((await (await invoke(rpc(method, { _meta: meta }))).json()).error.code).toBe(-32602);
  }
  const tools = await (await invoke(rpc('tools/list'))).json();
  expect(tools.result.tools.length).toBeGreaterThan(0);
  expect(await (await invoke(rpc('tools/list', { cursor: 'abc' }))).json()).toEqual(tools);
  expect(await (await invoke(rpc('tools/list', { cursor: 'abc', _meta: { progressToken: sentinel } }))).json()).toEqual(tools);
  for (const params of [{ cursor: 1 }, { cursor: null }, { extra: 1 }]) expect((await (await invoke(rpc('tools/list', params))).json()).error.code).toBe(-32602);
  const ping = await (await invoke(rpc('ping', { _meta: { progressToken: sentinel } }))).text();
  expect(ping).not.toContain(sentinel);
  expect(JSON.parse(ping)).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
  const init = await (await invoke(rpc('initialize', { protocolVersion: '2025-06-18', _meta: { progressToken: sentinel } }))).text();
  expect(init).not.toContain(sentinel);
  expect(JSON.parse(init).result.protocolVersion).toBe('2025-06-18');
});

it('serves /mcp live reads from the 60-second export memo (PR #35 N-1)', async () => {
  const listSql = /WHERE deleted_at IS NULL ORDER BY updated_at DESC/;
  const id = newId('sk', now, random);
  const created = await createSkill(opened.db, { id, repoOwner: 'owner', repoName: 'live', displayName: 'Live', descriptionEn: 'English text', descriptionAr: 'Arabic text', category: 'other', factsStatus: 'ok' }, 'owner', isoNow(now));
  if (!created.ok) throw new Error('seed failed');
  await opened.db.prepare("UPDATE skills SET status = 'published' WHERE id = ?").bind(id).run();
  const app = createAiApp({ env: { DB: opened.db }, clock, random, fetchFn });
  const tool = async (name: string, args: unknown) => {
    const response = await app.fetch(request(rpc('tools/call', { name, arguments: args })));
    expect(response.status).toBe(200);
    const body = await response.json();
    return JSON.parse(body.result.content[0].text);
  };
  const measure = async (fn: () => Promise<unknown>) => {
    const spy = vi.spyOn(opened.db, 'prepare');
    try { return { value: await fn(), sql: spy.mock.calls.map((call) => String(call[0])) }; } finally { spy.mockRestore(); }
  };
  const first = await tool('list_items', { kind: 'skill', status: 'live' });
  expect(first.items.map((item: { id: string }) => item.id)).toEqual([id]);
  for (const step of [() => tool('list_items', { kind: 'skill', status: 'live' }), () => tool('get_item', { kind: 'skill', id })]) {
    const measured = await measure(step);
    for (const sql of measured.sql) {
      expect(sql).not.toMatch(listSql);
      expect(sql).not.toContain('FROM settings');
    }
  }
  now += 60001;
  const later = await measure(() => tool('list_items', { kind: 'skill', status: 'live' }));
  expect(later.sql.some((sql) => listSql.test(sql))).toBe(true);
});
