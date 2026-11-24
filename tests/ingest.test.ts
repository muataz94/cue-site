import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FeedFetchError,
  cliMain,
  MAX_FEED_BYTES,
  fetchTextWithRetry,
  runIngest,
  serializeItems,
  shouldCommitViewsOnly,
} from '../scripts/ingest';
import type { Item } from '../src/lib/types';

const channelId = 'UC739yG9R2zYRaIoA_2rsPqA';
const shortsUrl =
  'https://www.youtube.com/feeds/videos.xml?playlist_id=UUSH739yG9R2zYRaIoA_2rsPqA';
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scriptPath = join(repositoryRoot, 'scripts', 'ingest.ts');
const edgeFixture = join(repositoryRoot, 'tests', 'fixtures', 'feed-edge.xml');
const temporaryDirectories: string[] = [];

function feedXml({ views = 10, title = 'Sample', prompt = 'A prompt' } = {}): string {
  return `<?xml version="1.0"?><feed xmlns:yt="y" xmlns:media="m"><entry>
    <yt:videoId>video000001</yt:videoId><title>${title}</title>
    <published>2026-01-01T00:00:00+00:00</published><media:group>
    <media:description>PROMPT: ${prompt}\n#ugc</media:description>
    <media:community><media:statistics views="${views}" /></media:community>
    </media:group></entry></feed>`;
}

function storedItem(overrides: Partial<Item> = {}): Item {
  return {
    id: 'video000001',
    title: 'Sample',
    prompt: 'A prompt',
    model: null,
    category: 'ugc',
    views: 10,
    publishedAt: '2026-01-01T00:00:00+00:00',
    url: 'https://www.youtube.com/watch?v=video000001',
    thumb: 'https://i.ytimg.com/vi/video000001/hqdefault.jpg',
    hidden: false,
    ...overrides,
  };
}

function makeOptions(overrides: Partial<Parameters<typeof runIngest>[0]> = {}) {
  return {
    fetchText: vi.fn(async () => feedXml()),
    channels: [{ id: channelId, feed: 'shorts' as const }],
    readItems: vi.fn((): Item[] => []),
    writeItems: vi.fn((_items: Item[]) => undefined),
    ...overrides,
  };
}

type CliFixture = {
  channels?: unknown;
  channelsText?: string;
  itemsText?: string;
  feedFile?: string;
  createLock?: boolean;
  staleTmp?: string;
};

function runCli(fixture: CliFixture = {}) {
  const root = mkdtempSync(join(tmpdir(), 'cue-ingest-'));
  temporaryDirectories.push(root);
  const dataDirectory = join(root, 'data');
  mkdirSync(dataDirectory);
  const channelsPath = join(dataDirectory, 'channels.json');
  const itemsPath = join(dataDirectory, 'items.json');
  const channels =
    fixture.channels ?? [{ id: channelId, name: 'Cue Clips', feed: 'shorts' as const }];
  writeFileSync(
    channelsPath,
    fixture.channelsText ?? `${JSON.stringify(channels, null, 2)}\n`,
    'utf8',
  );
  writeFileSync(itemsPath, fixture.itemsText ?? '[]\n', 'utf8');
  if (fixture.createLock) writeFileSync(`${itemsPath}.lock`, 'locked', 'utf8');
  if (fixture.staleTmp !== undefined) writeFileSync(`${itemsPath}.tmp`, fixture.staleTmp, 'utf8');

  const result = spawnSync(process.execPath, ['--import', 'tsx', scriptPath], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      CUE_DATA_DIR: dataDirectory,
      CUE_FEED_FILE: fixture.feedFile ?? edgeFixture,
    },
  });

  return { ...result, dataDirectory, channelsPath, itemsPath };
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('runIngest', () => {
  it('keeps existing items when fetch rejects', async () => {
    const existing = [storedItem()];
    const options = makeOptions({
      fetchText: vi.fn(async () => {
        throw new Error('network');
      }),
      readItems: vi.fn(() => existing),
    });

    await expect(runIngest(options)).resolves.toEqual({ changed: false });
    expect(options.writeItems).not.toHaveBeenCalled();
  });

  it.each([
    ['empty feed', ''],
    ['valid XML with zero entries', '<?xml version="1.0"?><feed></feed>'],
    ['HTML page', '<html><body>error</body></html>'],
    ['truncated XML', '<feed><entry></feed>'],
    ['body over 2 MB', 'x'.repeat(MAX_FEED_BYTES + 1)],
  ])('keeps existing items for %s', async (_case, body) => {
    const options = makeOptions({ fetchText: vi.fn(async () => body) });
    await expect(runIngest(options)).resolves.toEqual({ changed: false });
    expect(options.writeItems).not.toHaveBeenCalled();
  });

  it('keeps existing items for a valid feed padded over 2 MB', async () => {
    const padded = `${feedXml()}${' '.repeat(MAX_FEED_BYTES)}`;
    const options = makeOptions({ fetchText: vi.fn(async () => padded) });
    await expect(runIngest(options)).resolves.toEqual({ changed: false });
    expect(options.writeItems).not.toHaveBeenCalled();
  });

  it('adds items on a good fetch and writes once', async () => {
    const options = makeOptions();
    await expect(runIngest(options)).resolves.toEqual({ changed: true });
    expect(options.writeItems).toHaveBeenCalledOnce();
    expect(options.writeItems.mock.calls[0][0]).toHaveLength(1);
  });

  it('is unchanged on the second identical run', async () => {
    let items: Item[] = [];
    const writeItems = vi.fn((next: Item[]) => {
      items = structuredClone(next);
    });
    const options = makeOptions({
      readItems: vi.fn(() => structuredClone(items)),
      writeItems,
    });

    await expect(runIngest(options)).resolves.toEqual({ changed: true });
    writeItems.mockClear();
    await expect(runIngest(options)).resolves.toEqual({ changed: false });
    expect(writeItems).not.toHaveBeenCalled();
  });

  it('serializes stable two-space JSON with LF and a trailing newline', () => {
    const items = [storedItem({ prompt: 'line one\nline two' })];
    const first = serializeItems(items);
    const second = serializeItems(structuredClone(items));

    expect(first).toBe(second);
    expect(first).toBe(`${JSON.stringify(items, null, 2)}\n`);
    expect(first).not.toContain('\r');
    expect(first.endsWith('\n')).toBe(true);
  });

  it('requests exactly the validated Shorts feed URL', async () => {
    const options = makeOptions();
    await runIngest(options);
    expect(options.fetchText).toHaveBeenCalledWith(shortsUrl);
  });

  it('rejects an invalid channel before fetching', async () => {
    const options = makeOptions({ channels: [{ id: 'invalid' }] });
    await expect(runIngest(options)).rejects.toThrow(/channel/i);
    expect(options.fetchText).not.toHaveBeenCalled();
    expect(options.writeItems).not.toHaveBeenCalled();
  });

  it('rejects multiple channels before fetching', async () => {
    const options = makeOptions({
      channels: [{ id: channelId }, { id: channelId }],
    });
    await expect(runIngest(options)).rejects.toThrow(/one channel/i);
    expect(options.fetchText).not.toHaveBeenCalled();
  });

  it('suppresses views-only changes unless commitViewsOnly is true', async () => {
    const existing = [storedItem({ views: 10 })];
    const skipped = makeOptions({
      fetchText: vi.fn(async () => feedXml({ views: 20 })),
      readItems: vi.fn(() => existing),
      commitViewsOnly: false,
    });
    await expect(runIngest(skipped)).resolves.toEqual({ changed: false });
    expect(skipped.writeItems).not.toHaveBeenCalled();

    const committed = makeOptions({
      fetchText: vi.fn(async () => feedXml({ views: 20 })),
      readItems: vi.fn(() => existing),
      commitViewsOnly: true,
    });
    await expect(runIngest(committed)).resolves.toEqual({ changed: true });
    expect(committed.writeItems).toHaveBeenCalledOnce();
  });
});

describe('fetchTextWithRetry', () => {
  it.each([404, 429, 500])('retries HTTP %i twice with 1s then 2s delays', async (status) => {
    const fetchImpl = vi.fn(async () => new Response('', { status })) as unknown as typeof fetch;
    const sleep = vi.fn(async () => undefined);

    await expect(fetchTextWithRetry(shortsUrl, fetchImpl, sleep)).rejects.toMatchObject({
      code: `http-${status}`,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[1_000], [2_000]]);
  });

  it.each([
    ['DNS/network', new TypeError('getaddrinfo failed'), 'network'],
    ['redirect', new TypeError('redirect mode is set to error'), 'network'],
    ['timeout', new DOMException('timed out', 'TimeoutError'), 'timeout'],
  ])('uses a fixed safe code after a %s failure', async (_case, error, code) => {
    const fetchImpl = vi.fn(async () => {
      throw error;
    }) as unknown as typeof fetch;

    await expect(fetchTextWithRetry(shortsUrl, fetchImpl, async () => undefined)).rejects.toMatchObject({
      code,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('succeeds on the third attempt after the required retry delays', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('network'))
      .mockRejectedValueOnce(new TypeError('network'))
      .mockResolvedValueOnce(new Response('ok', { status: 200 })) as unknown as typeof fetch;
    const sleep = vi.fn(async () => undefined);

    await expect(fetchTextWithRetry(shortsUrl, fetchImpl, sleep)).resolves.toBe('ok');
    expect(sleep.mock.calls).toEqual([[1_000], [2_000]]);
  });

  it('sets a timeout signal, rejects redirects, and accepts only status 200', async () => {
    const fetchImpl = vi.fn(async () => new Response('ok', { status: 200 })) as unknown as typeof fetch;

    await fetchTextWithRetry(shortsUrl, fetchImpl);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const init = fetchImpl.mock.calls[0][1];
    expect(init?.redirect).toBe('error');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('uses a 10 second timeout per attempt', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const fetchImpl = vi.fn(async () => new Response('ok', { status: 200 })) as unknown as typeof fetch;
    try {
      await fetchTextWithRetry(shortsUrl, fetchImpl);
      expect(timeout).toHaveBeenCalledWith(10_000);
    } finally {
      timeout.mockRestore();
    }
  });

  it.each([201, 204, 206])('rejects non-200 success status %i', async (status) => {
    const fetchImpl = vi.fn(
      async () => new Response(status === 204 ? null : 'ok', { status }),
    ) as unknown as typeof fetch;
    await expect(fetchTextWithRetry(shortsUrl, fetchImpl, async () => undefined)).rejects.toMatchObject({
      code: `http-${status}`,
    });
  });

  it('cancels a streamed response once it exceeds 2 MB', async () => {
    const oversized = new Uint8Array(MAX_FEED_BYTES + 1);
    const response = new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(oversized);
          controller.close();
        },
      }),
      { status: 200 },
    );
    const fetchImpl = vi.fn(async () => response) as unknown as typeof fetch;

    await expect(fetchTextWithRetry(shortsUrl, fetchImpl, async () => undefined)).rejects.toBeInstanceOf(
      FeedFetchError,
    );
  });
});

describe('daily views-only policy', () => {
  it('commits views-only changes only during UTC hour 0, independent of offset text', () => {
    expect(shouldCommitViewsOnly(new Date('2026-11-24T00:59:59Z'))).toBe(true);
    expect(shouldCommitViewsOnly(new Date('2026-11-24T03:30:00+03:00'))).toBe(true);
    expect(shouldCommitViewsOnly(new Date('2026-11-24T01:00:00Z'))).toBe(false);
  });
});

describe('ingest CLI clock', () => {
  function runCliAt(now: Date) {
    const root = mkdtempSync(join(tmpdir(), 'cue-ingest-clock-'));
    temporaryDirectories.push(root);
    const dataDirectory = join(root, 'data');
    mkdirSync(dataDirectory);
    const itemsPath = join(dataDirectory, 'items.json');
    const feedPath = join(root, 'feed.xml');
    writeFileSync(
      join(dataDirectory, 'channels.json'),
      `${JSON.stringify([{ id: channelId, name: 'Cue Clips', feed: 'shorts' }], null, 2)}\n`,
      'utf8',
    );
    const original = serializeItems([storedItem({ views: 10 })]);
    writeFileSync(itemsPath, original, 'utf8');
    writeFileSync(feedPath, feedXml({ views: 20 }), 'utf8');

    const previousData = process.env.CUE_DATA_DIR;
    const previousFeed = process.env.CUE_FEED_FILE;
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    process.env.CUE_DATA_DIR = dataDirectory;
    process.env.CUE_FEED_FILE = feedPath;
    return cliMain(now).finally(() => {
      log.mockRestore();
      if (previousData === undefined) delete process.env.CUE_DATA_DIR;
      else process.env.CUE_DATA_DIR = previousData;
      if (previousFeed === undefined) delete process.env.CUE_FEED_FILE;
      else process.env.CUE_FEED_FILE = previousFeed;
    }).then((code) => ({ code, original, written: readFileSync(itemsPath, 'utf8') }));
  }

  it('skips views-only changes outside UTC hour 0', async () => {
    const result = await runCliAt(new Date('2026-11-24T05:00:00Z'));
    expect(result.code).toBe(0);
    expect(result.written).toBe(result.original);
  });

  it('writes views-only changes during UTC hour 0', async () => {
    const result = await runCliAt(new Date('2026-11-24T00:30:00Z'));
    expect(result.code).toBe(0);
    expect(JSON.parse(result.written)[0].views).toBe(20);
  });
});

describe('ingest CLI', () => {
  it('exits 1 and preserves malformed items.json bytes', () => {
    const original = '{not json}\r\n';
    const result = runCli({ itemsText: original });
    expect(result.status).toBe(1);
    expect(readFileSync(result.itemsPath, 'utf8')).toBe(original);
  });

  it.each([
    ['url not built from the id', [storedItem({ url: 'javascript:alert(1)' })]],
    ['thumb on another host', [storedItem({ thumb: 'https://evil.example/x.jpg' })]],
    ['invalid id', [storedItem({ id: 'x" onload=' })]],
    ['negative views', [storedItem({ views: -1 })]],
    ['fractional views', [storedItem({ views: 1.5 })]],
    ['unparseable publishedAt', [storedItem({ publishedAt: 'yesterday' })]],
    ['extra key', [{ ...storedItem(), extra: 'x' }]],
    ['missing key', [(({ hidden: _hidden, ...rest }) => rest)(storedItem())]],
    ['duplicate id', [storedItem(), storedItem()]],
  ])('exits 1 and preserves items.json with %s', (_case, items) => {
    const original = `${JSON.stringify(items, null, 2)}\n`;
    const result = runCli({ itemsText: original });
    expect(result.status).toBe(1);
    expect(readFileSync(result.itemsPath, 'utf8')).toBe(original);
  });

  it('accepts a normalized stored archive', () => {
    const result = runCli({ itemsText: serializeItems([storedItem()]) });
    expect(result.status).toBe(0);
  });

  it('exits 1 for malformed channels.json', () => {
    const result = runCli({ channelsText: '{not json}\n' });
    expect(result.status).toBe(1);
    expect(readFileSync(result.itemsPath, 'utf8')).toBe('[]\n');
  });

  it('exits 1 for two channels', () => {
    const channel = { id: channelId, name: 'Cue Clips', feed: 'shorts' as const };
    const result = runCli({ channels: [channel, channel] });
    expect(result.status).toBe(1);
  });

  it('exits 0 with WARN when the feed override is unavailable', () => {
    const result = runCli({ feedFile: join(tmpdir(), 'missing-cue-feed.xml') });
    expect(result.status).toBe(0);
    expect(`${result.stdout}${result.stderr}`).toMatch(/^WARN ingest: feed unavailable \([^)]+\)/m);
  });

  it('writes atomically over a stale tmp file using LF JSON', () => {
    const result = runCli({ staleTmp: 'stale' });
    expect(result.status).toBe(0);
    const written = readFileSync(result.itemsPath, 'utf8');
    expect(written.endsWith('\n')).toBe(true);
    expect(written).not.toContain('\r');
    expect(() => JSON.parse(written)).not.toThrow();
    expect(existsSync(`${result.itemsPath}.tmp`)).toBe(false);
  });

  it('maps unexpected local write errors to a fixed code without paths', () => {
    const root = mkdtempSync(join(tmpdir(), 'cue-ingest-'));
    temporaryDirectories.push(root);
    const dataDirectory = join(root, 'data');
    mkdirSync(dataDirectory);
    writeFileSync(
      join(dataDirectory, 'channels.json'),
      `${JSON.stringify([{ id: channelId, feed: 'shorts' }])}\n`,
      'utf8',
    );
    writeFileSync(join(dataDirectory, 'items.json'), '[]\n', 'utf8');
    mkdirSync(join(dataDirectory, 'items.json.tmp'));

    const result = spawnSync(process.execPath, ['--import', 'tsx', scriptPath], {
      cwd: repositoryRoot,
      encoding: 'utf8',
      env: { ...process.env, CUE_DATA_DIR: dataDirectory, CUE_FEED_FILE: edgeFixture },
    });

    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toBe('ERROR ingest: local-error');
    expect(readFileSync(join(dataDirectory, 'items.json'), 'utf8')).toBe('[]\n');
  });

  it('refuses to run while the exclusive lock exists', () => {
    const result = runCli({ createLock: true });
    expect(result.status).toBe(1);
    expect(readFileSync(result.itemsPath, 'utf8')).toBe('[]\n');
  });

  it('never prints fixture title or prompt text', () => {
    const result = runCli();
    const output = `${result.stdout}${result.stderr}`;
    expect(output).not.toContain('No prompt sample');
    expect(output).not.toContain('Safe URL construction');
  });
});
