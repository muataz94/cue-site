import { getPrompt, getSettings, getSkill, getTemplate, transition, type D1Database, type PromptRow } from './db';
import { writeAudit } from './audit';
import { parseCpSite } from '../../src/lib/cp/site-data';

export const ITEMS_URL = 'https://raw.githubusercontent.com/muataz94/cue-site/main/data/items.json';
export const SITE_URL = 'https://raw.githubusercontent.com/muataz94/cue-site/main/data/cp/site.json';

export type SyncRun = {
  status: 'ok' | 'no_change' | 'error';
  found: number;
  added: number;
  updated: number;
  errorCode: null | 'upstream_unavailable' | 'too_large' | 'invalid_items' | 'invalid_site';
};
type FetchText = (url: string) => Promise<{ ok: true; text: string } | { ok: false; code: 'upstream_unavailable' | 'too_large' }>;

const SQL = {
  promptInsert: 'INSERT INTO prompts(video_id, title, has_prompt, prompt_sha256, approved_sha256, category, category_override, published_at, status, rev, published_rev, first_seen_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, NULL, ?, ?)',
  promptUpdate: 'UPDATE prompts SET title = ?, has_prompt = ?, prompt_sha256 = ?, approved_sha256 = COALESCE(?, approved_sha256), category = ?, published_at = ?, status = ?, rev = rev + 1, updated_at = ? WHERE video_id = ? AND rev = ?',
  runInsert: 'INSERT INTO sync_runs(source, started_at, finished_at, status, found, added, updated, error_code) VALUES(?, ?, ?, ?, ?, ?, ?, ?)',
} as const;

type Item = {
  id: string;
  title: string;
  prompt: string;
  category: PromptRow['category'];
  publishedAt: string;
  hidden: boolean;
};

const ITEM_KEYS = ['id', 'title', 'prompt', 'model', 'category', 'views', 'publishedAt', 'url', 'thumb', 'hidden'] as const;
const CATEGORIES = ['ugc', 'product', 'portrait', 'asmr', 'wildlife', 'other'] as const;
const plain = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
const category = (value: unknown): value is PromptRow['category'] =>
  typeof value === 'string' && CATEGORIES.some((entry) => entry === value);

const parseItems = (text: string): Item[] | null => {
  if (new TextEncoder().encode(text).length > 1048576 || !text.endsWith('\n') || text.endsWith('\n\n') || text.includes('\r')) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  const ids = new Set<string>();
  const result: Item[] = [];
  for (const value of parsed) {
    if (!plain(value) || Object.keys(value).join(',') !== ITEM_KEYS.join(',')) return null;
    const id = value.id;
    if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(id) || ids.has(id)) return null;
    if (typeof value.title !== 'string' || [...value.title].length < 1 || [...value.title].length > 200) return null;
    if (typeof value.prompt !== 'string' || (typeof value.model !== 'string' && value.model !== null) || !category(value.category)) return null;
    if (typeof value.views !== 'number' || !Number.isSafeInteger(value.views) || value.views < 0) return null;
    if (typeof value.publishedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value.publishedAt)) return null;
    if (value.url !== `https://www.youtube.com/watch?v=${id}` || value.thumb !== `https://i.ytimg.com/vi/${id}/hqdefault.jpg` || typeof value.hidden !== 'boolean') return null;
    ids.add(id);
    result.push({ id, title: value.title, prompt: value.prompt, category: value.category, publishedAt: value.publishedAt, hidden: value.hidden });
  }
  return result;
};

const digest = async (text: string): Promise<string> => {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

const finishRun = async (db: D1Database, source: 'youtube' | 'publish_check', started: string, run: SyncRun): Promise<void> => {
  await db.prepare(SQL.runInsert).bind(source, started, started, run.status, run.found, run.added, run.updated, run.errorCode).run();
  await writeAudit(db, {
    at: started, actor: 'system', action: source === 'youtube' ? 'sync_run' : 'publish_check', kind: null,
    targetId: null, detail: { status: run.status, found: run.found, added: run.added, updated: run.updated, errorCode: run.errorCode }, ray: null,
  });
};

const failed = (code: SyncRun['errorCode']): SyncRun => ({ status: 'error', found: 0, added: 0, updated: 0, errorCode: code });

async function syncYoutube(fetchText: FetchText, db: D1Database, now: string): Promise<SyncRun> {
  const fetched = await fetchText(ITEMS_URL);
  if (!fetched.ok) {
    const run = failed(fetched.code);
    await finishRun(db, 'youtube', now, run);
    return run;
  }
  const items = parseItems(fetched.text);
  if (items === null) {
    const run = failed('invalid_items');
    await finishRun(db, 'youtube', now, run);
    return run;
  }
  const settings = await getSettings(db);
  if (!settings.ok) throw new Error('internal');
  let added = 0;
  let updated = 0;
  let found = 0;
  for (const item of items) {
    if (item.hidden) continue;
    found += 1;
    const sha = item.prompt === '' ? null : await digest(item.prompt);
    const current = await getPrompt(db, item.id);
    if (!current.ok && current.code === 'not_found') {
      const status = sha === null ? 'draft' : settings.value.youtubeAutoPublish ? 'approved' : 'pending_review';
      await db.prepare(SQL.promptInsert).bind(
        item.id, item.title, Number(sha !== null), sha, status === 'approved' ? sha : null,
        item.category, item.publishedAt, status, now, now,
      ).run();
      added += 1;
      continue;
    }
    if (!current.ok) throw new Error('internal');
    const row = current.value;
    if (row.title === item.title && row.hasPrompt === (sha !== null) && row.promptSha256 === sha && row.category === item.category && row.publishedAt === item.publishedAt) continue;
    let status = row.status;
    if (status === 'draft' && sha !== null) status = settings.value.youtubeAutoPublish ? 'approved' : 'pending_review';
    else if (status === 'pending_review' && sha === null) status = 'draft';
    else if (status === 'published') status = 'approved';
    const result = await db.prepare(SQL.promptUpdate).bind(
      item.title, Number(sha !== null), sha, row.status === 'draft' && status === 'approved' ? sha : null,
      item.category, item.publishedAt, status, now, item.id, row.rev,
    ).run();
    if (result.meta.changes === 1) updated += 1;
  }
  const run: SyncRun = { status: added === 0 && updated === 0 ? 'no_change' : 'ok', found, added, updated, errorCode: null };
  await finishRun(db, 'youtube', now, run);
  return run;
}

async function publishCheck(fetchText: FetchText, db: D1Database, now: string): Promise<SyncRun> {
  const fetched = await fetchText(SITE_URL);
  if (!fetched.ok) {
    const run = failed(fetched.code);
    await finishRun(db, 'publish_check', now, run);
    return run;
  }
  let site;
  try {
    site = parseCpSite(fetched.text);
  } catch {
    const run = failed('invalid_site');
    await finishRun(db, 'publish_check', now, run);
    return run;
  }
  let updated = 0;
  const entries = [
    ...site.prompts.map((entry) => ({ kind: 'prompt' as const, id: entry.id, rev: entry.rev })),
    ...site.skills.map((entry) => ({ kind: 'skill' as const, id: entry.id, rev: entry.rev })),
    ...site.templates.map((entry) => ({ kind: 'template' as const, id: entry.id, rev: entry.rev })),
  ];
  for (const entry of entries) {
    const current = entry.kind === 'prompt' ? await getPrompt(db, entry.id) : entry.kind === 'skill' ? await getSkill(db, entry.id) : await getTemplate(db, entry.id);
    if (!current.ok || current.value.status !== 'approved' || current.value.rev !== entry.rev) continue;
    const result = await transition(db, entry.kind, entry.id, { to: 'published', rev: entry.rev, actor: 'system' }, now);
    if (result.ok) updated += 1;
  }
  const run: SyncRun = { status: updated === 0 ? 'no_change' : 'ok', found: entries.length, added: 0, updated, errorCode: null };
  await finishRun(db, 'publish_check', now, run);
  return run;
}

export async function syncFromMain(fetchText: FetchText, db: D1Database, now: string): Promise<{ youtube: SyncRun; publishCheck: SyncRun }> {
  return { youtube: await syncYoutube(fetchText, db, now), publishCheck: await publishCheck(fetchText, db, now) };
}
