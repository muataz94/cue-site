import { validateText } from '../../src/lib/cp/validate';
import { constantTimeEqual } from './auth';
import { isoNow } from './clock';
import type { D1Database } from './db';
import { newId } from './ids';

export type Tool = 'claude_code' | 'codex' | 'opencode' | 'gemini_cli';
export type PublicToken = {
  id: string; tool: Tool; label: string; prefix: string; scope: 'read' | 'draft'; enabled: boolean;
  createdAt: string; expiresAt: string; lastUsedAt: string | null; revokedAt: string | null;
};
export type TokenResult<T> = { ok: true; value: T } | {
  ok: false; code: 'validation_failed' | 'conflict' | 'not_found'; fields?: Record<string, string>;
};
type Row = {
  id: string; tool: Tool; label: string; prefix: string; scope: 'read' | 'draft'; enabled: number;
  created_at: string; expires_at: string; last_used_at: string | null; revoked_at: string | null;
};
const SQL = {
  insert: 'INSERT INTO tool_tokens(id, tool, label, prefix, hash, scope, created_at, expires_at) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM tool_tokens WHERE tool = ? AND enabled = 1 AND revoked_at IS NULL AND expires_at > ?) < 3',
  auditCreate: 'INSERT INTO audit_log(at, actor, action, kind, target_id, detail) SELECT ?, \'owner\', \'token_create\', \'token\', ?, ? WHERE EXISTS (SELECT 1 FROM tool_tokens WHERE id = ?)',
  audit: 'INSERT INTO audit_log(at, actor, action, kind, target_id, detail) VALUES(?, \'owner\', ?, \'token\', ?, ?)',
  list: 'SELECT id, tool, label, prefix, scope, enabled, created_at, expires_at, last_used_at, revoked_at FROM tool_tokens ORDER BY created_at DESC, id DESC',
  get: 'SELECT id, tool, label, prefix, scope, enabled, created_at, expires_at, last_used_at, revoked_at FROM tool_tokens WHERE id = ?',
  enable: 'UPDATE tool_tokens SET enabled = ? WHERE id = ? AND revoked_at IS NULL AND (enabled = 1 OR ? = 0 OR expires_at <= ? OR (SELECT COUNT(*) FROM tool_tokens active WHERE active.tool = tool_tokens.tool AND active.enabled = 1 AND active.revoked_at IS NULL AND active.expires_at > ?) < 3) RETURNING *',
  revoke: 'UPDATE tool_tokens SET enabled = 0, revoked_at = ? WHERE id = ? AND revoked_at IS NULL RETURNING *',
  auth: 'SELECT * FROM tool_tokens WHERE hash = ?',
  used: 'UPDATE tool_tokens SET last_used_at = ? WHERE id = ? AND (last_used_at IS NULL OR last_used_at <= ?)',
};
const isTool = (value: unknown): value is Tool =>
  value === 'claude_code' || value === 'codex' || value === 'opencode' || value === 'gemini_cli';
const publicToken = (row: Row): PublicToken => ({
  id: row.id, tool: row.tool, label: row.label, prefix: row.prefix, scope: row.scope, enabled: row.enabled === 1,
  createdAt: row.created_at, expiresAt: row.expires_at, lastUsedAt: row.last_used_at, revokedAt: row.revoked_at,
});
const invalid = (field: string, rule = 'invalid'): TokenResult<never> => ({ ok: false, code: 'validation_failed', fields: { [field]: rule } });

export function parseToken(text: unknown): { tool: Tool } | null {
  if (typeof text !== 'string') return null;
  const match = /^cue_(claude_code|codex|opencode|gemini_cli)_[A-Za-z0-9_-]{43}$/.exec(text);
  return match !== null && match[0] === text && isTool(match[1]) ? { tool: match[1] } : null;
}

export function generateToken(tool: string, random: (length: number) => Uint8Array): string {
  if (!isTool(tool)) throw new Error('invalid_tool');
  const bytes = random(32);
  if (bytes.length !== 32) throw new Error('random_length');
  const secret = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `cue_${tool}_${secret}`;
}

export async function hashToken(token: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function createToken(
  db: D1Database, clock: () => number, random: (length: number) => Uint8Array, input: Record<string, unknown>,
): Promise<TokenResult<{ token: PublicToken; secret: string }>> {
  if (Object.keys(input).some((key) => !['tool', 'label', 'scope'].includes(key))) return invalid('body', 'unknown_key');
  if (!isTool(input.tool)) return invalid('tool');
  const label = validateText(input.label, { max: 40, singleLine: true });
  if (!label.ok) return invalid('label', label.error === 'too_long' ? 'too_long' : 'invalid');
  if (input.scope !== 'read' && input.scope !== 'draft') return invalid('scope');
  const epoch = clock();
  const now = isoNow(epoch);
  const secret = generateToken(input.tool, random);
  const id = 'tk_' + newId('sk', epoch, random).slice(3);
  const prefix = secret.slice(0, secret.length - 39);
  const hash = await hashToken(secret);
  const writes = await db.batch([
    db.prepare(SQL.insert).bind(id, input.tool, label.value, prefix, hash, input.scope, now, isoNow(epoch + 90 * 86400000), input.tool, now),
    db.prepare(SQL.auditCreate).bind(now, id, JSON.stringify({ id, tool: input.tool, scope: input.scope }), id),
  ]);
  if (writes[0]?.meta.changes !== 1) return { ok: false, code: 'conflict', fields: { tool: 'limit' } };
  const row = await db.prepare(SQL.get).bind(id).first<Row>();
  if (row === null) throw new Error('internal');
  return { ok: true, value: { token: publicToken(row), secret } };
}

export async function listTokens(db: D1Database): Promise<PublicToken[]> {
  return (await db.prepare(SQL.list).all<Row>()).results.map(publicToken);
}

export async function setTokenEnabled(db: D1Database, clock: () => number, id: string, enabled: unknown): Promise<TokenResult<PublicToken>> {
  if (typeof enabled !== 'boolean') return invalid('enabled');
  const current = await db.prepare(SQL.get).bind(id).first<Row>();
  if (current === null) return { ok: false, code: 'not_found' };
  if (current.revoked_at !== null) return { ok: false, code: 'conflict' };
  const now = isoNow(clock());
  const row = await db.prepare(SQL.enable).bind(Number(enabled), id, Number(enabled), now, now).first<Row>();
  if (row === null) return { ok: false, code: 'conflict' };
  await db.prepare(SQL.audit).bind(now, 'token_update', id, JSON.stringify({ id, enabled })).run();
  return { ok: true, value: publicToken(row) };
}

export async function revokeToken(db: D1Database, clock: () => number, id: string): Promise<TokenResult<PublicToken>> {
  const now = isoNow(clock());
  const changed = await db.prepare(SQL.revoke).bind(now, id).first<Row>();
  const row = changed ?? await db.prepare(SQL.get).bind(id).first<Row>();
  if (row === null) return { ok: false, code: 'not_found' };
  if (changed !== null) await db.prepare(SQL.audit).bind(now, 'token_update', id, JSON.stringify({ id, enabled: false })).run();
  return { ok: true, value: publicToken(row) };
}

export async function authenticateToken(db: D1Database, clock: () => number, token: unknown): Promise<PublicToken | null> {
  const parsed = parseToken(token);
  if (parsed === null || typeof token !== 'string') return null;
  const hash = await hashToken(token);
  const row = await db.prepare(SQL.auth).bind(hash).first<Row & { hash: string }>();
  const stored = row?.hash ?? '0'.repeat(64);
  const matches = constantTimeEqual(stored, hash);
  const epoch = clock();
  const now = isoNow(epoch);
  if (row === null || !matches || row.tool !== parsed.tool || row.enabled !== 1 || row.revoked_at !== null || row.expires_at <= now) return null;
  await db.prepare(SQL.used).bind(now, row.id, isoNow(epoch - 60000)).run();
  return publicToken(row);
}
