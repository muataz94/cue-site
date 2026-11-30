import {
  createSkill, createTemplate, deleteSkill, deleteTemplate, getPrompt, getSkill, getTemplate,
  getTemplateMedia, listPrompts, listSkills, listTemplates, transition, updatePrompt, updateSkill, updateTemplate,
  type D1Database,
} from '../db';
import { writeAudit } from '../audit';
import { dbErrorResponse, errorResponse, jsonResponse } from '../http';
import { newId } from '../ids';
import { templateLiveMissing } from '../template-live';

type Kind = 'prompt' | 'skill' | 'template';
type Deps = {
  db: D1Database;
  now: string;
  nowMs: number;
  random: (n: number) => Uint8Array;
  actor: string;
  ray: string | null;
};

const own = (value: object, key: string): boolean => Object.hasOwn(value, key);
const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const keysOnly = (value: Record<string, unknown>, allowed: readonly string[]): boolean =>
  Object.keys(value).every((key) => allowed.some((entry) => entry === key));

const skillCreate = [
  'repoOwner', 'repoName', 'displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags', 'licenseSpdx',
  'homepageUrl', 'installCommand', 'placeSkillsPage', 'placeHome', 'language', 'pinned', 'sortOrder',
] as const;
const templateCreate = [
  'slug', 'kind', 'nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'previewUrl', 'downloadUrl',
  'downloadBytes', 'licenseSpdx', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'language',
  'showFrom', 'hideAfter', 'pinned', 'sortOrder',
] as const;
const updateKeys = {
  prompt: ['categoryOverride'],
  skill: ['displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags', 'licenseSpdx', 'homepageUrl', 'installCommand', 'placeSkillsPage', 'placeHome', 'language', 'pinned', 'sortOrder', 'needsCheck'],
  template: ['slug', 'kind', 'nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'previewUrl', 'downloadUrl', 'downloadBytes', 'licenseSpdx', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'language', 'showFrom', 'hideAfter', 'pinned', 'sortOrder', 'needsCheck'],
} as const;

const invalidUnknown = (): Response => errorResponse('validation_failed', { fields: { body: 'unknown_key' } });

async function audit(deps: Deps, action: 'create' | 'update' | 'delete' | 'transition', kind: Kind, id: string, detail: Record<string, unknown>): Promise<void> {
  await writeAudit(deps.db, { at: deps.now, actor: deps.actor, action, kind, targetId: id, detail, ray: deps.ray });
}

export async function listItems(kind: Kind, url: URL, deps: Deps): Promise<Response> {
  const status = url.searchParams.get('status') ?? undefined;
  const cursor = url.searchParams.get('cursor');
  let after: { updatedAt: string; id: string } | undefined;
  if (cursor !== null) {
    const parts = cursor.split(',');
    const updatedAt = parts[0];
    const id = parts[1];
    if (parts.length !== 2 || updatedAt === undefined || id === undefined || updatedAt === '' || id === '') {
      return errorResponse('validation_failed', { fields: { cursor: 'invalid' } });
    }
    after = { updatedAt, id };
  }
  const options = { ...(status === undefined ? {} : { status }), ...(after === undefined ? {} : { after }), limit: 50 };
  const result = kind === 'prompt' ? await listPrompts(deps.db, options)
    : kind === 'skill' ? await listSkills(deps.db, options) : await listTemplates(deps.db, options);
  if (!result.ok) return dbErrorResponse(result);
  const last = result.value.length === 50 ? result.value[49] : undefined;
  const id = last === undefined ? null : 'videoId' in last ? last.videoId : last.id;
  const nextCursor = last === undefined || id === null ? null : `${last.updatedAt},${id}`;
  return jsonResponse(200, { items: result.value, nextCursor });
}

export async function getItem(kind: Kind, id: string, deps: Deps): Promise<Response> {
  if (kind === 'template') {
    const template = await getTemplate(deps.db, id);
    if (!template.ok) return dbErrorResponse(template);
    const media = await getTemplateMedia(deps.db, id);
    if (!media.ok) return dbErrorResponse(media);
    return jsonResponse(200, { item: template.value, media: media.value, live: { missing: templateLiveMissing(template.value, media.value) } });
  }
  if (kind === 'prompt') {
    const prompt = await getPrompt(deps.db, id);
    if (!prompt.ok) return dbErrorResponse(prompt);
    const row = prompt.value;
    const changedSinceApproval = row.hasPrompt && row.approvedSha256 !== null && row.promptSha256 !== row.approvedSha256;
    return jsonResponse(200, { item: row, changedSinceApproval });
  }
  const skill = await getSkill(deps.db, id);
  if (!skill.ok) return dbErrorResponse(skill);
  return jsonResponse(200, { item: skill.value });
}

export async function createItem(kind: 'skill' | 'template', body: Record<string, unknown>, deps: Deps): Promise<Response> {
  const allowed = kind === 'skill' ? skillCreate : templateCreate;
  if (!keysOnly(body, allowed)) return invalidUnknown();
  const id = newId(kind === 'skill' ? 'sk' : 'tp', deps.nowMs, deps.random);
  const source = kind === 'skill'
    ? { ...body, id, factsStatus: 'pending', repoId: null, stars: null, forks: null, pushedAt: null, archived: false, isFork: false, factsFetchedAt: null, needsCheck: [] }
    : { ...body, id, needsCheck: [] };
  const result = kind === 'skill'
    ? await createSkill(deps.db, source, 'owner', deps.now)
    : await createTemplate(deps.db, source, 'owner', deps.now);
  if (!result.ok) return dbErrorResponse(result);
  await audit(deps, 'create', kind, id, { fields: Object.keys(body) });
  return jsonResponse(201, { item: result.value });
}

export async function patchItem(kind: Kind, id: string, body: Record<string, unknown>, deps: Deps): Promise<Response> {
  if (!keysOnly(body, ['rev', 'fields']) || !own(body, 'rev') || !own(body, 'fields')) return invalidUnknown();
  const fields = body.fields;
  if (!plain(fields) || !keysOnly(fields, updateKeys[kind])) return invalidUnknown();
  const result = kind === 'prompt' ? await updatePrompt(deps.db, id, body.rev, fields, deps.now)
    : kind === 'skill' ? await updateSkill(deps.db, id, body.rev, fields, deps.now)
      : await updateTemplate(deps.db, id, body.rev, fields, deps.now);
  if (!result.ok) return dbErrorResponse(result);
  await audit(deps, 'update', kind, id, { fields: Object.keys(fields), rev: result.value.rev });
  return jsonResponse(200, { item: result.value });
}

export async function deleteItem(kind: Kind, id: string, body: Record<string, unknown>, deps: Deps): Promise<Response> {
  if (kind === 'prompt') return errorResponse('not_found');
  if (!keysOnly(body, ['rev']) || !own(body, 'rev')) return invalidUnknown();
  const result = kind === 'skill' ? await deleteSkill(deps.db, id, body.rev, deps.now) : await deleteTemplate(deps.db, id, body.rev, deps.now);
  if (!result.ok) return dbErrorResponse(result);
  await audit(deps, 'delete', kind, id, { rev: result.value.rev });
  return jsonResponse(200, result.value);
}

export async function transitionItem(kind: Kind, id: string, body: Record<string, unknown>, deps: Deps): Promise<Response> {
  // approveAnyway is for skills only (13l): any other key, or the key on another kind, is still the generic unknown_key error.
  if (!keysOnly(body, kind === 'skill' ? ['to', 'rev', 'approveAnyway'] : ['to', 'rev']) || !own(body, 'to') || !own(body, 'rev')) return invalidUnknown();
  if (own(body, 'approveAnyway') && typeof body.approveAnyway !== 'boolean') return errorResponse('validation_failed', { fields: { approveAnyway: 'invalid' } });
  // approveAnyway only means something on a move to approved (B29): on any other move it is refused, never silently ignored.
  if (own(body, 'approveAnyway') && body.to !== 'approved') return errorResponse('validation_failed', { fields: { approveAnyway: 'invalid' } });
  const current = kind === 'prompt' ? await getPrompt(deps.db, id)
    : kind === 'skill' ? await getSkill(deps.db, id) : await getTemplate(deps.db, id);
  if (!current.ok) return dbErrorResponse(current);
  // A skill without a known licence is approved only on purpose.
  if (kind === 'skill' && body.to === 'approved' && 'repoOwner' in current.value && current.value.licenseSpdx === null && body.approveAnyway !== true) {
    return errorResponse('validation_failed', { fields: { approveAnyway: 'required' } });
  }
  if (kind === 'template' && body.to === 'approved') {
    const template = await getTemplate(deps.db, id);
    if (!template.ok) return dbErrorResponse(template);
    const media = await getTemplateMedia(deps.db, id);
    if (!media.ok) return dbErrorResponse(media);
    const missing = templateLiveMissing(template.value, media.value);
    if (missing.length > 0) return errorResponse('validation_failed', { fields: Object.fromEntries(missing.map((field) => [field, 'required'])) });
  }
  const result = await transition(deps.db, kind, id, { to: body.to, rev: body.rev, actor: 'owner' }, deps.now);
  if (!result.ok) return dbErrorResponse(result);
  await audit(deps, 'transition', kind, id, { from: current.value.status, to: result.value.status, rev: result.value.rev });
  return jsonResponse(200, { item: result.value });
}
