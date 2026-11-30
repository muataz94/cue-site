import { getTemplate, getTemplateMedia, putMedia, setTemplateMedia, updateTemplate, type D1Database } from '../db';
import { writeAudit } from '../audit';
import { dbErrorResponse, errorResponse, jsonResponse, readBytesBody, readJsonBody } from '../http';
import { sniffImage } from '../image-meta';
import { fetchReleaseAssetSize } from '../release';

type Context = { db: D1Database; now: string; actor: string; ray: string | null; fetchFn: typeof fetch };
const keysOnly = (body: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(body).every((key) => keys.some((entry) => entry === key));

const sha256 = async (bytes: Uint8Array<ArrayBuffer>): Promise<string> => {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

export async function putTemplateMedia(req: Request, id: string, slot: string, rev: unknown, context: Context): Promise<Response> {
  if (slot !== 'desktop' && slot !== 'phone') return errorResponse('not_found');
  const body = await readBytesBody(req, 409600);
  if (!body.ok) return errorResponse(body.code);
  const sniffed = sniffImage(body.bytes, req.headers.get('Content-Type') ?? '');
  if (!sniffed.ok) return errorResponse('validation_failed', { fields: { image: 'invalid' } });
  const sha = await sha256(body.bytes);
  const stored = await putMedia(context.db, { sha256: sha, mime: sniffed.mime, bytes: body.bytes.length, width: sniffed.width, height: sniffed.height, data: body.bytes }, context.now);
  if (!stored.ok) return dbErrorResponse(stored);
  const selected = await setTemplateMedia(context.db, id, rev, slot, sha, context.now);
  if (!selected.ok) return dbErrorResponse(selected);
  await writeAudit(context.db, { at: context.now, actor: context.actor, action: 'media_set', kind: 'template', targetId: id, detail: { slot, sha256: sha, bytes: body.bytes.length }, ray: context.ray });
  const media = await getTemplateMedia(context.db, id);
  if (!media.ok) return dbErrorResponse(media);
  return jsonResponse(200, { item: selected.value, media: media.value });
}

export async function deleteTemplateMedia(req: Request, id: string, slot: string, context: Context): Promise<Response> {
  if (slot !== 'desktop' && slot !== 'phone') return errorResponse('not_found');
  const body = await readJsonBody(req);
  if (!body.ok) return errorResponse(body.code);
  if (!keysOnly(body.value, ['rev']) || !Object.hasOwn(body.value, 'rev')) return errorResponse('validation_failed', { fields: { body: 'unknown_key' } });
  const selected = await setTemplateMedia(context.db, id, body.value.rev, slot, null, context.now);
  if (!selected.ok) return dbErrorResponse(selected);
  await writeAudit(context.db, { at: context.now, actor: context.actor, action: 'media_clear', kind: 'template', targetId: id, detail: { slot }, ray: context.ray });
  const media = await getTemplateMedia(context.db, id);
  if (!media.ok) return dbErrorResponse(media);
  return jsonResponse(200, { item: selected.value, media: media.value });
}

export async function refreshTemplateDownload(req: Request, id: string, context: Context): Promise<Response> {
  const body = await readJsonBody(req);
  if (!body.ok) return errorResponse(body.code);
  if (!keysOnly(body.value, ['rev']) || !Object.hasOwn(body.value, 'rev')) return errorResponse('validation_failed', { fields: { body: 'unknown_key' } });
  const template = await getTemplate(context.db, id);
  if (!template.ok) return dbErrorResponse(template);
  if (template.value.rev !== body.value.rev) return errorResponse('conflict', { current_rev: template.value.rev });
  const fetched = await fetchReleaseAssetSize(context.fetchFn, template.value.downloadUrl, template.value.kind);
  if (!fetched.ok) return fetched.code === 'upstream_unavailable'
    ? errorResponse('upstream_unavailable')
    : errorResponse('validation_failed', { fields: { downloadUrl: fetched.field ?? 'invalid' } });
  const updated = await updateTemplate(context.db, id, body.value.rev, { downloadBytes: fetched.bytes }, context.now);
  if (!updated.ok) return dbErrorResponse(updated);
  await writeAudit(context.db, { at: context.now, actor: context.actor, action: 'download_refresh', kind: 'template', targetId: id, detail: { bytes: fetched.bytes }, ray: context.ray });
  return jsonResponse(200, { item: updated.value });
}
