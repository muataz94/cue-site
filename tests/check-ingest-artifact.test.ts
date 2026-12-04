import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { existsSync, readdirSync } from 'node:fs';
import { parseCpSite, serializeCpSite } from '../src/lib/cp/site-data';
import { OWN_RELEASE, SK_A, TP_A, richSite, richText, template } from './fixtures/cp/build-site';
import { jpeg, png, webp } from './helpers/images';
import {
  checkArtifactDir,
  checkChangedPaths,
  checkCpSiteText,
  checkHeartbeatText,
  checkItemsText,
  readRegularFile,
} from '../scripts/ci/check-ingest-artifact.mjs';

type ItemRecord = Record<string, unknown>;

const scriptPath = fileURLToPath(
  new URL('../scripts/ci/check-ingest-artifact.mjs', import.meta.url),
);
const itemsPath = fileURLToPath(new URL('../data/items.json', import.meta.url));
const realItemsText = readFileSync(itemsPath, 'utf8');
const temporaryDirectories: string[] = [];

function temporaryArtifactDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'cue artifact '));
  temporaryDirectories.push(directory);
  return directory;
}

function parsedItems(): ItemRecord[] {
  return JSON.parse(realItemsText) as ItemRecord[];
}

function itemsText(items: ItemRecord[]): string {
  return `${JSON.stringify(items, null, 2)}\n`;
}

function expectRejected(result: ReturnType<typeof checkItemsText>): string {
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected rejection');
  return 'reason' in result ? result.reason : '';
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('checkChangedPaths', () => {
  it('accepts either allowlisted data file or both together', () => {
    expect(checkChangedPaths(['data/items.json'])).toEqual({ ok: true });
    expect(checkChangedPaths(['data/heartbeat.txt'])).toEqual({ ok: true });
    expect(checkChangedPaths(['data/items.json', 'data/heartbeat.txt'])).toEqual({ ok: true });
  });

  it('rejects empty, duplicate, foreign, absolute, parent and backslash paths', () => {
    expect(checkChangedPaths([])).toEqual({ ok: false, reason: 'empty' });
    for (const paths of [
      ['src/x.ts'],
      ['data/channels.json'],
      ['data/items.json.lock'],
      ['.github/workflows/ci.yml'],
      ['data\\items.json'],
      ['../data/items.json'],
      ['/data/items.json'],
      ['data/items.json', 'data/items.json'],
    ]) {
      expect(checkChangedPaths(paths)).toEqual({ ok: false, reason: 'unexpected-path' });
    }
  });
});

describe('checkItemsText', () => {
  it('accepts the real normalized archive bytes', () => {
    expect(checkItemsText(realItemsText)).toEqual({ ok: true });
  });

  it('rejects invalid JSON, non-arrays and missing final LF', () => {
    expect(checkItemsText('not json\n').ok).toBe(false);
    expect(checkItemsText('{}\n').ok).toBe(false);
    expect(checkItemsText(realItemsText.trimEnd()).ok).toBe(false);
  });

  it('rejects extra, missing and reordered item keys', () => {
    const extra = parsedItems();
    extra[0].extra = true;
    expect(checkItemsText(itemsText(extra)).ok).toBe(false);

    const missing = parsedItems();
    delete missing[0].model;
    expect(checkItemsText(itemsText(missing)).ok).toBe(false);

    const reordered = parsedItems();
    const first = reordered[0];
    reordered[0] = { title: first.title, id: first.id, ...first };
    expect(checkItemsText(itemsText(reordered)).ok).toBe(false);
  });

  it('rejects invalid IDs and URLs not built from the validated ID', () => {
    for (const id of ['shortid000', 'x" onload="a']) {
      const records = parsedItems();
      records[0].id = id;
      records[0].url = `https://www.youtube.com/watch?v=${id}`;
      records[0].thumb = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      expect(checkItemsText(itemsText(records)).ok).toBe(false);
    }

    const badUrl = parsedItems();
    badUrl[0].url = 'https://example.com/watch';
    expect(checkItemsText(itemsText(badUrl)).ok).toBe(false);

    const badThumb = parsedItems();
    badThumb[0].thumb = 'https://example.com/image.jpg';
    expect(checkItemsText(itemsText(badThumb)).ok).toBe(false);
  });

  it('rejects negative, fractional and string views plus duplicate IDs', () => {
    for (const views of [-1, 1.5, '12']) {
      const records = parsedItems();
      records[0].views = views;
      expect(checkItemsText(itemsText(records)).ok).toBe(false);
    }

    const duplicate = parsedItems();
    duplicate[1] = { ...duplicate[1], id: duplicate[0].id };
    duplicate[1].url = duplicate[0].url;
    duplicate[1].thumb = duplicate[0].thumb;
    expect(checkItemsText(itemsText(duplicate)).ok).toBe(false);
  });

  it('rejects text larger than five MiB', () => {
    const records = parsedItems();
    records[0].title = 'x'.repeat(5 * 1024 * 1024);
    expect(checkItemsText(itemsText(records)).ok).toBe(false);
  });

  it('returns fixed reasons that never contain hostile title or prompt text', () => {
    const records = parsedItems();
    records[0].title = '::warning::LEAK-TITLE';
    records[0].prompt = '::add-mask::LEAK-PROMPT';
    records[0].url = 'https://example.com/invalid';
    const reason = expectRejected(checkItemsText(itemsText(records)));
    expect(reason).not.toContain('LEAK-TITLE');
    expect(reason).not.toContain('LEAK-PROMPT');
    expect(reason).toMatch(/^[a-z-]+$/u);
  });
});

describe('checkHeartbeatText', () => {
  it('accepts only a real month with exactly one LF', () => {
    expect(checkHeartbeatText('2026-11\n')).toEqual({ ok: true });
    for (const text of ['2026-13\n', '2026-00\n', '2026-11', '2026-11\r\n']) {
      expect(checkHeartbeatText(text).ok).toBe(false);
    }
  });
});

describe('checkArtifactDir', () => {
  it('accepts valid allowlisted files in a directory whose path contains spaces', () => {
    const directory = temporaryArtifactDirectory();
    writeFileSync(join(directory, 'items.json'), realItemsText, 'utf8');
    writeFileSync(join(directory, 'heartbeat.txt'), '2026-11\n', 'utf8');
    expect(checkArtifactDir(directory)).toEqual({
      ok: true,
      files: ['heartbeat.txt', 'items.json'],
    });
  });

  it('accepts either valid file by itself', () => {
    const itemsDirectory = temporaryArtifactDirectory();
    writeFileSync(join(itemsDirectory, 'items.json'), realItemsText, 'utf8');
    expect(checkArtifactDir(itemsDirectory)).toEqual({ ok: true, files: ['items.json'] });

    const heartbeatDirectory = temporaryArtifactDirectory();
    writeFileSync(join(heartbeatDirectory, 'heartbeat.txt'), '2026-11\n', 'utf8');
    expect(checkArtifactDir(heartbeatDirectory)).toEqual({
      ok: true,
      files: ['heartbeat.txt'],
    });
  });

  it('rejects an empty folder, extra file and subfolder', () => {
    expect(checkArtifactDir(temporaryArtifactDirectory()).ok).toBe(false);

    const extra = temporaryArtifactDirectory();
    writeFileSync(join(extra, 'items.json'), realItemsText, 'utf8');
    writeFileSync(join(extra, 'extra.txt'), 'x', 'utf8');
    expect(checkArtifactDir(extra).ok).toBe(false);

    const nested = temporaryArtifactDirectory();
    mkdirSync(join(nested, 'items.json'));
    expect(checkArtifactDir(nested).ok).toBe(false);
  });

  it('rejects a symlink when the operating system permits creating it', () => {
    const directory = temporaryArtifactDirectory();
    const outside = temporaryArtifactDirectory();
    const target = join(outside, 'items.json');
    writeFileSync(target, realItemsText, 'utf8');
    // The target is a valid items file outside the artifact folder, so only the
    // symlink itself can make the check fail.
    expect(checkArtifactDir(outside)).toEqual({ ok: true, files: ['items.json'] });
    try {
      symlinkSync(target, join(directory, 'items.json'), 'file');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      expect(['EPERM', 'EACCES', 'UNKNOWN']).toContain(code);
      return;
    }
    expect(checkArtifactDir(directory).ok).toBe(false);
  });
});

describe('artifact checker CLI', () => {
  it('prints only ok for a valid artifact and a fixed reason for an invalid one', () => {
    const valid = temporaryArtifactDirectory();
    writeFileSync(join(valid, 'heartbeat.txt'), '2026-11\n', 'utf8');
    const validRun = spawnSync(process.execPath, [scriptPath, valid], {
      encoding: 'utf8',
    });
    expect(validRun.status).toBe(0);
    expect(validRun.stdout).toBe('ok\n');
    expect(validRun.stderr).toBe('');

    const invalid = temporaryArtifactDirectory();
    writeFileSync(join(invalid, 'unexpected.txt'), '::warning::LEAK', 'utf8');
    const invalidRun = spawnSync(process.execPath, [scriptPath, invalid], {
      encoding: 'utf8',
    });
    expect(invalidRun.status).toBe(1);
    expect(invalidRun.stdout).toMatch(/^[a-z-]+\n$/u);
    expect(invalidRun.stdout).not.toContain('LEAK');
    expect(invalidRun.stderr).toBe('');
  });

  it('reports unchanged for empty path input, changed for valid input and rejects foreign paths', () => {
    const unchanged = spawnSync(process.execPath, [scriptPath, '--paths'], {
      input: '',
      encoding: 'utf8',
    });
    expect(unchanged.status).toBe(0);
    expect(unchanged.stdout).toBe('unchanged\n');

    const changed = spawnSync(process.execPath, [scriptPath, '--paths'], {
      input: 'data/items.json\r\ndata/heartbeat.txt\r\n',
      encoding: 'utf8',
    });
    expect(changed.status).toBe(0);
    expect(changed.stdout).toBe('changed\n');

    const rejected = spawnSync(process.execPath, [scriptPath, '--paths'], {
      input: 'src/x.ts\n',
      encoding: 'utf8',
    });
    expect(rejected.status).toBe(1);
    expect(rejected.stdout).toBe('unexpected-path\n');
  });
});

// ---- 13h: CP paths, the cp/ artifact part, --apply and the parity corpus ----

const sha256Hex = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const A64 = 'a'.repeat(64);

describe('checkChangedPaths with the CP paths (13h)', () => {
  it('accepts the four allowed path forms, alone and together', () => {
    for (const path of ['data/items.json', 'data/heartbeat.txt', 'data/cp/site.json', `public/media/cp/${A64}.webp`, `public/media/cp/${A64}.png`, `public/media/cp/${A64}.jpg`]) {
      expect(checkChangedPaths([path]), path).toEqual({ ok: true });
    }
    expect(checkChangedPaths(['data/cp/site.json', `public/media/cp/${A64}.png`, 'data/items.json'])).toEqual({ ok: true });
  });

  it('rejects look-alike, traversal, nested, uppercase, backslash, absolute and duplicate paths', () => {
    for (const path of [
      `public/media/cp/${A64}.svg`, 'public/media/cp/x.svg', 'public/media/cp/../a', `public/media/cp/sub/${A64}.png`,
      `public/media/cp/${A64}.PNG`, `public/media/cp/${'A'.repeat(64)}.png`, `public/media/cp/${A64}.png.png`, `public/media/cp/${A64}`,
      `public/media/cp/${'a'.repeat(63)}.png`, 'data/cp/other.json', 'data/cp/site.json.bak', 'data/cp/', 'data/cp/sub/site.json',
      'data\\cp\\site.json', `public\\media\\cp\\${A64}.png`, '/data/cp/site.json', `/public/media/cp/${A64}.png`,
      '../data/cp/site.json', 'data/cp/../items.json', 'public/media/other.png', `public/media/cp/${A64}.png\r`, ' data/items.json',
    ]) {
      expect(checkChangedPaths([path]), path).toEqual({ ok: false, reason: 'unexpected-path' });
    }
    expect(checkChangedPaths(['data/cp/site.json', 'data/cp/site.json'])).toEqual({ ok: false, reason: 'unexpected-path' });
    expect(checkChangedPaths([`public/media/cp/${A64}.png`, `public/media/cp/${A64}.png`])).toEqual({ ok: false, reason: 'unexpected-path' });
  });

  it('keeps the CLI --paths behaviour for the new forms', () => {
    const input = `data/cp/site.json\npublic/media/cp/${A64}.jpg\n`;
    const accepted = spawnSync(process.execPath, [scriptPath, '--paths'], { input, encoding: 'utf8', timeout: 30_000 });
    expect([accepted.status, accepted.stdout]).toEqual([0, 'changed\n']);
    const rejected = spawnSync(process.execPath, [scriptPath, '--paths'], { input: `public/media/cp/${A64}.svg\n`, encoding: 'utf8', timeout: 30_000 });
    expect([rejected.status, rejected.stdout]).toEqual([1, 'unexpected-path\n']);
  }, 30_000);
});

function cpArtifactFiles() {
  const desktop = png();
  const phone = jpeg();
  const media = { desktop: `${sha256Hex(desktop)}.png`, phone: `${sha256Hex(phone)}.jpg` };
  return { media, files: { [media.desktop]: desktop, [media.phone]: phone } as Record<string, Uint8Array> };
}

function writeCpArtifact(directory: string, text: string, files: Record<string, Uint8Array>, withMediaDir = true): void {
  mkdirSync(join(directory, 'cp'), { recursive: true });
  writeFileSync(join(directory, 'cp', 'site.json'), text, 'utf8');
  if (withMediaDir) mkdirSync(join(directory, 'cp', 'media'), { recursive: true });
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(directory, 'cp', 'media', name), bytes);
}

describe('checkArtifactDir with the cp/ part (13h)', () => {
  it('accepts a valid cp/ part, with and without the data files, in a path with spaces', () => {
    const { media, files } = cpArtifactFiles();
    const directory = temporaryArtifactDirectory();
    writeFileSync(join(directory, 'items.json'), realItemsText, 'utf8');
    writeCpArtifact(directory, richText(media), files);
    expect(checkArtifactDir(directory)).toEqual({ ok: true, files: ['cp', 'items.json'] });

    const only = temporaryArtifactDirectory();
    writeCpArtifact(only, richText(media), files);
    expect(checkArtifactDir(only)).toEqual({ ok: true, files: ['cp'] });
  });

  it('accepts a site that references no media with a missing or empty media directory', () => {
    const text = serializeCpSite({ version: 1, youtube: { autoPublish: true }, prompts: [], skills: [], templates: [] });
    for (const withMediaDir of [false, true]) {
      const directory = temporaryArtifactDirectory();
      writeCpArtifact(directory, text, {}, withMediaDir);
      expect(checkArtifactDir(directory), String(withMediaDir)).toEqual({ ok: true, files: ['cp'] });
    }
  });

  const cases: [string, (directory: string, prepared: ReturnType<typeof cpArtifactFiles>) => void][] = [
    ['an extra file in cp/', (directory) => writeFileSync(join(directory, 'cp', 'extra.txt'), 'x')],
    ['an extra directory in cp/', (directory) => mkdirSync(join(directory, 'cp', 'other'))],
    ['a nested directory in cp/media', (directory) => mkdirSync(join(directory, 'cp', 'media', 'nested'))],
    ['an extra top-level file', (directory) => writeFileSync(join(directory, 'extra.txt'), 'x')],
    ['a missing site.json', (directory) => rmSync(join(directory, 'cp', 'site.json'))],
    ['a media file that the site does not reference', (directory) => writeFileSync(join(directory, 'cp', 'media', `${sha256Hex(webp(5, 5))}.webp`), webp(5, 5))],
    ['a referenced media file that is missing', (directory, prepared) => rmSync(join(directory, 'cp', 'media', prepared.media.phone))],
    ['a media name with uppercase hex', (directory) => writeFileSync(join(directory, 'cp', 'media', `${'A'.repeat(64)}.png`), 'x')],
    ['a media name with a bad extension', (directory) => writeFileSync(join(directory, 'cp', 'media', `${A64}.svg`), 'x')],
    ['media bytes that do not hash to their name', (directory, prepared) => writeFileSync(join(directory, 'cp', 'media', prepared.media.desktop), png(2, 2))],
    ['SVG bytes under a matching sha', (directory, prepared) => writeFileSync(join(directory, 'cp', 'media', prepared.media.desktop), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['a PNG with HTML after IEND', (directory, prepared) => writeFileSync(join(directory, 'cp', 'media', prepared.media.desktop), new Uint8Array([...png(), ...new TextEncoder().encode('<html></html>')]))],
    ['a site.json with an extra key', (directory) => {
      const site = JSON.parse(readFileSync(join(directory, 'cp', 'site.json'), 'utf8'));
      site.evil = 1;
      writeFileSync(join(directory, 'cp', 'site.json'), `${JSON.stringify(site, null, 2)}\n`);
    }],
  ];
  for (const [name, mutate] of cases) {
    it(`rejects ${name} with a fixed reason`, () => {
      const prepared = cpArtifactFiles();
      const directory = temporaryArtifactDirectory();
      writeCpArtifact(directory, richText(prepared.media), prepared.files);
      mutate(directory, prepared);
      const result = checkArtifactDir(directory);
      expect(result.ok, name).toBe(false);
      if ('reason' in result) expect(result.reason).toMatch(/^[a-z-]+$/u);
    });
  }

  it('rejects bytes that are a valid PNG of the declared size but do not hash to their name', () => {
    const prepared = cpArtifactFiles();
    const directory = temporaryArtifactDirectory();
    writeCpArtifact(directory, richText(prepared.media), prepared.files);
    const tampered = png();
    tampered[24] = 16;
    expect(sha256Hex(tampered)).not.toBe(prepared.media.desktop.slice(0, 64));
    writeFileSync(join(directory, 'cp', 'media', prepared.media.desktop), tampered);
    expect(checkArtifactDir(directory).ok).toBe(false);
  });

  it('rejects media whose size differs from the width and height the site declares', () => {
    const image = png(2, 2);
    const media = { desktop: `${sha256Hex(image)}.png`, phone: null };
    const directory = temporaryArtifactDirectory();
    writeCpArtifact(directory, richText(media), { [media.desktop]: image });
    expect(checkArtifactDir(directory).ok).toBe(false);
  });

  it('rejects a media file over 409600 bytes and a site.json over 2 MiB', () => {
    const big = new Uint8Array(409601);
    const media = { desktop: `${sha256Hex(big)}.png`, phone: null };
    const directory = temporaryArtifactDirectory();
    writeCpArtifact(directory, richText(media), { [media.desktop]: big });
    expect(checkArtifactDir(directory).ok).toBe(false);
    const huge = temporaryArtifactDirectory();
    writeCpArtifact(huge, 'x'.repeat(2 * 1024 * 1024 + 1), {});
    expect(checkArtifactDir(huge).ok).toBe(false);
  });

  it('rejects a symlinked media file when the operating system permits creating it', () => {
    const prepared = cpArtifactFiles();
    const directory = temporaryArtifactDirectory();
    writeCpArtifact(directory, richText(prepared.media), { [prepared.media.phone]: prepared.files[prepared.media.phone] });
    const outside = temporaryArtifactDirectory();
    writeFileSync(join(outside, 'real.png'), png());
    try {
      symlinkSync(join(outside, 'real.png'), join(directory, 'cp', 'media', prepared.media.desktop), 'file');
    } catch (error) {
      expect(['EPERM', 'EACCES', 'UNKNOWN']).toContain((error as NodeJS.ErrnoException).code);
      return;
    }
    expect(checkArtifactDir(directory).ok).toBe(false);
  });
});

describe('checkArtifactDir reads each cp/ file once, through one open handle (13h, js/file-system-race)', () => {
  it('has no stat or exists call that a later read could race', () => {
    const source = readFileSync(scriptPath, 'utf8');
    expect(source).not.toMatch(/\b(?:lstatSync|statSync|existsSync)\(/u);
    expect(source).toContain('fstatSync(');
    expect(source).toContain('O_NOFOLLOW');
  });

  it('rejects a directory where site.json belongs', () => {
    const directory = temporaryArtifactDirectory();
    mkdirSync(join(directory, 'cp', 'site.json'), { recursive: true });
    expect(checkArtifactDir(directory)).toEqual({ ok: false, reason: 'unexpected-path' });
  });

  it('rejects a directory where a media file belongs', () => {
    const prepared = cpArtifactFiles();
    const directory = temporaryArtifactDirectory();
    writeCpArtifact(directory, richText(prepared.media), { [prepared.media.phone]: prepared.files[prepared.media.phone] });
    mkdirSync(join(directory, 'cp', 'media', prepared.media.desktop));
    expect(checkArtifactDir(directory)).toEqual({ ok: false, reason: 'unexpected-path' });
  });

  it('keeps the exact reasons for an oversized site.json and an oversized media file', () => {
    const huge = temporaryArtifactDirectory();
    writeCpArtifact(huge, 'x'.repeat(2 * 1024 * 1024 + 1), {});
    expect(checkArtifactDir(huge)).toEqual({ ok: false, reason: 'cp-too-large' });
    const big = new Uint8Array(409601);
    const media = { desktop: `${sha256Hex(big)}.png`, phone: null };
    const directory = temporaryArtifactDirectory();
    writeCpArtifact(directory, richText(media), { [media.desktop]: big });
    expect(checkArtifactDir(directory)).toEqual({ ok: false, reason: 'invalid-cp' });
  });

  it('readRegularFile returns the bytes of a regular file and flags one over the limit', () => {
    const directory = temporaryArtifactDirectory();
    writeFileSync(join(directory, 'ok.bin'), new Uint8Array([1, 2, 3]));
    writeFileSync(join(directory, 'big.bin'), new Uint8Array(11));
    expect(Array.from((readRegularFile(join(directory, 'ok.bin'), 10) as { bytes: Uint8Array }).bytes)).toEqual([1, 2, 3]);
    expect(readRegularFile(join(directory, 'big.bin'), 10)).toEqual({ tooLarge: true });
    expect(readRegularFile(join(directory, 'missing.bin'), 10)).toBeNull();
    expect(readRegularFile(directory, 10)).toBeNull();
  });

  it('readRegularFile does not follow a symlink where O_NOFOLLOW exists', () => {
    const directory = temporaryArtifactDirectory();
    writeFileSync(join(directory, 'real.bin'), new Uint8Array([1]));
    try {
      symlinkSync(join(directory, 'real.bin'), join(directory, 'link.bin'), 'file');
    } catch (error) {
      expect(['EPERM', 'EACCES', 'UNKNOWN']).toContain((error as NodeJS.ErrnoException).code);
      return;
    }
    if (constants.O_NOFOLLOW === undefined) return;
    expect(readRegularFile(join(directory, 'link.bin'), 10)).toBeNull();
  });

  it('rejects a symlinked site.json when the operating system permits creating it', () => {
    const prepared = cpArtifactFiles();
    const directory = temporaryArtifactDirectory();
    writeCpArtifact(directory, richText(prepared.media), prepared.files);
    const outside = temporaryArtifactDirectory();
    writeFileSync(join(outside, 'site.json'), richText(prepared.media), 'utf8');
    rmSync(join(directory, 'cp', 'site.json'));
    try {
      symlinkSync(join(outside, 'site.json'), join(directory, 'cp', 'site.json'), 'file');
    } catch (error) {
      expect(['EPERM', 'EACCES', 'UNKNOWN']).toContain((error as NodeJS.ErrnoException).code);
      return;
    }
    expect(checkArtifactDir(directory).ok).toBe(false);
  });
});

describe('--apply (13h)', () => {
  function makeRoot(): string {
    const root = temporaryArtifactDirectory();
    mkdirSync(join(root, 'data', 'cp'), { recursive: true });
    mkdirSync(join(root, 'public', 'media', 'cp'), { recursive: true });
    writeFileSync(join(root, 'data', 'items.json'), '[]\n');
    writeFileSync(join(root, 'data', 'heartbeat.txt'), '2026-10\n');
    writeFileSync(join(root, 'data', 'cp', 'site.json'), serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] }));
    writeFileSync(join(root, 'data', 'sentinel.txt'), 'sentinel');
    return root;
  }
  const apply = (root: string, artifact: string, list: string) =>
    spawnSync(process.execPath, [scriptPath, '--apply', artifact, list], { cwd: root, encoding: 'utf8', timeout: 30_000 });
  const tree = (root: string): string[] => (readdirSync(root, { recursive: true }) as string[]).map((entry) => entry.replaceAll('\\', '/')).sort();

  it('writes exactly the expected files and a NUL separated, sorted path list that the --paths check accepts', () => {
    const { media, files } = cpArtifactFiles();
    const root = makeRoot();
    const stale = `public/media/cp/${'e'.repeat(64)}.webp`;
    writeFileSync(join(root, stale), webp());
    const artifact = temporaryArtifactDirectory();
    writeFileSync(join(artifact, 'items.json'), realItemsText, 'utf8');
    writeFileSync(join(artifact, 'heartbeat.txt'), '2026-11\n', 'utf8');
    writeCpArtifact(artifact, richText(media), files);
    const listFile = join(temporaryArtifactDirectory(), 'apply-paths');

    const run = apply(root, artifact, listFile);
    expect([run.status, run.stdout, run.stderr]).toEqual([0, 'ok\n', '']);
    expect(readFileSync(join(root, 'data', 'items.json'), 'utf8')).toBe(realItemsText);
    expect(readFileSync(join(root, 'data', 'heartbeat.txt'), 'utf8')).toBe('2026-11\n');
    expect(readFileSync(join(root, 'data', 'cp', 'site.json'), 'utf8')).toBe(richText(media));
    expect(readdirSync(join(root, 'public', 'media', 'cp')).sort()).toEqual([media.desktop, media.phone].sort());
    expect(readFileSync(join(root, 'data', 'sentinel.txt'), 'utf8')).toBe('sentinel');

    const raw = readFileSync(listFile, 'utf8');
    expect(raw.endsWith('\0')).toBe(true);
    const listed = raw.split('\0').slice(0, -1);
    expect(listed).toEqual([
      'data/cp/site.json', 'data/heartbeat.txt', 'data/items.json', stale,
      `public/media/cp/${media.desktop}`, `public/media/cp/${media.phone}`,
    ].sort());
    expect(checkChangedPaths(listed)).toEqual({ ok: true });
    const viaCli = spawnSync(process.execPath, [scriptPath, '--paths'], { input: listed.join('\n'), encoding: 'utf8', timeout: 30_000 });
    expect(viaCli.stdout).toBe('changed\n');
  }, 30_000);

  it('is idempotent: a second apply of the same artifact lists nothing', () => {
    const { media, files } = cpArtifactFiles();
    const root = makeRoot();
    const artifact = temporaryArtifactDirectory();
    writeCpArtifact(artifact, richText(media), files);
    const listFile = join(temporaryArtifactDirectory(), 'apply-paths');
    expect(apply(root, artifact, listFile).status).toBe(0);
    const before = tree(root);
    expect(apply(root, artifact, listFile).status).toBe(0);
    expect(readFileSync(listFile, 'utf8')).toBe('');
    expect(tree(root)).toEqual(before);
  }, 30_000);

  it('leaves public/media/cp alone when the artifact has no cp/ part', () => {
    const root = makeRoot();
    const keep = join(root, 'public', 'media', 'cp', `${A64}.png`);
    writeFileSync(keep, png());
    const artifact = temporaryArtifactDirectory();
    writeFileSync(join(artifact, 'heartbeat.txt'), '2026-11\n', 'utf8');
    const listFile = join(temporaryArtifactDirectory(), 'apply-paths');
    expect(apply(root, artifact, listFile).status).toBe(0);
    expect(existsSync(keep)).toBe(true);
    expect(readFileSync(listFile, 'utf8')).toBe('data/heartbeat.txt\0');
  }, 30_000);

  it('refuses an items artifact that hides every item visible today before writing', () => {
    const root = makeRoot();
    const visible = parsedItems().slice(0, 5).map((item) => ({ ...item, hidden: false }));
    writeFileSync(join(root, 'data', 'items.json'), itemsText(visible));
    const artifact = temporaryArtifactDirectory();
    writeFileSync(join(artifact, 'items.json'), itemsText(visible.map((item) => ({ ...item, hidden: true }))));
    const before = tree(root);
    const run = apply(root, artifact, join(temporaryArtifactDirectory(), 'apply-paths'));
    expect([run.status, run.stdout]).toEqual([1, 'would-empty-site\n']);
    expect(tree(root)).toEqual(before);
  });

  const gatedSite = (ids: string[]): string => serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: ids.map((id) => ({ id, category: null, rev: 1 })), skills: [], templates: [] });
  const fiveVisibleRoot = (): string => {
    const root = makeRoot();
    writeFileSync(join(root, 'data', 'items.json'), itemsText(parsedItems().slice(0, 5).map((item) => ({ ...item, hidden: false }))));
    return root;
  };

  it('refuses a site.json that takes 5 visible items (seed rule) to 0 before writing', () => {
    const root = fiveVisibleRoot();
    const artifact = temporaryArtifactDirectory();
    writeCpArtifact(artifact, gatedSite([String(parsedItems()[6].id)]), {});
    const before = tree(root);
    const run = apply(root, artifact, join(temporaryArtifactDirectory(), 'apply-paths'));
    expect([run.status, run.stdout]).toEqual([1, 'would-empty-site\n']);
    expect(tree(root)).toEqual(before);
    expect(readFileSync(join(root, 'data', 'sentinel.txt'), 'utf8')).toBe('sentinel');
  });

  it('applies an all-hidden items artifact when nothing is visible today (0 to 0)', () => {
    const root = makeRoot();
    const artifact = temporaryArtifactDirectory();
    writeFileSync(join(artifact, 'items.json'), itemsText(parsedItems().slice(0, 5).map((item) => ({ ...item, hidden: true }))));
    const run = apply(root, artifact, join(temporaryArtifactDirectory(), 'apply-paths'));
    expect([run.status, run.stdout]).toEqual([0, 'ok\n']);
  });

  it('applies a site.json that takes 5 visible items to 1', () => {
    const root = fiveVisibleRoot();
    const artifact = temporaryArtifactDirectory();
    writeCpArtifact(artifact, gatedSite([String(parsedItems()[0].id)]), {});
    const run = apply(root, artifact, join(temporaryArtifactDirectory(), 'apply-paths'));
    expect([run.status, run.stdout]).toEqual([0, 'ok\n']);
  });

  it('rejects the run before any write when public/media/cp holds a non-pattern file', () => {
    const { media, files } = cpArtifactFiles();
    const root = makeRoot();
    writeFileSync(join(root, 'public', 'media', 'cp', 'notes.txt'), 'keep');
    const artifact = temporaryArtifactDirectory();
    writeFileSync(join(artifact, 'heartbeat.txt'), '2026-11\n', 'utf8');
    writeCpArtifact(artifact, richText(media), files);
    const before = tree(root);
    const run = apply(root, artifact, join(temporaryArtifactDirectory(), 'apply-paths'));
    expect([run.status, run.stdout]).toEqual([1, 'unexpected-path\n']);
    expect(tree(root)).toEqual(before);
    expect(readFileSync(join(root, 'data', 'heartbeat.txt'), 'utf8')).toBe('2026-10\n');
  }, 30_000);

  it('rejects an invalid artifact without writing anything', () => {
    const root = makeRoot();
    const artifact = temporaryArtifactDirectory();
    writeFileSync(join(artifact, 'extra.txt'), '::warning::LEAK');
    const before = tree(root);
    const run = apply(root, artifact, join(temporaryArtifactDirectory(), 'apply-paths'));
    expect(run.status).toBe(1);
    expect(run.stdout).toMatch(/^[a-z-]+\n$/u);
    expect(run.stdout).not.toContain('LEAK');
    expect(tree(root)).toEqual(before);
  }, 30_000);

  it('answers a missing argument with a fixed reason', () => {
    const run = spawnSync(process.execPath, [scriptPath, '--apply'], { encoding: 'utf8', timeout: 30_000 });
    expect([run.status, run.stdout]).toEqual([1, 'invalid-arguments\n']);
  }, 30_000);
});

describe('structural parity with parseCpSite (13h, threat 10)', () => {
  const good = cpArtifactFiles();
  const goodText = richText(good.media);
  const BIDI = '\u202E';
  const ZWSP = '\u200B';
  const edit = (change: (site: any) => void): string => {
    const site = JSON.parse(goodText);
    change(site);
    return `${JSON.stringify(site, null, 2)}\n`;
  };
  const corpus: [string, string][] = [
    ['extra top key', edit((s) => { s.evil = 1; })],
    ['missing youtube', edit((s) => { delete s.youtube; })],
    ['version 2', edit((s) => { s.version = 2; })],
    ['autoPublish string', edit((s) => { s.youtube.autoPublish = 'yes'; })],
    ['key order swapped', edit((s) => { const version = s.version; delete s.version; s.version = version; })],
    ['prompts unsorted', edit((s) => { s.prompts.reverse(); })],
    ['prompt duplicate id', edit((s) => { s.prompts[1].id = s.prompts[0].id; })],
    ['prompt bad id', edit((s) => { s.prompts[0].id = 'short'; })],
    ['prompt bad category', edit((s) => { s.prompts[0].category = 'cats'; })],
    ['prompt rev 0', edit((s) => { s.prompts[0].rev = 0; })],
    ['prompt rev fraction', edit((s) => { s.prompts[0].rev = 1.5; })],
    ['prompt extra key', edit((s) => { s.prompts[0].extra = 1; })],
    ['skill bad id', edit((s) => { s.skills[0].id = 'sk_short'; })],
    ['skill repo dot dot', edit((s) => { s.skills[0].repoName = '..'; })],
    ['skill repo ends .git', edit((s) => { s.skills[0].repoName = 'skills.git'; })],
    ['skill owner too long', edit((s) => { s.skills[0].repoOwner = 'a'.repeat(40); })],
    ['skill owner dash start', edit((s) => { s.skills[0].repoOwner = '-bad'; })],
    ['skill name angle brackets', edit((s) => { s.skills[0].displayName = '<b>x</b>'; })],
    ['skill name newline', edit((s) => { s.skills[0].displayName = 'a\nb'; })],
    ['skill name 81 chars', edit((s) => { s.skills[0].displayName = 'x'.repeat(81); })],
    ['skill name empty', edit((s) => { s.skills[0].displayName = ''; })],
    ['skill name bidi override', edit((s) => { s.skills[0].displayName = `a${BIDI}b`; })],
    ['skill name zero width space', edit((s) => { s.skills[0].displayName = `a${ZWSP}b`; })],
    ['skill name tab', edit((s) => { s.skills[0].displayName = 'a\tb'; })],
    ['skill name padded', edit((s) => { s.skills[0].displayName = ' padded '; })],
    ['skill name lone surrogate', edit((s) => { s.skills[0].displayName = 'a\uD800b'; })],
    ['skill name not NFC', edit((s) => { s.skills[0].displayName = 'e\u0301'; })],
    ['skill description four lines', edit((s) => { s.skills[0].descriptionEn = 'a\nb\nc\nd'; })],
    ['skill description 281 chars', edit((s) => { s.skills[0].descriptionEn = 'x'.repeat(281); })],
    ['skill description CR', edit((s) => { s.skills[0].descriptionEn = 'a\r\nb'; })],
    ['skill nine tags', edit((s) => { s.skills[0].tags = Array.from({ length: 9 }, (_, n) => `t${n}`); })],
    ['skill uppercase tag', edit((s) => { s.skills[0].tags = ['Claude']; })],
    ['skill duplicate tag', edit((s) => { s.skills[0].tags = ['a', 'a']; })],
    ['skill bad category', edit((s) => { s.skills[0].category = 'Bad Category'; })],
    ['skill unknown license', edit((s) => { s.skills[0].licenseSpdx = 'WTFPL'; })],
    ['skill negative stars', edit((s) => { s.skills[0].stars = -1; })],
    ['skill fractional forks', edit((s) => { s.skills[0].forks = 1.5; })],
    ['skill bad pushedAt', edit((s) => { s.skills[0].pushedAt = '2026-13-01T00:00:00Z'; })],
    ['skill pushedAt with millis', edit((s) => { s.skills[0].pushedAt = '2026-11-01T12:30:00.000Z'; })],
    ['skill homepage http', edit((s) => { s.skills[0].homepageUrl = 'http://example.com/'; })],
    ['skill homepage javascript', edit((s) => { s.skills[0].homepageUrl = 'javascript:alert(1)'; })],
    ['skill homepage userinfo', edit((s) => { s.skills[0].homepageUrl = 'https://u:p@example.com/'; })],
    ['skill homepage IP', edit((s) => { s.skills[0].homepageUrl = 'https://127.0.0.1/'; })],
    ['skill homepage localhost', edit((s) => { s.skills[0].homepageUrl = 'https://localhost/'; })],
    ['skill homepage not normalised', edit((s) => { s.skills[0].homepageUrl = 'https://EXAMPLE.com'; })],
    ['skill homepage 301 chars', edit((s) => { s.skills[0].homepageUrl = `https://example.com/${'a'.repeat(290)}`; })],
    ['skill install non ASCII', edit((s) => { s.skills[0].installCommand = 'npx caf\u00E9'; })],
    ['skill install empty', edit((s) => { s.skills[0].installCommand = ''; })],
    ['skill install 301 chars', edit((s) => { s.skills[0].installCommand = 'x'.repeat(301); })],
    ['skill language invalid', edit((s) => { s.skills[0].language = 'fr'; })],
    ['skill language rule en with Arabic text', edit((s) => { s.skills[0].language = 'en'; })],
    ['skill sortOrder 10000', edit((s) => { s.skills[0].sortOrder = 10000; })],
    ['skill pinned string', edit((s) => { s.skills[0].pinned = 'no'; })],
    ['skill duplicate repo', edit((s) => { s.skills.push({ ...s.skills[0], id: `sk_${'B'.repeat(26)}`, repoOwner: 'ANTHROPICS', repoName: 'Skills' }); })],
    ['template bad id', edit((s) => { s.templates[0].id = 'tp_x'; })],
    ['template slug uppercase', edit((s) => { s.templates[0].slug = 'Landing'; })],
    ['template kind invalid', edit((s) => { s.templates[0].kind = 'mine'; })],
    ['template category invalid', edit((s) => { s.templates[0].category = 'games'; })],
    ['template preview http', edit((s) => { s.templates[0].previewUrl = 'http://example.com/'; })],
    ['template preview javascript', edit((s) => { s.templates[0].previewUrl = 'javascript:alert(1)'; })],
    ['template preview userinfo', edit((s) => { s.templates[0].previewUrl = 'https://u:p@example.com/'; })],
    ['template download wrong repo for own', edit((s) => { s.templates[0].downloadUrl = 'https://github.com/other/repo/releases/download/v1/a.zip'; })],
    ['template download not github', edit((s) => { s.templates[0].downloadUrl = 'https://example.com/a.zip'; })],
    ['template download bytes missing for a release file', edit((s) => { s.templates[0].downloadBytes = null; })],
    ['template download bytes zero', edit((s) => { s.templates[0].downloadBytes = 0; })],
    ['template download bytes over 2 GiB', edit((s) => { s.templates[0].downloadBytes = 2147483649; })],
    ['template name angle brackets', edit((s) => { s.templates[0].nameEn = '<img src=x onerror=alert(1)>'; })],
    ['template name Arabic null for en_ar', edit((s) => { s.templates[0].nameAr = null; })],
    ['template licence null', edit((s) => { s.templates[0].licenseSpdx = null; })],
    ['template no placements', edit((s) => { for (const key of ['placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch']) s.templates[0][key] = false; })],
    ['template media file uppercase', edit((s) => { s.templates[0].media.desktop.file = `${'A'.repeat(64)}.png`; })],
    ['template media file svg', edit((s) => { s.templates[0].media.desktop.file = `${A64}.svg`; })],
    ['template media width 2561', edit((s) => { s.templates[0].media.desktop.width = 2561; })],
    ['template media height 0', edit((s) => { s.templates[0].media.desktop.height = 0; })],
    ['template media desktop null', edit((s) => { s.templates[0].media.desktop = null; })],
    ['template media phone bad', edit((s) => { s.templates[0].media.phone = { file: 'x', width: 1, height: 1 }; })],
    ['template media extra key', edit((s) => { s.templates[0].media.desktop.mime = 'image/png'; })],
    ['template duplicate slug', edit((s) => { s.templates.push({ ...s.templates[0], id: `tp_${'B'.repeat(26)}` }); })],
    ['template unsorted ids', edit((s) => { s.templates.unshift({ ...s.templates[0], id: `tp_${'B'.repeat(26)}`, slug: 'other' }); })],
    ['indent 4', `${JSON.stringify(JSON.parse(goodText), null, 4)}\n`],
    ['compact', `${JSON.stringify(JSON.parse(goodText))}\n`],
    ['missing final LF', goodText.trimEnd()],
    ['double final LF', `${goodText}\n`],
    ['CRLF', goodText.replaceAll('\n', '\r\n')],
    ['BOM', `\uFEFF${goodText}`],
    ['not JSON', '{not json}\n'],
    ['array root', '[]\n'],
    ['null root', 'null\n'],
    ['over 2 MiB', `${'x'.repeat(2 * 1024 * 1024 + 1)}\n`],
  ];

  it('rejects every corpus case that parseCpSite rejects, and parseCpSite really rejects each one', () => {
    expect(corpus.length).toBeGreaterThan(80);
    for (const [name, text] of corpus) {
      let parserRejects = false;
      try {
        parseCpSite(text);
      } catch {
        parserRejects = true;
      }
      expect(parserRejects, `parseCpSite should reject: ${name}`).toBe(true);
      expect(checkCpSiteText(text).ok, `checker should reject: ${name}`).toBe(false);
    }
  });

  it('gives fixed lower-case reasons only', () => {
    for (const [, text] of corpus) {
      const result = checkCpSiteText(text);
      if ('reason' in result) expect(result.reason).toMatch(/^[a-z-]+$/u);
    }
  });

  it('accepts every valid site that parseCpSite accepts', () => {
    const media = { ...good.media };
    const base = richSite(good.media);
    const valid: string[] = [
      goodText,
      richText({ desktop: good.media.desktop, phone: null }),
      serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] }),
      serializeCpSite({
        ...base,
        skills: [{ ...base.skills[0], descriptionEn: 'Line one\nLine two\nLine three', descriptionAr: null, language: 'en', licenseSpdx: null, stars: null, forks: null, pushedAt: null, homepageUrl: null, installCommand: null, archived: true, isFork: true, tags: [] }],
      }),
      serializeCpSite({
        ...base,
        templates: [
          template(TP_A, 'curated-one', media, { kind: 'curated', downloadUrl: 'https://github.com/someone/their-repo', downloadBytes: null, language: 'en', nameAr: null, descAr: null }),
          template(`tp_${'B'.repeat(26)}`, 'own-two', media, { downloadUrl: OWN_RELEASE, placeTemplatesPage: false, placeHome: false, placeCategory: false, placeSearch: true }),
        ],
      }),
      serializeCpSite({ ...base, skills: [{ ...base.skills[0], id: SK_A, displayName: '\u0645\u0647\u0627\u0631\u0629', descriptionEn: null, descriptionAr: '\u0648\u0635\u0641', language: 'ar' }] }),
    ];
    for (const text of valid) {
      expect(() => parseCpSite(text)).not.toThrow();
      expect(checkCpSiteText(text)).toEqual({ ok: true });
    }
  });
});
