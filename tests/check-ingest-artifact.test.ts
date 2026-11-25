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
import {
  checkArtifactDir,
  checkChangedPaths,
  checkHeartbeatText,
  checkItemsText,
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
  return result.reason;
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
