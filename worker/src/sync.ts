import { allPromptRows, allSkillRows, allTemplateRows, getSettings, publishStatement, type D1Database, type D1PreparedStatement, type PromptRow } from './db';
import { writeAudit } from './audit';
import { parseCpSite } from '../../src/lib/cp/site-data';

export const ITEMS_URL = 'https://raw.githubusercontent.com/muataz94/cue-site/main/data/items.json';
export const SITE_URL = 'https://raw.githubusercontent.com/muataz94/cue-site/main/data/cp/site.json';
export const SYNC_BATCH_STATEMENTS = 100;
export const SCHEDULED_QUERY_BUDGET = 45;
export const SCHEDULED_TAIL_RESERVE = 15;
const SYNC_FIXED_QUERIES = 9;

export function planBatches(statementCount: number, chunkSize: number, queriesLeft: number): number[] {
  const chunks: number[] = [];
  for (let remaining = statementCount; remaining > 0 && chunks.length < queriesLeft; remaining -= chunkSize) {
    chunks.push(Math.min(remaining, chunkSize));
  }
  return chunks;
}

export type SyncRun = {
  status: 'ok' | 'no_change' | 'error';
  found: number;
  added: number;
  updated: number;
  errorCode: null | 'upstream_unavailable' | 'too_large' | 'invalid_items' | 'invalid_site' | 'query_budget';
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

async function syncYoutube(fetchText: FetchText, db: D1Database, now: string, maxBatches: number): Promise<{ run: SyncRun; batches: number }> {
  const fetched = await fetchText(ITEMS_URL);
  if (!fetched.ok) {
    const run = failed(fetched.code);
    await finishRun(db, 'youtube', now, run);
    return { run, batches: 0 };
  }
  const items = parseItems(fetched.text);
  if (items === null) {
    const run = failed('invalid_items');
    await finishRun(db, 'youtube', now, run);
    return { run, batches: 0 };
  }
  const settings = await getSettings(db);
  if (!settings.ok) throw new Error('internal');
  const existing = new Map((await allPromptRows(db)).map((row) => [row.videoId, row]));
  const writes: { statement: D1PreparedStatement; added: boolean }[] = [];
  let found = 0;
  for (const item of items) {
    if (item.hidden) continue;
    found += 1;
    const sha = item.prompt === '' ? null : await digest(item.prompt);
    const row = existing.get(item.id);
    if (row === undefined) {
      const status = sha === null ? 'draft' : settings.value.youtubeAutoPublish ? 'approved' : 'pending_review';
      writes.push({ statement: db.prepare(SQL.promptInsert).bind(
        item.id, item.title, Number(sha !== null), sha, status === 'approved' ? sha : null,
        item.category, item.publishedAt, status, now, now,
      ), added: true });
      continue;
    }
    if (row.title === item.title && row.hasPrompt === (sha !== null) && row.promptSha256 === sha && row.category === item.category && row.publishedAt === item.publishedAt) continue;
    let status = row.status;
    if (status === 'draft' && sha !== null) status = settings.value.youtubeAutoPublish ? 'approved' : 'pending_review';
    else if (status === 'pending_review' && sha === null) status = 'draft';
    else if (status === 'published') status = 'approved';
    writes.push({ statement: db.prepare(SQL.promptUpdate).bind(
      item.title, Number(sha !== null), sha, row.status === 'draft' && status === 'approved' ? sha : null,
      item.category, item.publishedAt, status, now, item.id, row.rev,
    ), added: false });
  }
  let added = 0;
  let updated = 0;
  let offset = 0;
  const chunks = planBatches(writes.length, SYNC_BATCH_STATEMENTS, maxBatches);
  for (const size of chunks) {
    const batch = writes.slice(offset, offset + size);
    const results = await db.batch(batch.map((write) => write.statement));
    results.forEach((result, index) => {
      if (result.meta.changes === 1) batch[index].added ? added += 1 : updated += 1;
    });
    offset += size;
  }
  const run: SyncRun = { status: added === 0 && updated === 0 ? 'no_change' : 'ok', found, added, updated, errorCode: offset < writes.length ? 'query_budget' : null };
  await finishRun(db, 'youtube', now, run);
  return { run, batches: chunks.length };
}

async function publishCheck(fetchText: FetchText, db: D1Database, now: string, maxBatches: number): Promise<SyncRun> {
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
  const entries = [
    ...site.prompts.map((entry) => ({ kind: 'prompt' as const, id: entry.id, rev: entry.rev })),
    ...site.skills.map((entry) => ({ kind: 'skill' as const, id: entry.id, rev: entry.rev })),
    ...site.templates.map((entry) => ({ kind: 'template' as const, id: entry.id, rev: entry.rev })),
  ];
  const prompts = new Map((await allPromptRows(db)).map((row) => [row.videoId, row]));
  const skills = new Map((await allSkillRows(db)).map((row) => [row.id, row]));
  const templates = new Map((await allTemplateRows(db)).map((row) => [row.id, row]));
  const writes: D1PreparedStatement[] = [];
  for (const entry of entries) {
    const row = entry.kind === 'prompt' ? prompts.get(entry.id) : entry.kind === 'skill' ? skills.get(entry.id) : templates.get(entry.id);
    if (row === undefined || row.rev !== entry.rev) continue;
    const statement = publishStatement(db, entry.kind, row, now);
    if (statement !== null) writes.push(statement);
  }
  let updated = 0;
  let offset = 0;
  for (const size of planBatches(writes.length, SYNC_BATCH_STATEMENTS, maxBatches)) {
    const results = await db.batch(writes.slice(offset, offset + size));
    updated += results.filter((result) => result.meta.changes === 1).length;
    offset += size;
  }
  const run: SyncRun = { status: updated === 0 ? 'no_change' : 'ok', found: entries.length, added: 0, updated, errorCode: offset < writes.length ? 'query_budget' : null };
  await finishRun(db, 'publish_check', now, run);
  return run;
}

export async function syncFromMain(fetchText: FetchText, db: D1Database, now: string): Promise<{ youtube: SyncRun; publishCheck: SyncRun }> {
  const youtube = await syncYoutube(fetchText, db, now, SCHEDULED_QUERY_BUDGET - SCHEDULED_TAIL_RESERVE - SYNC_FIXED_QUERIES);
  return { youtube: youtube.run, publishCheck: await publishCheck(fetchText, db, now, SCHEDULED_QUERY_BUDGET - SCHEDULED_TAIL_RESERVE - SYNC_FIXED_QUERIES - youtube.batches) };
}
