import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cliMain, waitForRun } from '../scripts/ci/wait-for-run.mjs';

const repository = 'muataz94/cue-site';
const runId = '45706480058';
const found = { status: 0, stdout: `${runId}\n`, stderr: '' };
const notFound = { status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)\n' };
const serverError = { status: 1, stdout: '', stderr: 'gh: Server Error (HTTP 500)\n' };

function fakes(results: Array<{ status: number | null; stdout: string; stderr: string }>) {
  const exec = vi.fn((_args: string[]) => {
    const next = results.shift();
    if (next === undefined) throw new Error('unexpected exec call');
    return Promise.resolve(next);
  });
  const sleep = vi.fn((_ms: number) => Promise.resolve());
  return { exec, sleep };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('waitForRun', () => {
  it('retries a 404 and succeeds once the run is visible', async () => {
    const { exec, sleep } = fakes([notFound, notFound, found]);
    await expect(waitForRun({ repository, runId, exec, sleep })).resolves.toBe('found');
    expect(exec).toHaveBeenCalledTimes(3);
    expect(exec).toHaveBeenCalledWith([
      'api',
      `repos/${repository}/actions/runs/${runId}`,
      '--jq',
      '.id',
    ]);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(3000);
  });

  it('succeeds on the first try without sleeping', async () => {
    const { exec, sleep } = fakes([found]);
    await expect(waitForRun({ repository, runId, exec, sleep })).resolves.toBe('found');
    expect(exec).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it('fails after 10 tries when the run is always 404', async () => {
    const { exec, sleep } = fakes(Array.from({ length: 10 }, () => ({ ...notFound })));
    await expect(waitForRun({ repository, runId, exec, sleep })).rejects.toThrow('run-not-found');
    expect(exec).toHaveBeenCalledTimes(10);
    expect(sleep).toHaveBeenCalledTimes(9);
    for (const call of sleep.mock.calls) expect(call[0]).toBe(3000);
  });

  it('fails on the first non-404 error without retrying', async () => {
    for (const error of [
      serverError,
      { status: 1, stdout: '', stderr: 'gh: Forbidden (HTTP 403)\n' },
      { status: 1, stdout: '', stderr: 'error connecting to api.github.com\n' },
      { status: null, stdout: '', stderr: '' },
    ]) {
      const { exec, sleep } = fakes([error, found]);
      await expect(waitForRun({ repository, runId, exec, sleep })).rejects.toThrow('api-error');
      expect(exec).toHaveBeenCalledTimes(1);
      expect(sleep).not.toHaveBeenCalled();
    }
  });

  it('fails when a successful response is not the requested run', async () => {
    for (const stdout of ['1\n', '', `${runId}0\n`, 'null\n']) {
      const { exec, sleep } = fakes([{ status: 0, stdout, stderr: '' }]);
      await expect(waitForRun({ repository, runId, exec, sleep })).rejects.toThrow('api-error');
      expect(sleep).not.toHaveBeenCalled();
    }
  });

  it('rejects a non-numeric run id or bad repository before calling gh', async () => {
    for (const badId of ['abc', '', '0', '012', '1 2', '1;id', '../1', 123]) {
      const { exec, sleep } = fakes([found]);
      await expect(
        waitForRun({ repository, runId: badId as string, exec, sleep }),
      ).rejects.toThrow('invalid-run-id');
      expect(exec).not.toHaveBeenCalled();
    }
    for (const badRepository of ['', 'owner', 'owner/repo/x', 'owner/re po', '../x/y']) {
      const { exec, sleep } = fakes([found]);
      await expect(
        waitForRun({ repository: badRepository, runId, exec, sleep }),
      ).rejects.toThrow('invalid-run-id');
      expect(exec).not.toHaveBeenCalled();
    }
  });
});

describe('wait-for-run cli', () => {
  it('returns 0 silently when the run is found', async () => {
    const { exec, sleep } = fakes([notFound, found]);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(cliMain([repository, runId], { exec, sleep })).resolves.toBe(0);
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('fails closed with fixed text and never prints gh output', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const secretish = { status: 1, stdout: 'raw body', stderr: 'gh: Bad (HTTP 500) raw body\n' };
    const { exec, sleep } = fakes([secretish]);
    await expect(cliMain([repository, runId], { exec, sleep })).resolves.toBe(1);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('ERROR wait-for-run: api-error');

    const always404 = fakes(Array.from({ length: 10 }, () => ({ ...notFound })));
    await expect(cliMain([repository, runId], always404)).resolves.toBe(1);
    expect(error).toHaveBeenLastCalledWith('ERROR wait-for-run: run-not-found');

    const wrongArgs = fakes([found]);
    await expect(cliMain([repository], wrongArgs)).resolves.toBe(1);
    expect(error).toHaveBeenLastCalledWith('ERROR wait-for-run: invalid-run-id');
    expect(wrongArgs.exec).not.toHaveBeenCalled();
  });

  it('runs as a Node CLI and rejects a non-numeric id without calling gh', () => {
    const script = fileURLToPath(new URL('../scripts/ci/wait-for-run.mjs', import.meta.url));
    const run = spawnSync(process.execPath, [script, repository, 'not-a-run'], {
      encoding: 'utf8',
      env: { ...process.env, PATH: '' },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe('ERROR wait-for-run: invalid-run-id\n');
  });
});
