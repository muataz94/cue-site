import { writeAudit } from '../audit';
import { getSettings, type D1Database } from '../db';
import type { AiBinding } from '../env';
import { errorResponse, jsonResponse, readJsonBody } from '../http';
import { importSkill } from '../skill-import';

type Context = {
  db: D1Database;
  fetchFn: typeof fetch;
  ai: AiBinding | undefined;
  now: string;
  nowMs: number;
  random: (n: number) => Uint8Array;
  actor: string;
  ray: string | null;
};

// POST /api/admin/skills/import { url }. Auth, CSRF, the owner rate limit and the body cap already ran in cp.ts. Nothing from
// the URL, the README or the AI reaches an error message or the audit detail: the detail is { id, repo } only.
export async function postSkillImport(req: Request, context: Context): Promise<Response> {
  const read = await readJsonBody(req);
  if (!read.ok) return errorResponse(read.code);
  const keys = Object.keys(read.value);
  if (keys.some((key) => key !== 'url')) return errorResponse('validation_failed', { fields: { body: 'unknown_key' } });
  const settings = await getSettings(context.db);
  if (!settings.ok) return errorResponse('internal');
  const result = await importSkill({
    db: context.db,
    fetchFn: context.fetchFn,
    ai: context.ai,
    clock: () => context.nowMs,
    random: context.random,
    settings: settings.value,
  }, read.value.url);
  if (!result.ok) {
    if (result.code === 'upstream_unavailable') return errorResponse('upstream_unavailable');
    if (result.reason === 'not_found') {
      return jsonResponse(400, { error: { code: 'validation_failed', message: 'Repository not found or private', fields: { url: 'not_found' } } });
    }
    return errorResponse('validation_failed', { fields: { url: result.reason } });
  }
  const { skill } = result;
  await writeAudit(context.db, {
    at: context.now, actor: context.actor, action: 'create', kind: 'skill', targetId: skill.id,
    detail: { id: skill.id, repo: `${skill.repoOwner}/${skill.repoName}` }, ray: context.ray,
  });
  return jsonResponse(result.status, { skill, warnings: result.warnings });
}
