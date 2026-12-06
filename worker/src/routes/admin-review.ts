import { getPrompt, listSkills, listTemplates, type D1Database } from '../db';
import { jsonResponse } from '../http';
import { allRows } from '../proposals';

const SQL = {
  prompts: 'SELECT video_id AS id, title AS summary, status, rev, updated_at FROM prompts WHERE status = \'pending_review\' ORDER BY updated_at DESC, video_id DESC',
  skills: 'SELECT id, display_name AS summary, status, rev, updated_at FROM skills WHERE status = \'pending_review\' AND deleted_at IS NULL ORDER BY updated_at DESC, id DESC',
  templates: 'SELECT id, COALESCE(name_en, name_ar, slug) AS summary, status, rev, updated_at FROM templates WHERE status = \'pending_review\' AND deleted_at IS NULL ORDER BY updated_at DESC, id DESC',
  changed: 'SELECT video_id AS id, rev FROM prompts WHERE has_prompt = 1 AND approved_sha256 IS NOT NULL AND prompt_sha256 <> approved_sha256 ORDER BY updated_at DESC, video_id DESC',
  proposals: 'SELECT id, kind, action, target_id, base_rev, payload, created_at FROM proposals WHERE status = \'pending\' ORDER BY created_at, id LIMIT 201',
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
  const needs = (kind: string) => rows.some((row) => row.kind === kind && row.target_id !== null);
  const targets = new Map<string, Record<string, unknown>>();
  if (needs('skill')) for (const row of await allRows(listSkills, db)) targets.set(`skill:${row.id}`, { ...row });
  if (needs('template')) for (const row of await allRows(listTemplates, db)) targets.set(`template:${row.id}`, { ...row });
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
