import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cliMain, pullCpExport } from '../scripts/cp-pull';
import { serializeCpSite } from '../src/lib/cp/site-data';
import { richSite, richText, template, TP_B } from './fixtures/cp/build-site';
import { jpeg, png, webp } from './helpers/images';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
afterEach(() => {
  vi.useRealTimers();
  for (const directory of temporaryRoots.splice(0)) rmSync(directory, { recursive: true, force: true });
});

const SITE_URL = 'https://cue-ai.muatazthaaer.workers.dev/export/v1/site.json';
const MEDIA_URL = 'https://cue-ai.muatazthaaer.workers.dev/export/v1/media/';
const temporaryRoots: string[] = [];

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const item = (n: number, hidden = false) => {
  const id = `item${String(n).padStart(7, '0')}`;
  return {
    id, title: 'T', prompt: '', model: null, category: 'other', views: 1, publishedAt: '2026-11-01T00:00:00Z',
    url: `https://www.youtube.com/watch?v=${id}`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, hidden,
  };
};

function makeRoot(items: unknown[] = [item(1), item(2)], site = serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] })): string {
  const root = mkdtempSync(join(tmpdir(), 'cue pull '));
  temporaryRoots.push(root);
  mkdirSync(join(root, 'data', 'cp'), { recursive: true });
  mkdirSync(join(root, 'public', 'media', 'cp'), { recursive: true });
  writeFileSync(join(root, 'data', 'items.json'), `${JSON.stringify(items, null, 2)}\n`);
  writeFileSync(join(root, 'data', 'cp', 'site.json'), site);
  writeFileSync(join(root, 'data', 'sentinel.txt'), 'data sentinel');
  writeFileSync(join(root, 'public', 'sentinel.txt'), 'public sentinel');
  return root;
}

function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else out[relative(root, full).replaceAll('\\', '/')] = sha256(readFileSync(full));
    }
  };
  walk(root);
  return out;
}

type Media = { bytes: Uint8Array; type: string | null };
type Server = { site: string | Uint8Array; media: Record<string, Media>; siteStatus?: number };
type Call = { url: string; init: RequestInit | undefined };

function serve(server: Server): { fetchFn: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    if (url === SITE_URL) return new Response(typeof server.site === 'string' ? server.site : new Uint8Array(server.site), { status: server.siteStatus ?? 200, headers: { 'Content-Type': 'application/json' } });
    if (url.startsWith(MEDIA_URL)) {
      const found = server.media[url.slice(MEDIA_URL.length)];
      if (found === undefined) return new Response('', { status: 404 });
      return new Response(new Uint8Array(found.bytes), { status: 200, headers: found.type === null ? {} : { 'Content-Type': found.type } });
    }
    return new Response('', { status: 404 });
  };
  return { fetchFn, calls };
}

const warnings = (lines: string[]): string[] => lines.filter((line) => line.startsWith('WARN'));
const fixtureMedia = () => {
  const desktop = png();
  const phone = jpeg();
  const desktopSha = sha256(desktop);
  const phoneSha = sha256(phone);
  const media = { desktop: `${desktopSha}.png`, phone: `${phoneSha}.jpg` };
  const files: Record<string, Media> = {
    [desktopSha]: { bytes: desktop, type: 'image/png' },
    [phoneSha]: { bytes: phone, type: 'image/jpeg' },
  };
  return { media, files, desktopSha, phoneSha };
};

async function run(root: string, server: Server) {
  const { fetchFn, calls } = serve(server);
  const lines: string[] = [];
  const result = await pullCpExport({ fetchFn, root, log: (line) => lines.push(line) });
  return { result, lines, calls };
}

describe('worker down (13h threat 10)', () => {
  const failures: [string, () => Promise<Response>][] = [
    ['a thrown fetch', async () => { throw new TypeError('fetch failed'); }],
    ['a 500', async () => new Response('', { status: 500 })],
    ['a 503', async () => new Response('', { status: 503 })],
    ['a 404', async () => new Response('', { status: 404 })],
    ['a redirect response', async () => new Response('', { status: 302, headers: { Location: 'https://evil.example/' } })],
  ];
  for (const [name, respond] of failures) {
    it(`keeps data and media byte-unchanged and warns once on ${name}`, async () => {
      const root = makeRoot();
      const before = snapshot(root);
      const lines: string[] = [];
      const result = await pullCpExport({ fetchFn: respond as unknown as typeof fetch, root, log: (line) => lines.push(line) });
      expect(result).toEqual({ status: 'unavailable', media: 0 });
      expect(lines).toEqual(['WARN cp-pull: export unavailable']);
      expect(snapshot(root)).toEqual(before);
    });
  }

  it('times out a hanging request after 10 seconds using fake timers', async () => {
    vi.useFakeTimers();
    const root = makeRoot();
    const before = snapshot(root);
    const hang: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    });
    const lines: string[] = [];
    const pending = pullCpExport({ fetchFn: hang, root, log: (line) => lines.push(line) });
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toEqual({ status: 'unavailable', media: 0 });
    expect(lines).toEqual(['WARN cp-pull: export unavailable']);
    expect(snapshot(root)).toEqual(before);
  });

  it('exits 0 and prints exactly one fixed warning line from the command', async () => {
    const root = makeRoot();
    const lines: string[] = [];
    const code = await cliMain({ fetchFn: (async () => { throw new TypeError('down'); }) as unknown as typeof fetch, root, log: (line) => lines.push(line) });
    expect(code).toBe(0);
    expect(lines).toEqual(['WARN cp-pull: export unavailable']);
  });

  it('treats a rejected export as exit 0 too', async () => {
    const root = makeRoot();
    const lines: string[] = [];
    const { fetchFn } = serve({ site: '{}\n', media: {} });
    expect(await cliMain({ fetchFn, root, log: (line) => lines.push(line) })).toBe(0);
    expect(lines).toEqual(['WARN cp-pull: export rejected invalid_site']);
  });
});

describe('poisoned export is rejected and nothing is written', () => {
  const good = fixtureMedia();
  const goodText = richText(good.media);

  it('rejects a site export with a non-JSON Content-Type', async () => {
    const root = makeRoot();
    const lines: string[] = [];
    const result = await pullCpExport({
      root,
      log: (line) => lines.push(line),
      fetchFn: (async () => new Response(goodText, { headers: { 'Content-Type': 'text/html' } })) as typeof fetch,
    });
    expect(result).toEqual({ status: 'rejected', code: 'invalid_site', media: 0 });
    expect(lines).toEqual(['WARN cp-pull: export rejected invalid_site']);
  });

  it('rejects a site export with no Content-Type', async () => {
    const root = makeRoot();
    const lines: string[] = [];
    const result = await pullCpExport({ root, log: (line) => lines.push(line), fetchFn: (async () => new Response(goodText)) as typeof fetch });
    expect(result).toEqual({ status: 'rejected', code: 'invalid_site', media: 0 });
    expect(lines).toEqual(['WARN cp-pull: export rejected invalid_site']);
  });

  it('accepts the exact export header application/json; charset=utf-8', async () => {
    const root = makeRoot();
    const media = good.files;
    const fetchFn = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url === SITE_URL) return new Response(goodText, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
      const found = media[url.slice(MEDIA_URL.length)];
      return found === undefined ? new Response('', { status: 404 }) : new Response(new Uint8Array(found.bytes), { headers: { 'Content-Type': found.type ?? '' } });
    }) as typeof fetch;
    const result = await pullCpExport({ root, log: () => undefined, fetchFn });
    expect(result).toEqual({ status: 'changed', media: 2 });
  });

  const edit = (change: (site: any) => void): string => {
    const site = JSON.parse(goodText);
    change(site);
    return `${JSON.stringify(site, null, 2)}\n`;
  };
  const siteCases: [string, string][] = [
    ['an extra key', edit((site) => { site.evil = true; })],
    ['a javascript: URL', edit((site) => { site.templates[0].previewUrl = 'javascript:alert(1)'; })],
    ['an http: URL', edit((site) => { site.templates[0].previewUrl = 'http://example.com/'; })],
    ['a URL with userinfo', edit((site) => { site.templates[0].previewUrl = 'https://user:pw@example.com/'; })],
    ['<b> in a name', edit((site) => { site.templates[0].nameEn = '<b>x</b>'; })],
    ['non-canonical bytes', `${JSON.stringify(JSON.parse(goodText), null, 4)}\n`],
    ['a missing final newline', goodText.trimEnd()],
    ['a CRLF body', goodText.replaceAll('\n', '\r\n')],
    ['an uppercase-hex media name', edit((site) => { site.templates[0].media.desktop.file = `${'A'.repeat(64)}.png`; })],
    ['a media name with a bad extension', edit((site) => { site.templates[0].media.desktop.file = `${'a'.repeat(64)}.svg`; })],
    ['a media name with a double extension', edit((site) => { site.templates[0].media.desktop.file = `${'a'.repeat(64)}.png.png`; })],
    ['a body over 2 MB', 'x'.repeat(2 * 1024 * 1024 + 1)],
  ];
  for (const [name, text] of siteCases) {
    it(`rejects ${name}`, async () => {
      const root = makeRoot();
      const before = snapshot(root);
      const { result, lines, calls } = await run(root, { site: text, media: good.files });
      expect(result.status).toBe('rejected');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toMatch(/^WARN cp-pull: export rejected [a-z_]+$/);
      expect(snapshot(root)).toEqual(before);
      expect(calls.filter((call) => call.url.startsWith(MEDIA_URL))).toEqual([]);
    });
  }

  // Each poisoned file is referenced by its own sha256, so only the check under test can reject it.
  const mediaCases: [string, Media, string][] = [
    ['SVG bytes served as image/png', { bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), type: 'image/png' }, 'bad_media'],
    ['a PNG with HTML after IEND', { bytes: new Uint8Array([...png(), ...new TextEncoder().encode('<html><script>alert(1)</script></html>')]), type: 'image/png' }, 'bad_media'],
    ['a mime and Content-Type mismatch', { bytes: png(), type: 'image/jpeg' }, 'bad_media'],
    ['a missing Content-Type', { bytes: png(), type: null }, 'bad_media'],
    ['a Content-Type with a parameter', { bytes: png(), type: 'image/png; charset=binary' }, 'bad_media'],
    ['an empty body', { bytes: new Uint8Array(0), type: 'image/png' }, 'bad_media'],
    ['a 409601-byte file', { bytes: new Uint8Array(409601), type: 'image/png' }, 'too_large'],
    ['dimensions that differ from the site', { bytes: png(2, 2), type: 'image/png' }, 'bad_media'],
  ];
  for (const [name, bad, code] of mediaCases) {
    it(`rejects ${name} without writing site.json or any media`, async () => {
      const root = makeRoot();
      const before = snapshot(root);
      const sha = sha256(bad.bytes);
      const site = richText({ desktop: `${sha}.png`, phone: null });
      const { result, lines } = await run(root, { site, media: { [sha]: bad } });
      expect(result).toMatchObject({ status: 'rejected', code });
      expect(lines).toEqual([`WARN cp-pull: export rejected ${code}`]);
      expect(snapshot(root)).toEqual(before);
    });
  }

  it('rejects a sha mismatch: the served bytes do not hash to the referenced name', async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const media = { ...good.files, [good.desktopSha]: { bytes: png(2, 2), type: 'image/png' } };
    const { result, lines } = await run(root, { site: goodText, media });
    expect(result).toMatchObject({ status: 'rejected', code: 'bad_media' });
    expect(lines).toEqual(['WARN cp-pull: export rejected bad_media']);
    expect(snapshot(root)).toEqual(before);
  });

  it('rejects bytes that are a valid PNG of the right size and type but do not hash to the referenced name', async () => {
    const root = makeRoot();
    const before = snapshot(root);
    // Same dimensions, same mime, same extension: only the sha256 differs (the bit depth byte of IHDR is changed).
    const tampered = png();
    tampered[24] = 16;
    expect(sha256(tampered)).not.toBe(good.desktopSha);
    const media = { ...good.files, [good.desktopSha]: { bytes: tampered, type: 'image/png' } };
    const { result, lines } = await run(root, { site: goodText, media });
    expect(result).toMatchObject({ status: 'rejected', code: 'bad_media' });
    expect(lines).toEqual(['WARN cp-pull: export rejected bad_media']);
    expect(snapshot(root)).toEqual(before);
  });

  it('never writes site.json before every media file has passed, even when the bad file is the last one', async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const media = { ...good.files, [good.phoneSha]: { bytes: new TextEncoder().encode('<svg></svg>'), type: 'image/jpeg' } };
    const { result } = await run(root, { site: goodText, media });
    expect(result.status).toBe('rejected');
    expect(snapshot(root)).toEqual(before);
    expect(readdirSync(join(root, 'public', 'media', 'cp'))).toEqual([]);
  });

  it('rejects an export that references more than 200 media files, before fetching any', async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const templates = Array.from({ length: 201 }, (_, n) => {
      const hex = n.toString(16).padStart(64, '0');
      return template(`tp_${n.toString().padStart(26, '0')}`, `t${n}`, { desktop: `${hex}.png`, phone: null });
    });
    const text = serializeCpSite({ ...richSite(good.media), templates });
    const { result, lines, calls } = await run(root, { site: text, media: {} });
    expect(result).toMatchObject({ status: 'rejected', code: 'too_many_media' });
    expect(lines).toEqual(['WARN cp-pull: export rejected too_many_media']);
    expect(calls.filter((call) => call.url.startsWith(MEDIA_URL))).toEqual([]);
    expect(snapshot(root)).toEqual(before);
  });

  it('rejects a media body that streams past the cap even when Content-Length is absent or small', async () => {
    const root = makeRoot();
    const before = snapshot(root);
    const big = new Uint8Array(409601);
    const fetchFn: typeof fetch = async (input) => {
      const url = String(input);
      if (url === SITE_URL) return new Response(goodText, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
      const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(big.slice(0, 300000)); controller.enqueue(big.slice(300000)); controller.close(); } });
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'image/png' } });
    };
    const lines: string[] = [];
    const result = await pullCpExport({ fetchFn, root, log: (line) => lines.push(line) });
    expect(result).toMatchObject({ status: 'rejected', code: 'too_large' });
    expect(snapshot(root)).toEqual(before);
  });
});

describe('counts guard (P1)', () => {
  const good = fixtureMedia();

  it('rejects an export that would empty a site with 5 visible items, and writes nothing', async () => {
    const root = makeRoot([1, 2, 3, 4, 5].map((n) => item(n)));
    const before = snapshot(root);
    const emptying = serializeCpSite({ ...richSite(good.media, false), prompts: [] });
    const { result, lines } = await run(root, { site: emptying, media: good.files });
    expect(result).toMatchObject({ status: 'rejected', code: 'would_empty_site' });
    expect(lines).toEqual(['WARN cp-pull: export rejected would_empty_site']);
    expect(snapshot(root)).toEqual(before);
  });

  it('applies an export that keeps at least one item visible through autoPublish', async () => {
    const root = makeRoot([1, 2, 3, 4, 5].map((n) => item(n)));
    const { result } = await run(root, { site: richText(good.media, true), media: good.files });
    expect(result).toEqual({ status: 'changed', media: 2 });
  });

  it('applies an export that keeps one item visible through an approved prompt id', async () => {
    const root = makeRoot([item(1), item(2)]);
    const site = richSite(good.media, false);
    const kept = serializeCpSite({ ...site, prompts: [{ id: 'item0000001', category: null, rev: 1 }] });
    const { result } = await run(root, { site: kept, media: good.files });
    expect(result).toEqual({ status: 'changed', media: 2 });
  });

  it('does not reject an emptying export when nothing is visible today', async () => {
    const root = makeRoot([item(1, true), item(2, true)]);
    const quiet = serializeCpSite({ ...richSite(good.media, false), prompts: [] });
    const { result } = await run(root, { site: quiet, media: good.files });
    expect(result.status).toBe('changed');
  });
});

describe('apply, prune and idempotence', () => {
  it('writes site.json and the full media set atomically and leaves no temporary file', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    const text = richText(good.media);
    const { result, lines } = await run(root, { site: text, media: good.files });
    expect(result).toEqual({ status: 'changed', media: 2 });
    expect(lines.filter((line) => line.startsWith('WARN'))).toEqual([]);
    expect(readFileSync(join(root, 'data', 'cp', 'site.json'), 'utf8')).toBe(text);
    expect(readdirSync(join(root, 'public', 'media', 'cp')).sort()).toEqual([good.media.desktop, good.media.phone].sort());
    expect(readFileSync(join(root, 'public', 'media', 'cp', good.media.desktop))).toEqual(Buffer.from(png()));
    expect(readdirSync(join(root, 'data', 'cp'))).toEqual(['site.json']);
  });

  it('is idempotent: a second run with the same export is unchanged and byte-identical', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    const server = { site: richText(good.media), media: good.files };
    expect((await run(root, server)).result.status).toBe('changed');
    const first = snapshot(root);
    const second = await run(root, server);
    expect(second.result).toEqual({ status: 'unchanged', media: 2 });
    expect(snapshot(root)).toEqual(first);
  });

  it('reuses verified local media without requesting it again', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    const server = { site: richText(good.media), media: good.files };
    await run(root, server);
    const second = await run(root, server);
    expect(second.calls.map((call) => call.url)).toEqual([SITE_URL]);
  });

  it('deletes unreferenced pattern files, keeps non-media sentinels outside, and stays inside public/media/cp', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    const stale = join(root, 'public', 'media', 'cp', `${'e'.repeat(64)}.webp`);
    writeFileSync(stale, webp());
    const { result } = await run(root, { site: richText(good.media), media: good.files });
    expect(result.status).toBe('changed');
    expect(existsSync(stale)).toBe(false);
    expect(readFileSync(join(root, 'data', 'sentinel.txt'), 'utf8')).toBe('data sentinel');
    expect(readFileSync(join(root, 'public', 'sentinel.txt'), 'utf8')).toBe('public sentinel');
    expect(readFileSync(join(root, 'data', 'items.json'), 'utf8')).toContain('item0000001');
  });

  it('prunes every media file when the export references none', async () => {
    const root = makeRoot();
    const stale = join(root, 'public', 'media', 'cp', `${'e'.repeat(64)}.webp`);
    writeFileSync(stale, webp());
    const empty = serializeCpSite({ version: 1, youtube: { autoPublish: true }, prompts: [], skills: [], templates: [] });
    const { result } = await run(root, { site: empty, media: {} });
    expect(result).toEqual({ status: 'changed', media: 0 });
    expect(readdirSync(join(root, 'public', 'media', 'cp'))).toEqual([]);
  });

  it('rejects the run when a non-pattern file sits in public/media/cp and changes nothing', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    writeFileSync(join(root, 'public', 'media', 'cp', 'notes.txt'), 'keep me');
    writeFileSync(join(root, 'public', 'media', 'cp', `${'E'.repeat(64)}.png`), 'uppercase');
    const before = snapshot(root);
    const { result, lines } = await run(root, { site: richText(good.media), media: good.files });
    expect(result).toMatchObject({ status: 'rejected', code: 'unexpected_files' });
    expect(lines).toEqual(['WARN cp-pull: export rejected unexpected_files']);
    expect(snapshot(root)).toEqual(before);
    expect(statSync(join(root, 'public', 'media', 'cp', 'notes.txt')).isFile()).toBe(true);
  });

  it('reuses a media file that is already present and stays unchanged when only that exists', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    writeFileSync(join(root, 'public', 'media', 'cp', good.media.desktop), png());
    const { result } = await run(root, { site: richText(good.media), media: good.files });
    expect(result).toEqual({ status: 'changed', media: 2 });
  });

  it('refetches a local media file whose bytes are tampered but still a valid PNG of the slot size', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    const tampered = png();
    tampered[24] = 16;
    expect(sha256(tampered)).not.toBe(good.desktopSha);
    writeFileSync(join(root, 'public', 'media', 'cp', good.media.desktop), tampered);
    const { result, calls } = await run(root, { site: richText(good.media), media: good.files });
    expect(result).toEqual({ status: 'changed', media: 2 });
    expect(calls.map((call) => call.url)).toContain(`${MEDIA_URL}${good.desktopSha}`);
  });

  it('refetches, then rejects with unexpected_files, when a directory sits at a media path', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    mkdirSync(join(root, 'public', 'media', 'cp', good.media.desktop));
    const before = snapshot(root);
    const { result, calls } = await run(root, { site: richText(good.media), media: good.files });
    expect(result).toEqual({ status: 'rejected', code: 'unexpected_files', media: 0 });
    expect(calls.map((call) => call.url)).toContain(`${MEDIA_URL}${good.desktopSha}`);
    expect(snapshot(root)).toEqual(before);
  });

  it('stores the second template media too, with the second export replacing the first', async () => {
    const first = fixtureMedia();
    const root = makeRoot();
    await run(root, { site: richText(first.media), media: first.files });
    const other = webp(3, 3);
    const otherSha = sha256(other);
    const next = serializeCpSite({
      ...richSite(first.media),
      templates: [template(TP_B, 'second', { desktop: `${otherSha}.webp`, phone: null, width: 3, height: 3 })],
    });
    const { result } = await run(root, { site: next, media: { [otherSha]: { bytes: other, type: 'image/webp' } } });
    expect(result).toEqual({ status: 'changed', media: 1 });
    expect(readdirSync(join(root, 'public', 'media', 'cp'))).toEqual([`${otherSha}.webp`]);
  });
});

describe('total media byte cap (M12)', () => {
  // 200 files x 409600 bytes stays under 80 MiB, so no input reaches the cap; pin the check in the source.
  it('keeps the MAX_TOTAL_BYTES check on the running total, after every media file', () => {
    const source = readFileSync(join(process.cwd(), 'scripts', 'cp-pull.ts'), 'utf8');
    expect(source).toContain('const MAX_TOTAL_BYTES = 80 * 1024 * 1024;\n');
    expect(source).toContain("    total += bytes.length;\n    if (total > MAX_TOTAL_BYTES) return rejected('too_large');\n");
  });
});

describe('requests', () => {
  it('fetches only the two constant URL forms, with redirect error, a signal and only an Accept header', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    const { calls } = await run(root, { site: richText(good.media), media: good.files });
    expect(calls.map((call) => call.url).sort()).toEqual([
      SITE_URL,
      `${MEDIA_URL}${good.desktopSha}`,
      `${MEDIA_URL}${good.phoneSha}`,
    ].sort());
    for (const call of calls) {
      expect(call.init?.redirect).toBe('error');
      expect(call.init?.signal).toBeInstanceOf(AbortSignal);
      expect(call.init?.method ?? 'GET').toBe('GET');
      expect(call.init?.body ?? null).toBeNull();
      const headers = new Headers(call.init?.headers);
      expect([...headers.keys()]).toEqual(['accept']);
    }
  });

  it('never builds a media URL from anything but a validated sha256', async () => {
    const good = fixtureMedia();
    const root = makeRoot();
    const { calls } = await run(root, { site: richText(good.media), media: good.files });
    for (const call of calls.filter((entry) => entry.url !== SITE_URL)) {
      expect(call.url.slice(MEDIA_URL.length)).toMatch(/^[0-9a-f]{64}$/);
    }
  });
});
