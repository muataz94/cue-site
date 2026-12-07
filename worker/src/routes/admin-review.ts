import { getPrompt, getSkillsByIds, getTemplatesByIds, type D1Database } from '../db';
import { jsonResponse } from '../http';

const SQL = {
  prompts: 'SELECT video_id AS id, title AS summary, status, rev, updated_at FROM prompts WHERE status = \'pending_review\' ORDER BY updated_at DESC, video_id DESC',
  skills: 'SELECT id, display_name AS summary, status, rev, updated_at FROM skills WHERE status = \'pending_review\' AND deleted_at IS NULL ORDER BY updated_at DESC, id DESC',
  templates: 'SELECT id, COALESCE(name_en, name_ar, slug) AS summary, status, rev, updated_at FROM templates WHERE status = \'pending_review\' AND deleted_at IS NULL ORDER BY updated_at DESC, id DESC',
  changed: 'SELECT video_id AS id, rev FROM prompts WHERE has_prompt = 1 AND approved_sha256 IS NOT NULL AND prompt_sha256 <> approved_sha256 ORDER BY updated_at DESC, video_id DESC',
  proposals: 'SELECT p.id, p.kind, p.action, p.target_id, p.base_rev, p.payload, p.reason, p.created_at, p.token_id, t.label AS token_label, t.tool AS token_tool, t.enabled AS token_enabled, t.revoked_at AS token_revoked_at, t.expires_at AS token_expires_at FROM proposals p JOIN tool_tokens t ON t.id = p.token_id WHERE p.status = \'pending\' ORDER BY p.created_at, p.id LIMIT 201',
} as const;
const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

const entities = (rows: Record<string, unknown>[], kind: string): Record<string, unknown>[] =>
  rows.map((row) => ({
    kind, id: String(row.id), status: String(row.status), rev: Number(row.rev), updatedAt: String(row.updated_at), summary: String(row.summary),
  }));

export async function readReview(db: D1Database): Promise<Response> {
  const prompts = (await db.prepare(SQL.prompts).all<Record<string, unknown>>()).results;
  const skills = (await db.prepare(SQL.skills).all<Record<string, unknown>>()).results;
  const templates = (await db.prepare(SQL.templates).all<Record<string, unknown>>()).results;
  const changed = (await db.prepare(SQL.changed).all<Record<string, unknown>>()).results.map((row) => ({ id: String(row.id), rev: Number(row.rev) }));
  const pending = (await db.prepare(SQL.proposals).all<Record<string, unknown>>()).results;
  const rows = pending.slice(0, 200);
  // A malformed stored target id is skipped (current: null), so one bad row never fails the batch; ids are checked with the same regex the bulk read uses.
  const ids = (kind: string, pattern: RegExp) => [...new Set(rows.filter((row) => row.kind === kind).map((row) => String(row.target_id)).filter((id) => pattern.test(id)))];
  const targets = new Map<string, Record<string, unknown>>();
  const skillIds = ids('skill', /^sk_[0-9A-HJKMNP-TV-Z]{26}$/);
  const templateIds = ids('template', /^tp_[0-9A-HJKMNP-TV-Z]{26}$/);
  if (skillIds.length > 0) {
    const found = await getSkillsByIds(db, skillIds);
    if (!found.ok) throw new Error('internal');
    for (const row of found.value) targets.set(`skill:${row.id}`, { ...row });
  }
  if (templateIds.length > 0) {
    const found = await getTemplatesByIds(db, templateIds);
    if (!found.ok) throw new Error('internal');
    for (const row of found.value) targets.set(`template:${row.id}`, { ...row });
  }
  const proposals = [] as Record<string, unknown>[];
  for (const row of rows) {
    let payload: unknown = {};
    try { payload = JSON.parse(String(row.payload)); } catch { payload = {}; }
    const kind = String(row.kind);
    const targetId = row.target_id === null ? null : String(row.target_id);
    let target: Record<string, unknown> | null = null;
    if (targetId !== null && kind === 'prompt') {
      const prompt = await getPrompt(db, targetId);
      target = prompt.ok ? { ...prompt.value } : null;
    } else if (targetId !== null) target = targets.get(`${kind}:${targetId}`) ?? null;
    const diff = plain(payload) ? Object.keys(payload).map((field) => ({
      field, current: target !== null && Object.hasOwn(target, field) ? target[field] ?? null : null,
      proposed: Object.hasOwn(payload, field) ? payload[field] : null,
    })).filter((entry) => row.action === 'create' || JSON.stringify(entry.current) !== JSON.stringify(entry.proposed)) : [];
    proposals.push({
      id: String(row.id), kind: String(row.kind), action: String(row.action),
      targetId, baseRev: row.base_rev === null ? null : Number(row.base_rev),
      createdAt: String(row.created_at), diff,
      reason: row.reason === null ? null : String(row.reason),
      tokenId: String(row.token_id), tokenLabel: String(row.token_label), tokenTool: String(row.token_tool),
      // No clock here (cp.ts calls readReview(db)); expiry is shown, not compared (PR #35 L-1, B91).
      tokenActive: Number(row.token_enabled) === 1 && row.token_revoked_at === null,
      tokenExpiresAt: row.token_expires_at === null ? null : String(row.token_expires_at),
    });
  }
  return jsonResponse(200, {
    entities: [
      ...entities(prompts, 'prompt'),
      ...entities(skills, 'skill'),
      ...entities(templates, 'template'),
    ],
    changedSinceApproval: changed,
    proposals,
    proposalsTruncated: pending.length > 200,
  });
}
