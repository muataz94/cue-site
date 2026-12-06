import { parseGithubRepoUrl, TEMPLATE_CATEGORIES, validateHttpsUrl, validateReleaseUrl, validateSpdx, validateTags, validateText } from '../../src/lib/cp/validate';
import { parseCpSite } from '../../src/lib/cp/site-data';
import { createSkill, createTemplate, deleteSkill, deleteTemplate, getSkill, getTemplate, getTemplateMedia, toCpSkill, toCpTemplate, updateSkill, updateTemplate, type D1Database, type DbErrorCode, type DbResult, type SkillRow, type TemplateRow } from './db';
import { buildExport } from './export';
import { isoNow } from './clock';
import { newId } from './ids';
import { hitRateLimit } from './ratelimit';

type Deps = { db: D1Database; clock: () => number; random: (length: number) => Uint8Array };
type Kind = 'prompt' | 'skill' | 'template';
type Action = 'create' | 'update' | 'delete';
type ProposalRow = {
  id: string; kind: Kind; target_id: string | null; action: Action; base_rev: number | null;
  payload: string; reason: string | null; status: string; token_id: string; created_at: string; decided_at: string | null;
};
export type ProposalResult<T> = { ok: true; value: T } | {
  ok: false; code: 'validation_failed' | 'conflict' | 'not_found' | 'rate_limited'; fields?: Record<string, string>; current_rev?: number;
};
const SQL = {
  taken: 'SELECT id FROM skills WHERE lower(repo_owner) = lower(?) AND lower(repo_name) = lower(?) AND deleted_at IS NULL LIMIT 1',
  insert: 'INSERT INTO proposals(id, kind, target_id, action, base_rev, payload, reason, status, token_id, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, \'pending\', ?, ?)',
  own: 'SELECT * FROM proposals WHERE id = ? AND token_id = ?',
  list: 'SELECT * FROM proposals WHERE token_id = ? AND (? IS NULL OR status = ?) AND (? IS NULL OR id > ?) ORDER BY id LIMIT 51',
  withdraw: 'UPDATE proposals SET status = \'withdrawn\', decided_at = ? WHERE id = ? AND token_id = ? AND status = \'pending\'',
  audit: 'INSERT INTO audit_log(at, actor, action, kind, target_id, detail) VALUES(?, ?, ?, ?, ?, ?)',
  auditWithdraw: 'INSERT INTO audit_log(at, actor, action, kind, target_id, detail) SELECT ?, ?, \'proposal_withdraw\', kind, id, json_object(\'id\', id, \'kind\', kind, \'action\', \'withdraw\') FROM proposals WHERE id = ? AND token_id = ? AND changes() = 1',
  claim: 'UPDATE proposals SET status = \'approved\', decided_at = ? WHERE id = ? AND status = \'pending\' AND EXISTS (SELECT 1 FROM tool_tokens WHERE tool_tokens.id = proposals.token_id AND tool_tokens.revoked_at IS NULL) RETURNING *',
  restore: 'UPDATE proposals SET status = \'pending\', decided_at = NULL WHERE id = ? AND status = \'approved\' AND decided_at = ?',
  conflict: 'UPDATE proposals SET status = \'conflict\' WHERE id = ? AND status = \'approved\' AND decided_at = ?',
  reject: 'UPDATE proposals SET status = \'rejected\', decided_at = ? WHERE id = ? AND status = \'pending\' RETURNING *',
};
const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const skillFields = ['displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags'];
const templateFields = ['nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'previewUrl', 'downloadUrl', 'licenseSpdx'];
const createFields = ['repoOwner', 'repoName', 'slug', 'kind'];
const deniedFields = ['status', 'placeHome', 'place_home', 'placeSkillsPage', 'placeTemplatesPage', 'placeCategory', 'placeSearch', 'language', 'showFrom', 'hideAfter', 'pinned', 'sortOrder', 'autoPublish', 'auto_publish', 'media', 'installCommand', 'homepageUrl', 'id', 'repoId', 'factsStatus', 'factsFetchedAt', 'needsCheck', 'createdBy'];
const invalid = (field: string, rule = 'invalid'): ProposalResult<never> => ({ ok: false, code: 'validation_failed', fields: { [field]: rule } });
const publicProposal = (row: ProposalRow) => {
  const fields: unknown = JSON.parse(row.payload);
  if (!plain(fields)) throw new Error('internal');
  return {
    id: row.id, kind: row.kind, targetId: row.target_id, action: row.action, baseRev: row.base_rev,
    fields, reason: row.reason, status: row.status, createdAt: row.created_at, decidedAt: row.decided_at,
  };
};

export async function liveTokenItems(db: D1Database, now: string, kind: Kind): Promise<Record<string, unknown>[]> {
  const exported = await buildExport(db, now);
  if (!exported.ok) throw new Error('internal');
  const site = parseCpSite(exported.text);
  const rows = kind === 'prompt' ? site.prompts : kind === 'skill' ? site.skills : site.templates;
  return rows.map((row) => ({ ...row }));
}

// listSkills/listTemplates return at most 50 rows; page with their own after cursor (one query per 50 rows).
export async function allRows<T extends { id: string; updatedAt: string }>(
  list: (db: D1Database, options: { after?: { updatedAt: string; id: string } }) => Promise<DbResult<T[]>>, db: D1Database,
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const last = rows[rows.length - 1];
    const page = await list(db, last === undefined ? {} : { after: { updatedAt: last.updatedAt, id: last.id } });
    if (!page.ok) throw new Error('internal');
    rows.push(...page.value);
    if (page.value.length < 50) return rows;
  }
}

export async function getTokenItem(db: D1Database, clock: () => number, tokenId: string, kind: Kind, id: unknown): Promise<Record<string, unknown> | null> {
  if (kind === 'skill') {
    const selected = await getSkill(db, id);
    if (!selected.ok) return null;
    if (selected.value.createdBy === `token:${tokenId}`) return { ...toCpSkill(selected.value), status: selected.value.status, needsCheck: selected.value.needsCheck };
  }
  if (kind === 'template') {
    const selected = await getTemplate(db, id);
    if (!selected.ok) return null;
    if (selected.value.createdBy === `token:${tokenId}`) {
      const media = await getTemplateMedia(db, id);
      return media.ok ? { ...toCpTemplate(selected.value, media.value), status: selected.value.status, needsCheck: selected.value.needsCheck } : null;
    }
  }
  return (await liveTokenItems(db, isoNow(clock()), kind)).find((row) => row.id === id) ?? null;
}

function validateFields(kind: 'skill' | 'template', action: 'create' | 'update', source: unknown, current: Record<string, unknown> | null): ProposalResult<Record<string, unknown>> {
  if (!plain(source)) return invalid('fields');
  const allowed = kind === 'skill' ? [...skillFields, ...(action === 'create' ? ['repoOwner', 'repoName'] : [])]
    : [...templateFields, ...(action === 'create' ? ['slug', 'kind'] : [])];
  for (const key of Object.keys(source)) {
    if (!allowed.includes(key)) return invalid([...skillFields, ...templateFields, ...createFields, ...deniedFields].includes(key) ? key : 'body', 'unknown_key');
  }
  if (action === 'create') {
    for (const key of kind === 'skill' ? ['repoOwner', 'repoName', 'displayName'] : ['slug', 'kind', 'category']) {
      if (!Object.hasOwn(source, key)) return invalid(key, 'required');
    }
  }
  if (kind === 'skill' && action === 'create') {
    const login = source.repoOwner;
    const name = source.repoName;
    if (typeof login !== 'string') return invalid('repoOwner');
    if (typeof name !== 'string') return invalid('repoName');
    const parsed = parseGithubRepoUrl(`https://github.com/${login}/${name}`);
    if (parsed === null || parsed.owner !== login || parsed.repo !== name) return { ok: false, code: 'validation_failed', fields: { repoOwner: 'invalid', repoName: 'invalid' } };
  }
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (key === 'repoOwner' || key === 'repoName') { cleaned[key] = value; continue; }
    if (key === 'kind') {
      if (value !== 'own' && value !== 'curated') return invalid(key);
      cleaned[key] = value; continue;
    }
    if (key === 'category') {
      if (kind === 'template' ? !TEMPLATE_CATEGORIES.some((entry) => entry === value) : !validateTags([value]).ok) return invalid(key);
      cleaned[key] = value; continue;
    }
    if (key === 'tags') {
      const checked = validateTags(value);
      if (!checked.ok) return invalid(key);
      cleaned[key] = checked.value; continue;
    }
    if (value === null && key !== 'displayName' && key !== 'slug') { cleaned[key] = null; continue; }
    if (key === 'licenseSpdx' || key === 'previewUrl' || key === 'downloadUrl') {
      const downloadKind = action === 'create' ? source.kind : current?.kind;
      if (key === 'downloadUrl' && downloadKind !== 'own' && downloadKind !== 'curated') return invalid('kind');
      const checked = key === 'licenseSpdx' ? validateSpdx(value) : key === 'previewUrl' ? validateHttpsUrl(value)
        : validateReleaseUrl(value, downloadKind === 'own' ? 'own' : 'curated');
      if (!checked.ok) return invalid(key);
      cleaned[key] = checked.value; continue;
    }
    const singleLine = key === 'displayName' || key === 'nameEn' || key === 'nameAr' || key === 'slug';
    const checked = validateText(value, { max: key === 'slug' ? 64 : singleLine ? 80 : 280, singleLine });
    if (!checked.ok) return invalid(key);
    if (key === 'slug' && (checked.value !== value || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(checked.value))) return invalid(key);
    cleaned[key] = checked.value;
  }
  return { ok: true, value: cleaned };
}

export async function auditTokenWrite(db: D1Database, now: string, tokenId: string, action: 'mcp_import', id: string, kind: 'skill'): Promise<void> {
  await db.prepare(SQL.audit).bind(now, `token:${tokenId}`, action, kind, id, JSON.stringify({ id, kind, action: 'import' })).run();
}

export async function createProposal(deps: Deps, tokenId: string, input: Record<string, unknown>): Promise<ProposalResult<{ proposal: ReturnType<typeof publicProposal> }>> {
  const kind = input.kind;
  const action = input.action;
  if (kind !== 'skill' && kind !== 'template') return invalid('kind');
  if (action !== 'create' && action !== 'update' && action !== 'delete') return invalid('action');
  let current: Record<string, unknown> | null = null;
  if (action !== 'create') {
    current = await getTokenItem(deps.db, deps.clock, tokenId, kind, input.id);
    if (current === null) return { ok: false, code: 'not_found' };
    if (typeof current.rev !== 'number') throw new Error('internal');
    if (action === 'update' && (typeof input.base_rev !== 'number' || !Number.isSafeInteger(input.base_rev) || input.base_rev < 1)) return invalid('base_rev');
    if (action === 'update' && input.base_rev !== current.rev) return { ok: false, code: 'conflict', current_rev: current.rev };
  }
  let fields: Record<string, unknown> = {};
  let reason: string | null = null;
  if (action === 'delete') {
    const checked = validateText(input.reason, { max: 500, singleLine: false });
    if (!checked.ok) return invalid('reason');
    reason = checked.value;
  } else {
    const checked = validateFields(kind, action, input.fields, current);
    if (!checked.ok) return checked;
    fields = checked.value;
    if (kind === 'skill' && action === 'create') {
      const login = fields.repoOwner;
      const name = fields.repoName;
      if (typeof login !== 'string' || typeof name !== 'string') return invalid('repoOwner');
      if (await deps.db.prepare(SQL.taken).bind(login, name).first() !== null) return invalid('repoName', 'taken');
    }
  }
  const payload = JSON.stringify(fields);
  if (new TextEncoder().encode(payload).length > 65536) return invalid('fields', 'too_long');
  const epoch = deps.clock();
  const limited = await hitRateLimit(deps.db, `prop:${tokenId}`, 30, 86400, Math.floor(epoch / 1000));
  if (!limited.ok) return { ok: false, code: 'rate_limited' };
  const id = 'pr_' + newId('sk', epoch, deps.random).slice(3);
  const now = isoNow(epoch);
  const target = action === 'create' ? null : input.id;
  const rev = current?.rev ?? null;
  if (target !== null && typeof target !== 'string') return invalid('id');
  if (rev !== null && typeof rev !== 'number') throw new Error('internal');
  await deps.db.batch([
    deps.db.prepare(SQL.insert).bind(id, kind, target, action, rev, payload, reason, tokenId, now),
    deps.db.prepare(SQL.audit).bind(now, `token:${tokenId}`, 'proposal_create', kind, id, JSON.stringify({ id, kind, action })),
  ]);
  const row = await deps.db.prepare(SQL.own).bind(id, tokenId).first<ProposalRow>();
  if (row === null) throw new Error('internal');
  return { ok: true, value: { proposal: publicProposal(row) } };
}

export async function listMyProposals(db: D1Database, tokenId: string, input: Record<string, unknown>): Promise<ProposalResult<{ items: ReturnType<typeof publicProposal>[]; nextCursor: string | null }>> {
  const status = input.status ?? null;
  const cursor = input.cursor ?? null;
  if (status !== null && !['pending', 'approved', 'rejected', 'conflict', 'withdrawn'].some((value) => value === status)) return invalid('status');
  if (cursor !== null && (typeof cursor !== 'string' || cursor.length !== 29 || !/^pr_[0-9A-HJKMNP-TV-Z]{26}$/.test(cursor))) return invalid('cursor');
  if (status !== null && typeof status !== 'string') return invalid('status');
  const rows = (await db.prepare(SQL.list).bind(tokenId, status, status, cursor, cursor).all<ProposalRow>()).results;
  return { ok: true, value: { items: rows.slice(0, 50).map(publicProposal), nextCursor: rows.length > 50 ? rows[49]?.id ?? null : null } };
}

export async function withdrawProposal(deps: Deps, tokenId: string, id: unknown): Promise<ProposalResult<{ proposal: ReturnType<typeof publicProposal> }>> {
  if (typeof id !== 'string') return invalid('id');
  const now = isoNow(deps.clock());
  const writes = await deps.db.batch([
    deps.db.prepare(SQL.withdraw).bind(now, id, tokenId),
    deps.db.prepare(SQL.auditWithdraw).bind(now, `token:${tokenId}`, id, tokenId),
  ]);
  if (writes[0]?.meta.changes !== 1) return { ok: false, code: 'not_found' };
  const row = await deps.db.prepare(SQL.own).bind(id, tokenId).first<ProposalRow>();
  if (row === null) throw new Error('internal');
  return { ok: true, value: { proposal: publicProposal(row) } };
}

const applyError = (result: { code: DbErrorCode; field?: string; currentRev?: number }): ProposalResult<never> => {
  if (result.code === 'duplicate') return { ok: false, code: 'conflict' };
  if (result.code === 'conflict') return { ok: false, code: 'conflict', current_rev: result.currentRev };
  if (result.code === 'not_found') return { ok: false, code: 'not_found' };
  return invalid(result.field ?? 'body', result.code === 'guard_failed' ? 'required' : 'invalid');
};

async function auditDecision(db: D1Database, now: string, row: ProposalRow, action: 'proposal_approve' | 'proposal_reject', target: string | null, noteLength: number | undefined): Promise<void> {
  const detail = { id: row.id, kind: row.kind, action: row.action, target_id: target, ...(noteLength === undefined ? {} : { noteLength }) };
  await db.prepare(SQL.audit).bind(now, 'owner', action, row.kind, target, JSON.stringify(detail)).run();
}

export async function approveProposal(deps: Deps, id: string, noteLength?: number): Promise<ProposalResult<{ proposal: ReturnType<typeof publicProposal>; item: unknown }>> {
  const epoch = deps.clock();
  const now = isoNow(epoch);
  const row = await deps.db.prepare(SQL.claim).bind(now, id).first<ProposalRow>();
  if (row === null) return { ok: false, code: 'conflict' };
  const restore = async () => { await deps.db.prepare(SQL.restore).bind(id, now).run(); };
  let target = row.target_id;
  let applied: DbResult<SkillRow | TemplateRow | { rev: number }>;
  try {
    if (row.kind !== 'skill' && row.kind !== 'template') { await restore(); return invalid('kind'); }
    const payload: unknown = JSON.parse(row.payload);
    if (!plain(payload)) { await restore(); return invalid('fields'); }
    if (row.action === 'create') {
      const checked = validateFields(row.kind, 'create', payload, null);
      if (!checked.ok) { await restore(); return checked; }
      target = newId(row.kind === 'skill' ? 'sk' : 'tp', epoch, deps.random);
      applied = row.kind === 'skill'
        ? await createSkill(deps.db, { ...checked.value, id: target }, `token:${row.token_id}`, now)
        : await createTemplate(deps.db, { ...checked.value, id: target }, `token:${row.token_id}`, now);
    } else {
      const current = row.kind === 'skill' ? await getSkill(deps.db, target) : await getTemplate(deps.db, target);
      if (!current.ok) { await restore(); return applyError(current); }
      const baseRev = row.base_rev;
      if (row.action === 'update') {
        const checked = validateFields(row.kind, 'update', payload, { ...current.value });
        if (!checked.ok) { await restore(); return checked; }
        applied = row.kind === 'skill' ? await updateSkill(deps.db, target, baseRev, checked.value, now) : await updateTemplate(deps.db, target, baseRev, checked.value, now);
      } else {
        applied = row.kind === 'skill' ? await deleteSkill(deps.db, target, baseRev, now) : await deleteTemplate(deps.db, target, baseRev, now);
      }
    }
  } catch {
    await restore();
    throw new Error('internal');
  }
  if (!applied.ok) {
    if (applied.code === 'conflict') {
      await deps.db.prepare(SQL.conflict).bind(id, now).run();
      await auditDecision(deps.db, now, row, 'proposal_approve', target, noteLength);
    } else await restore();
    return applyError(applied);
  }
  await auditDecision(deps.db, now, row, 'proposal_approve', target, noteLength);
  return { ok: true, value: { proposal: publicProposal(row), item: applied.value } };
}

export async function rejectProposal(deps: Deps, id: string, noteLength?: number): Promise<ProposalResult<{ proposal: ReturnType<typeof publicProposal> }>> {
  const now = isoNow(deps.clock());
  const row = await deps.db.prepare(SQL.reject).bind(now, id).first<ProposalRow>();
  if (row === null) return { ok: false, code: 'conflict' };
  await auditDecision(deps.db, now, row, 'proposal_reject', row.target_id, noteLength);
  return { ok: true, value: { proposal: publicProposal(row) } };
}
