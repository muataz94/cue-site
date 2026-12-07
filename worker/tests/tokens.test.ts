import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { authenticateToken, createToken, generateToken, hashToken, listTokens, parseToken, revokeToken, setTokenEnabled } from '../src/tokens';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
const opened: ReturnType<typeof openTestD1>[] = [];
afterEach(() => { for (const item of opened.splice(0)) item.close(); });
function setup() {
  const item = openTestD1();
  opened.push(item);
  applyMigrations(item.db);
  let now = 1_800_000_000_000;
  let seed = 7;
  const random = (length: number) => Uint8Array.from({ length }, () => (seed = (seed * 73 + 19) % 256));
  const clock = () => now;
  const create = (fields: Record<string, unknown> = {}) => createToken(item.db, clock, random, { tool: 'codex', label: 'Local client', scope: 'draft', ...fields });
  return { ...item, random, clock, create, setNow: (value: number) => { now = value; } };
}

it('generates exactly 32 random bytes and parses only the four CLI tools', async () => {
  const random = vi.fn((length: number) => Uint8Array.from({ length }, (_, index) => index));
  for (const tool of ['claude_code', 'codex', 'opencode', 'gemini_cli']) {
    const secret = generateToken(tool, random);
    expect(secret).toMatch(new RegExp(`^cue_${tool}_[A-Za-z0-9_-]{43}$`));
    expect(parseToken(secret)).toMatchObject({ tool });
    expect(parseToken(`${secret}\n`)).toBeNull();
    expect(parseToken(`prefix${secret}`)).toBeNull();
  }
  expect(random.mock.calls.every(([length]) => length === 32)).toBe(true);
  for (const tool of ['claude', 'chatgpt', 'gemini']) expect(parseToken(`cue_${tool}_${'x'.repeat(43)}`)).toBeNull();
  expect(await hashToken('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

it.each([
  { tool: 'claude' }, { tool: 'chatgpt' }, { tool: 'gemini' }, { tool: null },
  { label: '' }, { label: 'x'.repeat(41) }, { label: '<script>' }, { label: 'one\ntwo' },
  { scope: 'write' }, { scope: null }, { extra: true },
])('rejects invalid token input without a token or audit write: %j', async (fields) => {
  const ctx = setup();
  expect(await ctx.create(fields)).toMatchObject({ ok: false, code: 'validation_failed' });
  expect((await ctx.db.prepare('SELECT COUNT(*) AS n FROM tool_tokens').first<{ n: number }>())?.n).toBe(0);
  expect((await ctx.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first<{ n: number }>())?.n).toBe(0);
});

it('stores only the hash, returns the secret once, fixes expiry at 90 days and audits ids only', async () => {
  const ctx = setup();
  const result = await ctx.create({ label: 'LABEL_SENTINEL' });
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error('create failed');
  const { token, secret } = result.value;
  expect(token.id).toMatch(/^tk_[0-9A-HJKMNP-TV-Z]{26}$/);
  expect(Date.parse(token.expiresAt) - Date.parse(token.createdAt)).toBe(90 * 86400000);
  expect(token.prefix).toBe(secret.slice(0, secret.length - 39));
  const rows = (await ctx.db.prepare('SELECT * FROM tool_tokens').all()).results;
  expect(rows).toHaveLength(1);
  expect(rows[0]).toHaveProperty('hash', await hashToken(secret));
  const audit = (await ctx.db.prepare('SELECT actor, action, detail FROM audit_log').all<{ actor: string; action: string; detail: string }>()).results;
  expect(audit).toEqual([{ actor: 'owner', action: 'token_create', detail: JSON.stringify({ id: token.id, tool: 'codex', scope: 'draft' }) }]);
  const stored = JSON.stringify({ rows, audit, listed: await listTokens(ctx.db) });
  expect(stored).not.toContain(secret);
  expect(stored).not.toContain(secret.slice(-43));
  expect(JSON.stringify(audit)).not.toContain(token.prefix);
  expect(JSON.stringify(audit)).not.toContain('LABEL_SENTINEL');
  expect(await listTokens(ctx.db)).toEqual([token]);
  expect(token).not.toHaveProperty('hash');
});

it('atomically allows three active tokens per tool, and frees expired or revoked slots', async () => {
  const ctx = setup();
  const results = await Promise.all(Array.from({ length: 4 }, () => ctx.create()));
  expect(results.filter((row) => row.ok)).toHaveLength(3);
  expect(results.filter((row) => !row.ok)).toEqual([{ ok: false, code: 'conflict', fields: { tool: 'limit' } }]);
  expect((await ctx.create({ tool: 'opencode' })).ok).toBe(true);
  const first = results[0];
  if (!first?.ok) throw new Error('create failed');
  expect((await revokeToken(ctx.db, ctx.clock, first.value.token.id)).ok).toBe(true);
  expect((await ctx.create()).ok).toBe(true);
  ctx.setNow(ctx.clock() + 90 * 86400000);
  expect((await ctx.create()).ok).toBe(true);
});

it('disables and re-enables tokens, never re-enables revoked ones, and revokes idempotently', async () => {
  const ctx = setup();
  const created = await ctx.create();
  if (!created.ok) throw new Error('create failed');
  const { token, secret } = created.value;
  expect((await setTokenEnabled(ctx.db, ctx.clock, token.id, false)).ok).toBe(true);
  expect(await authenticateToken(ctx.db, ctx.clock, secret)).toBeNull();
  expect((await setTokenEnabled(ctx.db, ctx.clock, token.id, true)).ok).toBe(true);
  expect(await authenticateToken(ctx.db, ctx.clock, secret)).toMatchObject({ id: token.id });
  const once = await revokeToken(ctx.db, ctx.clock, token.id);
  const count = await ctx.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first();
  ctx.setNow(ctx.clock() + 1000);
  expect(await revokeToken(ctx.db, ctx.clock, token.id)).toEqual(once);
  expect(await ctx.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).toEqual(count);
  expect(await authenticateToken(ctx.db, ctx.clock, secret)).toBeNull();
  expect(await setTokenEnabled(ctx.db, ctx.clock, token.id, true)).toMatchObject({ ok: false, code: 'conflict' });
  expect(await revokeToken(ctx.db, ctx.clock, 'missing')).toMatchObject({ ok: false, code: 'not_found' });
});

it('refuses expiry, wrong-tool and unknown hashes and stamps last use at most once per minute', async () => {
  const ctx = setup();
  const created = await ctx.create();
  if (!created.ok) throw new Error('create failed');
  const { token, secret } = created.value;
  expect(await authenticateToken(ctx.db, ctx.clock, secret)).toMatchObject({ id: token.id });
  const first = await ctx.db.prepare('SELECT last_used_at FROM tool_tokens').first();
  ctx.setNow(ctx.clock() + 59000);
  await authenticateToken(ctx.db, ctx.clock, secret);
  expect(await ctx.db.prepare('SELECT last_used_at FROM tool_tokens').first()).toEqual(first);
  ctx.setNow(ctx.clock() + 1000);
  await authenticateToken(ctx.db, ctx.clock, secret);
  expect(await ctx.db.prepare('SELECT last_used_at FROM tool_tokens').first()).not.toEqual(first);
  await ctx.db.prepare("UPDATE tool_tokens SET tool = 'opencode'").run();
  expect(await authenticateToken(ctx.db, ctx.clock, secret)).toBeNull();
  await ctx.db.prepare("UPDATE tool_tokens SET tool = 'codex'").run();
  expect(await authenticateToken(ctx.db, ctx.clock, generateToken('codex', ctx.random))).toBeNull();
  ctx.setNow(Date.parse(token.expiresAt));
  expect(await authenticateToken(ctx.db, ctx.clock, secret)).toBeNull();
});
