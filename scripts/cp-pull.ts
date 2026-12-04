import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CP_SITE_MAX_BYTES, EMPTY_CP_SITE, parseCpSite, serializeCpSite, type CpSite } from '../src/lib/cp/site-data';
import { sniffImage } from '../worker/src/image-meta';

// Pulls the cue-ai export into data/cp/site.json and public/media/cp/ (Task 13h, threat 10).
// It runs in the read-only ingest job. It fetches only the two URL forms below and writes nothing unless the whole
// export and every media file passed. The workflow's publish job re-checks the result with check-ingest-artifact.mjs.

export const SITE_URL = 'https://cue-ai.muatazthaaer.workers.dev/export/v1/site.json';
const MEDIA_URL = 'https://cue-ai.muatazthaaer.workers.dev/export/v1/media/';
const MEDIA_FILE = /^([0-9a-f]{64})\.(webp|png|jpg)$/;
const MAX_MEDIA_BYTES = 409600;
const MAX_MEDIA_FILES = 200;
const MAX_TOTAL_BYTES = 80 * 1024 * 1024;
const REQUEST_MS = 10_000;
const TOTAL_MS = 120_000;
const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };

export type PullDeps = { fetchFn: typeof fetch; root: string; log: (line: string) => void };
export type PullResult = { status: 'changed' | 'unchanged' | 'unavailable' | 'rejected'; code?: string; media: number };

type Fetched = { ok: true; bytes: Uint8Array<ArrayBuffer>; type: string | null } | { ok: false; why: 'unavailable' | 'too_large' };

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

async function get(fetchFn: typeof fetch, url: string, accept: string, cap: number, deadline: number): Promise<Fetched> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return { ok: false, why: 'unavailable' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(REQUEST_MS, remaining));
  try {
    const response = await fetchFn(url, { redirect: 'error', signal: controller.signal, headers: { Accept: accept } });
    if (response.status !== 200) return { ok: false, why: 'unavailable' };
    const declared = response.headers.get('Content-Length');
    if (declared !== null && /^\d+$/.test(declared) && Number(declared) > cap) {
      await response.body?.cancel();
      return { ok: false, why: 'too_large' };
    }
    const type = response.headers.get('Content-Type');
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (reader !== undefined) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > cap) {
        await reader.cancel();
        return { ok: false, why: 'too_large' };
      }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return { ok: true, bytes, type };
  } catch {
    return { ok: false, why: 'unavailable' };
  } finally {
    clearTimeout(timer);
  }
}

type ItemLike = { id: unknown; hidden: unknown };
const asItems = (value: unknown): ItemLike[] | null =>
  Array.isArray(value) && value.every((entry) => typeof entry === 'object' && entry !== null && 'id' in entry && 'hidden' in entry) ? value : null;

// The spec rule: !hidden && (autoPublish || the id is in prompts). Mirrors visibleItems(items, cp) in src/lib/visible-items.ts;
// tests/visible-items-cp.test.ts asserts that the two agree.
export function visibleCount(items: ItemLike[], cp: CpSite): number {
  const approved = new Set(cp.prompts.map((prompt) => prompt.id));
  return items.filter((item) => item.hidden === false && (cp.youtube.autoPublish || approved.has(String(item.id)))).length;
}

function visibleToday(items: ItemLike[], currentText: string | null): number {
  const unhidden = items.filter((item) => item.hidden === false).length;
  if (currentText === null || currentText === serializeCpSite(EMPTY_CP_SITE)) return unhidden;
  try {
    return visibleCount(items, parseCpSite(currentText));
  } catch {
    return unhidden;
  }
}

function readIfPresent(path: string): Buffer | null {
  try {
    return readFileSync(path);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
}

function readLocalMedia(path: string): Uint8Array<ArrayBuffer> | null {
  let fd: number;
  try { fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); } catch { return null; }
  try {
    const info = fstatSync(fd);
    if (!info.isFile() || info.size < 1 || info.size > MAX_MEDIA_BYTES) return null;
    const bytes = Buffer.alloc(info.size);
    if (readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length) return null;
    return new Uint8Array(bytes);
  } catch { return null; } finally { closeSync(fd); }
}

function writeAtomic(path: string, data: Uint8Array | string): void {
  const temporary = `${path}.tmp`;
  writeFileSync(temporary, data);
  renameSync(temporary, path);
}

export async function pullCpExport(deps: PullDeps): Promise<PullResult> {
  const { fetchFn, root, log } = deps;
  const rejected = (code: string): PullResult => {
    log(`WARN cp-pull: export rejected ${code}`);
    return { status: 'rejected', code, media: 0 };
  };
  const unavailable = (): PullResult => {
    log('WARN cp-pull: export unavailable');
    return { status: 'unavailable', media: 0 };
  };
  const deadline = Date.now() + TOTAL_MS;

  const fetchedSite = await get(fetchFn, SITE_URL, 'application/json', CP_SITE_MAX_BYTES, deadline);
  if (!fetchedSite.ok) return fetchedSite.why === 'too_large' ? rejected('too_large') : unavailable();
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(fetchedSite.type ?? '')) return rejected('invalid_site');
  let text: string;
  let site: CpSite;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fetchedSite.bytes);
    site = parseCpSite(text);
    if (serializeCpSite(site) !== text) return rejected('invalid_site');
  } catch {
    return rejected('invalid_site');
  }

  const slots = new Map<string, { width: number; height: number }>();
  for (const template of site.templates) {
    for (const slot of [template.media.desktop, template.media.phone]) {
      if (slot === null) continue;
      const known = slots.get(slot.file);
      if (known !== undefined && (known.width !== slot.width || known.height !== slot.height)) return rejected('bad_media');
      slots.set(slot.file, { width: slot.width, height: slot.height });
    }
  }
  if (slots.size > MAX_MEDIA_FILES) return rejected('too_many_media');

  const media = new Map<string, Uint8Array<ArrayBuffer>>();
  let total = 0;
  for (const [file, slot] of slots) {
    const match = MEDIA_FILE.exec(file);
    const sha = match?.[1];
    const extension = match?.[2];
    if (sha === undefined || extension === undefined) return rejected('invalid_site');
    const local = readLocalMedia(join(root, 'public', 'media', 'cp', file));
    let bytes = local;
    if (bytes !== null) {
      const type = extension === 'jpg' ? 'image/jpeg' : `image/${extension}`;
      const sniffed = sniffImage(bytes, type);
      if (sha256(bytes) !== sha || !sniffed.ok || EXTENSION[sniffed.mime] !== extension || sniffed.width !== slot.width || sniffed.height !== slot.height) bytes = null;
    }
    if (bytes === null) {
      const fetched = await get(fetchFn, `${MEDIA_URL}${sha}`, 'image/webp,image/png,image/jpeg', MAX_MEDIA_BYTES, deadline);
      if (!fetched.ok) return fetched.why === 'too_large' ? rejected('too_large') : unavailable();
      bytes = fetched.bytes;
      if (bytes.length < 1) return rejected('bad_media');
      // The declared Content-Type must equal the sniffed mime; sniffImage refuses a mismatch, markup and trailing data.
      const sniffed = sniffImage(bytes, fetched.type ?? '');
      if (!sniffed.ok || EXTENSION[sniffed.mime] !== extension) return rejected('bad_media');
      if (sniffed.width !== slot.width || sniffed.height !== slot.height) return rejected('bad_media');
    }
    total += bytes.length;
    if (total > MAX_TOTAL_BYTES) return rejected('too_large');
    if (sha256(bytes) !== sha) return rejected('bad_media');
    media.set(file, bytes);
  }

  // Counts guard (P1): never let a pull empty a site that shows items today.
  const itemsText = readIfPresent(join(root, 'data', 'items.json'));
  let items: ItemLike[] | null = null;
  try {
    items = itemsText === null ? null : asItems(JSON.parse(itemsText.toString('utf8')));
  } catch {
    items = null;
  }
  if (items === null) return rejected('items_unreadable');
  const siteFile = join(root, 'data', 'cp', 'site.json');
  const current = readIfPresent(siteFile);
  if (visibleToday(items, current === null ? null : current.toString('utf8')) > 0 && visibleCount(items, site) === 0) {
    return rejected('would_empty_site');
  }

  const mediaDirectory = join(root, 'public', 'media', 'cp');
  let present: string[] = [];
  try {
    const entries = readdirSync(mediaDirectory, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !MEDIA_FILE.test(entry.name)) return rejected('unexpected_files');
    }
    present = entries.map((entry) => entry.name);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error;
  }

  const sameSite = current !== null && current.toString('utf8') === text;
  const sameMedia = present.length === media.size && present.every((name) => media.has(name));
  if (sameSite && sameMedia) {
    log('cp-pull: no change');
    return { status: 'unchanged', media: media.size };
  }

  // Everything passed. Write media first, then site.json, then prune; each file through a temporary name and a rename.
  mkdirSync(mediaDirectory, { recursive: true });
  for (const [file, bytes] of media) {
    if (!present.includes(file)) writeAtomic(join(mediaDirectory, file), bytes);
  }
  if (!sameSite) {
    mkdirSync(join(root, 'data', 'cp'), { recursive: true });
    writeAtomic(siteFile, text);
  }
  for (const name of present) {
    if (!media.has(name)) rmSync(join(mediaDirectory, name));
  }
  log(`cp-pull: changed (${media.size} media)`);
  return { status: 'changed', media: media.size };
}

const repoRoot = fileURLToPath(new URL('../', import.meta.url));

export async function cliMain(
  deps: PullDeps = { fetchFn: fetch, root: repoRoot, log: (line) => console.log(line) },
): Promise<number> {
  try {
    await pullCpExport(deps);
    return 0;
  } catch {
    deps.log('ERROR cp-pull: write-failed');
    return 1;
  }
}

const invokedPath = process.argv[1] === undefined ? '' : resolve(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) {
  cliMain().then((code) => {
    process.exitCode = code;
  });
}
