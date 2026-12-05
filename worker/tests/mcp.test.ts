import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAiApp } from '../src/ai';
import { handleMcp } from '../src/mcp';
import { createToken, generateToken } from '../src/tokens';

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
