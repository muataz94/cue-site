import type { D1Database } from './db';

export const AUDIT_ACTIONS = Object.freeze([
  'create', 'update', 'delete', 'transition', 'media_set', 'media_clear', 'download_refresh',
  'setting_update', 'sync_run', 'publish_check',
] as const);
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const SQL = {
  insert: 'INSERT INTO audit_log(at, actor, action, kind, target_id, detail, ray) VALUES(?, ?, ?, ?, ?, ?, ?)',
  list: 'SELECT id, at, actor, action, kind, target_id, detail, ray FROM audit_log ORDER BY id DESC LIMIT 51',
  cursor: 'SELECT id, at, actor, action, kind, target_id, detail, ray FROM audit_log WHERE id < ? ORDER BY id DESC LIMIT 51',
  target: 'SELECT id, at, actor, action, kind, target_id, detail, ray FROM audit_log WHERE target_id = ? ORDER BY id DESC LIMIT 51',
  cursorTarget: 'SELECT id, at, actor, action, kind, target_id, detail, ray FROM audit_log WHERE id < ? AND target_id = ? ORDER BY id DESC LIMIT 51',
} as const;

type AuditInput = {
  at: string;
  actor: string;
  action: AuditAction;
  kind: string | null;
  targetId: string | null;
  detail: Record<string, unknown>;
  ray: string | null;
};

export async function writeAudit(db: D1Database, input: AuditInput): Promise<void> {
  const detail = JSON.stringify(input.detail);
  if (new TextEncoder().encode(detail).length > 4096) throw new Error('audit_detail');
  const ray = typeof input.ray === 'string' && /^[0-9a-f]{16}-[A-Z]{3}$/.test(input.ray) ? input.ray : null;
  await db.prepare(SQL.insert).bind(input.at, input.actor, input.action, input.kind, input.targetId, detail, ray).run();
}

export async function listAudit(
  db: D1Database,
  options: { cursor?: number; target?: string },
): Promise<{ items: Record<string, unknown>[]; nextCursor: number | null }> {
  const statement = options.cursor === undefined
    ? options.target === undefined ? db.prepare(SQL.list) : db.prepare(SQL.target).bind(options.target)
    : options.target === undefined ? db.prepare(SQL.cursor).bind(options.cursor) : db.prepare(SQL.cursorTarget).bind(options.cursor, options.target);
  const rows = (await statement.all<Record<string, unknown>>()).results;
  const items = rows.slice(0, 50).map((row) => ({
    id: Number(row.id), at: String(row.at), actor: String(row.actor), action: String(row.action),
    kind: row.kind === null ? null : String(row.kind), targetId: row.target_id === null ? null : String(row.target_id),
    detail: JSON.parse(String(row.detail)), ray: row.ray === null ? null : String(row.ray),
  }));
  const last = rows.length > 50 ? items[49] : undefined;
  const nextCursor = last !== undefined && typeof last.id === 'number' ? last.id : null;
  return { items, nextCursor };
}
