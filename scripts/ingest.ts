import {
  closeSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeItems } from '../src/lib/merge-items';
import { parseFeed, parseFeedWithStats } from '../src/lib/parse-feed';
import type { Category, Item } from '../src/lib/types';

export const MAX_FEED_BYTES = 2 * 1024 * 1024;
const channelIdPattern = /^UC[A-Za-z0-9_-]{22}$/;
const categoryValues = new Set<Category>([
  'ugc',
  'product',
  'portrait',
  'asmr',
  'wildlife',
  'other',
]);

type Channel = { id: string; feed?: 'shorts' };
type FetchLike = typeof fetch;

export class FeedFetchError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'FeedFetchError';
  }
}

export function serializeItems(items: Item[]): string {
  return `${JSON.stringify(items, null, 2)}\n`;
}

function buildFeedUrl(channels: Channel[]): string {
  if (channels.length !== 1) throw new Error('exactly one channel is required');
  const [channel] = channels;
  if (!channelIdPattern.test(channel.id)) throw new Error('invalid channel id');

  if (channel.feed === 'shorts') {
    return `https://www.youtube.com/feeds/videos.xml?playlist_id=UUSH${channel.id.slice(2)}`;
  }
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.id}`;
}

function onlyViewsDiffer(existing: Item[], result: Item[]): boolean {
  const withoutViews = (items: Item[]) =>
    serializeItems(items.map((item) => ({ ...item, views: 0 })));
  return withoutViews(existing) === withoutViews(result);
}

export async function runIngest(opts: {
  fetchText: (url: string) => Promise<string>;
  channels: { id: string; feed?: 'shorts' }[];
  readItems: () => Item[];
  writeItems: (items: Item[]) => void;
  commitViewsOnly?: boolean;
}): Promise<{ changed: boolean }> {
  const feedUrl = buildFeedUrl(opts.channels);
  const existing = opts.readItems();

  let xml: string;
  try {
    xml = await opts.fetchText(feedUrl);
  } catch {
    return { changed: false };
  }

  if (new TextEncoder().encode(xml).byteLength > MAX_FEED_BYTES) return { changed: false };
  const incoming = parseFeed(xml);
  if (incoming.length === 0) return { changed: false };

  const result = mergeItems(existing, incoming, { feedOk: true });
  if (serializeItems(result) === serializeItems(existing)) return { changed: false };
  if (opts.commitViewsOnly === false && onlyViewsDiffer(existing, result)) {
    return { changed: false };
  }

  opts.writeItems(result);
  return { changed: true };
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolveWait) => setTimeout(resolveWait, milliseconds));
}

async function readBoundedBody(response: Response): Promise<string> {
  if (response.body === null) return '';

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > MAX_FEED_BYTES) {
      await reader.cancel();
      throw new FeedFetchError('too-large');
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

function fixedFetchReason(error: unknown): string {
  if (error instanceof FeedFetchError) return error.code;
  if (error instanceof DOMException && error.name === 'TimeoutError') return 'timeout';
  return 'network';
}

export async function fetchTextWithRetry(
  url: string,
  fetchImpl: FetchLike = fetch,
  sleep: (milliseconds: number) => Promise<void> = wait,
): Promise<string> {
  let lastReason = 'network';
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        signal: AbortSignal.timeout(10_000),
        redirect: 'error',
      });
      if (response.status !== 200) throw new FeedFetchError(`http-${response.status}`);
      return await readBoundedBody(response);
    } catch (error) {
      lastReason = fixedFetchReason(error);
      if (attempt === 2) break;
      await sleep(attempt === 0 ? 1_000 : 2_000);
    }
  }
  throw new FeedFetchError(lastReason);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const itemKeys = [
  'id',
  'title',
  'prompt',
  'model',
  'category',
  'views',
  'publishedAt',
  'url',
  'thumb',
  'hidden',
].join(',');
const videoIdPattern = /^[A-Za-z0-9_-]{11}$/;

function isItem(value: unknown): value is Item {
  if (!isRecord(value)) return false;
  return (
    Object.keys(value).join(',') === itemKeys &&
    typeof value.id === 'string' &&
    videoIdPattern.test(value.id) &&
    typeof value.title === 'string' &&
    typeof value.prompt === 'string' &&
    (typeof value.model === 'string' || value.model === null) &&
    typeof value.category === 'string' &&
    categoryValues.has(value.category as Category) &&
    typeof value.views === 'number' &&
    Number.isSafeInteger(value.views) &&
    value.views >= 0 &&
    typeof value.publishedAt === 'string' &&
    Number.isFinite(Date.parse(value.publishedAt)) &&
    value.url === `https://www.youtube.com/watch?v=${value.id}` &&
    value.thumb === `https://i.ytimg.com/vi/${value.id}/hqdefault.jpg` &&
    typeof value.hidden === 'boolean'
  );
}

function readChannels(path: string): Array<Channel & { name?: string }> {
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error('invalid-channels');
  }
  if (!Array.isArray(value)) throw new Error('invalid-channels');
  const channels = value.map((entry) => {
    if (!isRecord(entry) || typeof entry.id !== 'string') throw new Error('invalid-channels');
    if (entry.name !== undefined && typeof entry.name !== 'string') {
      throw new Error('invalid-channels');
    }
    if (entry.feed !== undefined && entry.feed !== 'shorts') throw new Error('invalid-channels');
    return {
      id: entry.id,
      ...(entry.name === undefined ? {} : { name: entry.name }),
      ...(entry.feed === undefined ? {} : { feed: entry.feed }),
    };
  });
  if (channels.length !== 1 || !channelIdPattern.test(channels[0].id)) {
    throw new Error('invalid-channels');
  }
  return channels;
}

function readItems(path: string): Item[] {
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    throw new Error('invalid-items');
  }
  if (!Array.isArray(value) || !value.every(isItem)) throw new Error('invalid-items');
  if (new Set(value.map((item) => item.id)).size !== value.length) throw new Error('invalid-items');
  return value;
}

function writeItemsAtomically(path: string, items: Item[]): void {
  const temporaryPath = `${path}.tmp`;
  writeFileSync(temporaryPath, serializeItems(items), 'utf8');
  renameSync(temporaryPath, path);
}

function acquireLock(path: string): () => void {
  let descriptor: number;
  try {
    descriptor = openSync(path, 'wx');
    writeFileSync(descriptor, `${process.pid}\n`, 'utf8');
  } catch {
    throw new Error('ingest-locked');
  }
  return () => {
    closeSync(descriptor);
    rmSync(path, { force: true });
  };
}

export function shouldCommitViewsOnly(date: Date): boolean {
  return date.getUTCHours() === 0;
}

function changedCounts(existing: Item[], written: Item[]) {
  const existingById = new Map(existing.map((item) => [item.id, item]));
  let added = 0;
  let updated = 0;
  let hidden = 0;
  for (const item of written) {
    const previous = existingById.get(item.id);
    if (previous === undefined) added += 1;
    else if (JSON.stringify(previous) !== JSON.stringify(item)) updated += 1;
    if (item.hidden && previous?.hidden !== true) hidden += 1;
  }
  return { added, updated, hidden };
}

export async function cliMain(now: Date = new Date()): Promise<number> {
  const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const dataDirectory = process.env.CUE_DATA_DIR
    ? resolve(process.env.CUE_DATA_DIR)
    : join(repositoryRoot, 'data');
  const channelsPath = join(dataDirectory, 'channels.json');
  const itemsPath = join(dataDirectory, 'items.json');
  const lockPath = `${itemsPath}.lock`;

  let releaseLock: (() => void) | undefined;
  try {
    releaseLock = acquireLock(lockPath);
    const channels = readChannels(channelsPath);
    const existing = readItems(itemsPath);
    let written: Item[] | null = null;
    let fetchedText: string | null = null;
    let failureReason: string | null = null;

    const fetchText = async (url: string) => {
      try {
        const text = process.env.CUE_FEED_FILE
          ? readFileSync(resolve(process.env.CUE_FEED_FILE), 'utf8')
          : await fetchTextWithRetry(url);
        fetchedText = text;
        return text;
      } catch (error) {
        failureReason = fixedFetchReason(error);
        if (process.env.CUE_FEED_FILE) failureReason = 'fixture-unavailable';
        throw error;
      }
    };

    const result = await runIngest({
      fetchText,
      channels,
      readItems: () => existing,
      writeItems: (items) => {
        writeItemsAtomically(itemsPath, items);
        written = structuredClone(items);
      },
      commitViewsOnly: shouldCommitViewsOnly(now),
    });

    if (failureReason !== null) {
      console.warn(`WARN ingest: feed unavailable (${failureReason})`);
      return 0;
    }
    if (fetchedText !== null) {
      const bytes = new TextEncoder().encode(fetchedText).byteLength;
      const parsed = parseFeedWithStats(fetchedText);
      if (bytes > MAX_FEED_BYTES || parsed.items.length === 0) {
        console.warn(`WARN ingest: feed unavailable (${bytes > MAX_FEED_BYTES ? 'too-large' : 'invalid-feed'})`);
        return 0;
      }
    }
    if (!result.changed || written === null) {
      console.log('ingest: no changes');
      return 0;
    }

    const counts = changedCounts(existing, written);
    const invisibleCharsRemoved = parseFeedWithStats(fetchedText ?? '').invisibleCharsRemoved;
    console.log(
      `ingest: wrote ${written.length} items (${counts.added} new, ${counts.updated} updated, ${counts.hidden} hidden, ${invisibleCharsRemoved} invisible chars removed)`,
    );
    return 0;
  } catch (error) {
    const code = error instanceof Error ? error.message : 'unknown';
    const safeCode = /^(invalid-channels|invalid-items|ingest-locked)$/.test(code) ? code : 'local-error';
    console.error(`ERROR ingest: ${safeCode}`);
    return 1;
  } finally {
    releaseLock?.();
  }
}

const executedPath = process.argv[1] ? resolve(process.argv[1]).toLowerCase() : '';
const currentPath = resolve(fileURLToPath(import.meta.url)).toLowerCase();
if (executedPath === currentPath) {
  process.exitCode = await cliMain();
}
