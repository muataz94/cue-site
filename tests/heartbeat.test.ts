import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cliMain, heartbeatText } from '../scripts/heartbeat';
import { checkHeartbeatText } from '../scripts/ci/check-ingest-artifact.mjs';

const temporaryDirectories: string[] = [];

function temporaryDataDirectory(): { path: string; url: URL } {
  const root = mkdtempSync(join(tmpdir(), 'cue heartbeat '));
  temporaryDirectories.push(root);
  const path = join(root, 'data');
  mkdirSync(path);
  return { path, url: pathToFileURL(`${path}/`) };
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('heartbeatText', () => {
  it('uses the UTC year and month at boundaries and for offset timestamps', () => {
    expect(heartbeatText(new Date('2026-11-30T23:59:59Z'))).toBe('2026-11\n');
    expect(heartbeatText(new Date('2026-12-01T00:00:00Z'))).toBe('2026-12\n');
    expect(heartbeatText(new Date('2026-11-30T23:30:00-03:00'))).toBe('2026-12\n');
  });
});

describe('heartbeat cliMain', () => {
  it('creates a missing heartbeat with LF only and reports an update', () => {
    const data = temporaryDataDirectory();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(cliMain(new Date('2026-11-25T00:00:00Z'), data.url)).toBe(0);
    const bytes = readFileSync(join(data.path, 'heartbeat.txt'));
    expect(bytes.toString('utf8')).toBe('2026-11\n');
    expect([...bytes]).not.toContain(0xef);
    expect(bytes.toString('utf8')).not.toContain('\r');
    expect(log).toHaveBeenCalledWith('heartbeat: updated');
  });

  it('is byte-idempotent in the same month and reports no change', () => {
    const data = temporaryDataDirectory();
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(cliMain(new Date('2026-11-01T00:00:00Z'), data.url)).toBe(0);
    const first = readFileSync(join(data.path, 'heartbeat.txt'));
    log.mockClear();
    expect(cliMain(new Date('2026-11-30T23:59:59Z'), data.url)).toBe(0);
    const second = readFileSync(join(data.path, 'heartbeat.txt'));

    expect(second).toEqual(first);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('heartbeat: no change');
  });

  it('rewrites the heartbeat when the UTC month changes', () => {
    const data = temporaryDataDirectory();
    writeFileSync(join(data.path, 'heartbeat.txt'), '2026-11\n', 'utf8');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(cliMain(new Date('2026-12-01T00:00:00Z'), data.url)).toBe(0);
    expect(readFileSync(join(data.path, 'heartbeat.txt'), 'utf8')).toBe('2026-12\n');
    expect(log).toHaveBeenCalledWith('heartbeat: updated');
  });

  it('returns one and a fixed error when the heartbeat cannot be written', () => {
    const root = mkdtempSync(join(tmpdir(), 'cue heartbeat '));
    temporaryDirectories.push(root);
    const fileInsteadOfDirectory = join(root, 'not-a-directory');
    writeFileSync(fileInsteadOfDirectory, 'x', 'utf8');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(
      cliMain(new Date('2026-11-25T00:00:00Z'), pathToFileURL(`${fileInsteadOfDirectory}/`)),
    ).toBe(1);
    expect(error).toHaveBeenCalledWith('ERROR heartbeat: write-failed');
  });
});

describe('real heartbeat', () => {
  it('matches the strict artifact format', () => {
    const text = readFileSync(new URL('../data/heartbeat.txt', import.meta.url), 'utf8');
    expect(checkHeartbeatText(text)).toEqual({ ok: true });
  });
});
