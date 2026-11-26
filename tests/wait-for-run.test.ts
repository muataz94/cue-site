import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requiredCheckPayload } from '../scripts/ci/required-check.mjs';
import { cliMain, waitForRun } from '../scripts/ci/wait-for-run.mjs';

const repository = 'muataz94/cue-site';
const runId = '45706480058';
const headSha = 'a'.repeat(40);
const runUrl = `https://github.com/${repository}/actions/runs/${runId}`;
const expected = { headSha, runUrl, serverUrl: 'https://github.com', repository };

type Result = { status: number | null; stdout: string; stderr: string };

function apiRun(fields: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: Number(runId),
    name: 'ci',
    event: 'workflow_dispatch',
    head_sha: headSha,
    status: 'completed',
    conclusion: 'success',
    html_url: runUrl,
    url: `https://api.github.com/repos/${repository}/actions/runs/${runId}`,
    run_attempt: 1,
    display_title: 'raw title',
    ...fields,
  };
}

const ok = (fields: Record<string, unknown> = {}): Result => ({
  status: 0,
  stdout: `${JSON.stringify(apiRun(fields))}\n`,
  stderr: '',
});
const running = (): Result => ok({ status: 'in_progress', conclusion: null });
const queued = (): Result => ok({ status: 'queued', conclusion: null });
const notFound = (): Result => ({
  status: 1,
  stdout: '{"message":"Not Found"}',
  stderr: 'gh: Not Found (HTTP 404)\n',
});
const serverError: Result = { status: 1, stdout: '', stderr: 'gh: Server Error (HTTP 500)\n' };
const forbidden: Result = { status: 1, stdout: '', stderr: 'gh: Forbidden (HTTP 403)\n' };

// The object `gh run view --json name,event,headSha,status,conclusion,url` emits
// (gh encodes a map, so keys come out sorted).
const viewShape = {
  conclusion: 'success',
  event: 'workflow_dispatch',
  headSha,
  name: 'ci',
  status: 'completed',
  url: runUrl,
};

function fakes(results: Result[]) {
  let clock = 0;
  const exec = vi.fn((_args: string[]) => {
    const next = results.shift();
    if (next === undefined) throw new Error('unexpected exec call');
    return Promise.resolve(next);
  });
  const sleep = vi.fn((ms: number) => {
    clock += ms;
    return Promise.resolve();
  });
  const now = vi.fn(() => clock);
  return { exec, sleep, now };
}

const tempDirs: string[] = [];
function tempOutput() {
  const dir = mkdtempSync(join(tmpdir(), 'wait-for-run-'));
  tempDirs.push(dir);
  return join(dir, 'ci-run.json');
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('waitForRun', () => {
  it('tolerates a first 404, polls an unfinished run and returns the gh run view shape', async () => {
    const f = fakes([notFound(), queued(), running(), ok()]);
    const run = await waitForRun({ repository, runId, ...f });
    expect(run).toStrictEqual(viewShape);
    expect(Object.keys(run)).toEqual(['conclusion', 'event', 'headSha', 'name', 'status', 'url']);
    expect(f.exec).toHaveBeenCalledTimes(4);
    for (const call of f.exec.mock.calls) {
      expect(call[0]).toEqual(['api', `repos/${repository}/actions/runs/${runId}`]);
    }
    expect(f.sleep).toHaveBeenCalledTimes(3);
    for (const call of f.sleep.mock.calls) expect(call[0]).toBe(10000);
  });

  it('returns at once without sleeping when the run is already complete', async () => {
    const f = fakes([ok()]);
    await expect(waitForRun({ repository, runId, ...f })).resolves.toStrictEqual(viewShape);
    expect(f.exec).toHaveBeenCalledTimes(1);
    expect(f.sleep).not.toHaveBeenCalled();
  });

  it('tolerates a 404 in the middle of polling, after the run was visible', async () => {
    const f = fakes([running(), notFound(), running(), notFound(), notFound(), ok()]);
    await expect(waitForRun({ repository, runId, ...f })).resolves.toStrictEqual(viewShape);
    expect(f.exec).toHaveBeenCalledTimes(6);
    expect(f.sleep).toHaveBeenCalledTimes(5);
  });

  it('fails with run-not-found after 20 404s in total', async () => {
    const always = fakes(Array.from({ length: 20 }, notFound));
    await expect(waitForRun({ repository, runId, ...always })).rejects.toThrow('run-not-found');
    expect(always.exec).toHaveBeenCalledTimes(20);
    expect(always.sleep).toHaveBeenCalledTimes(19);

    // The budget counts every 404, not only consecutive ones.
    const mixed: Result[] = [];
    for (let index = 0; index < 20; index += 1) mixed.push(notFound(), running());
    const scattered = fakes(mixed);
    await expect(waitForRun({ repository, runId, ...scattered })).rejects.toThrow('run-not-found');
    expect(scattered.exec).toHaveBeenCalledTimes(39);

    // 19 404s are still within the budget.
    const within = fakes([...Array.from({ length: 19 }, notFound), ok()]);
    await expect(waitForRun({ repository, runId, ...within })).resolves.toStrictEqual(viewShape);
  });

  it('fails on the first non-404 error without retrying, at any point', async () => {
    for (const error of [
      serverError,
      forbidden,
      { status: 1, stdout: '', stderr: 'error connecting to api.github.com\n' },
      { status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 4040)\n' },
      { status: 0, stdout: '', stderr: 'gh: Not Found (HTTP 404)\n' },
      { status: null, stdout: '', stderr: '' },
      { status: 0, stdout: 'not json', stderr: '' },
      { status: 0, stdout: '[]', stderr: '' },
      { status: 0, stdout: 'null', stderr: '' },
    ]) {
      const first = fakes([{ ...error }, ok()]);
      await expect(waitForRun({ repository, runId, ...first }), JSON.stringify(error)).rejects.toThrow('api-error');
      expect(first.exec).toHaveBeenCalledTimes(1);
      expect(first.sleep).not.toHaveBeenCalled();

      const later = fakes([running(), { ...error }, ok()]);
      await expect(waitForRun({ repository, runId, ...later })).rejects.toThrow('api-error');
      expect(later.exec).toHaveBeenCalledTimes(2);
      expect(later.sleep).toHaveBeenCalledTimes(1);
    }
  });

  it('fails with run-timeout once the 15 minute deadline passes', async () => {
    const f = fakes(Array.from({ length: 200 }, running));
    await expect(waitForRun({ repository, runId, ...f })).rejects.toThrow('run-timeout');
    // 15 min at 10 s intervals: 90 sleeps, 91 lookups, never a sleep past the deadline.
    expect(f.exec).toHaveBeenCalledTimes(91);
    expect(f.sleep).toHaveBeenCalledTimes(90);
    expect(f.now.mock.results.at(-1)?.value).toBe(15 * 60 * 1000);

    // The deadline also bounds a 404 phase.
    const slow = fakes(Array.from({ length: 200 }, (_, index) => (index % 10 === 0 ? notFound() : running())));
    await expect(waitForRun({ repository, runId, ...slow })).rejects.toThrow('run-timeout');
    expect(slow.exec).toHaveBeenCalledTimes(91);
  });

  it('fails with run-failed for any conclusion but success', async () => {
    for (const conclusion of [
      'failure',
      'cancelled',
      'timed_out',
      'skipped',
      'neutral',
      'action_required',
      'startup_failure',
      'stale',
      'Success',
    ]) {
      const f = fakes([running(), ok({ conclusion })]);
      await expect(waitForRun({ repository, runId, ...f }), conclusion).rejects.toThrow('run-failed');
      expect(f.exec).toHaveBeenCalledTimes(2);
    }
  });

  it('fails when the response is not the requested run or a field is malformed', async () => {
    for (const fields of [
      { id: 1 },
      { id: Number(runId) + 1 },
      { id: runId },
      { id: null },
      { id: undefined },
      { status: 1 },
      { status: null },
      { name: 7 },
      { event: null },
      { head_sha: undefined },
      { html_url: 42 },
      { conclusion: 5 },
      { conclusion: null },
    ]) {
      const f = fakes([ok(fields)]);
      await expect(waitForRun({ repository, runId, ...f }), JSON.stringify(fields)).rejects.toThrow('api-error');
      expect(f.sleep).not.toHaveBeenCalled();
    }
  });

  it('leaves the semantic decision to required-check, which accepts the output', async () => {
    const run = await waitForRun({ repository, runId, ...fakes([ok()]) });
    expect(() => requiredCheckPayload(run, expected)).not.toThrow();

    // A successful run of another workflow, event, commit or URL passes through
    // unchanged and is rejected by required-check, not hidden by the poller.
    for (const fields of [
      { name: 'deploy' },
      { event: 'push' },
      { head_sha: 'b'.repeat(40) },
      { html_url: `${runUrl}0` },
    ]) {
      const other = await waitForRun({ repository, runId, ...fakes([ok(fields)]) });
      expect(() => requiredCheckPayload(other, expected), JSON.stringify(fields)).toThrow('invalid-run');
    }
  });

  it('rejects a non-numeric run id or bad repository before calling gh', async () => {
    for (const badId of ['abc', '', '0', '012', '1 2', '1;id', '../1', 123]) {
      const f = fakes([ok()]);
      await expect(waitForRun({ repository, runId: badId as string, ...f })).rejects.toThrow('invalid-run-id');
      expect(f.exec).not.toHaveBeenCalled();
    }
    for (const badRepository of ['', 'owner', 'owner/repo/x', 'owner/re po', '../x/y', 'x/..', 5]) {
      const f = fakes([ok()]);
      await expect(
        waitForRun({ repository: badRepository as string, runId, ...f }),
      ).rejects.toThrow('invalid-run-id');
      expect(f.exec).not.toHaveBeenCalled();
    }
  });
});

describe('wait-for-run cli', () => {
  it('writes exactly the gh run view JSON and prints nothing on success', async () => {
    const output = tempOutput();
    const f = fakes([notFound(), running(), notFound(), ok()]);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(cliMain([repository, runId, output], f)).resolves.toBe(0);
    expect(readFileSync(output, 'utf8')).toBe(`${JSON.stringify(viewShape)}\n`);
    expect(log).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });

  it('fails closed with fixed text, never prints gh output and leaves no result file', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const cases: Array<[Result[], string]> = [
      [[{ status: 1, stdout: 'raw body', stderr: 'gh: Bad (HTTP 500) raw body\n' }], 'api-error'],
      [Array.from({ length: 20 }, notFound), 'run-not-found'],
      [Array.from({ length: 200 }, running), 'run-timeout'],
      [[running(), ok({ conclusion: 'failure' })], 'run-failed'],
      [[ok({ conclusion: 'cancelled' })], 'run-failed'],
      [[ok({ id: 1 })], 'api-error'],
    ];
    for (const [results, code] of cases) {
      // A file from an earlier step is removed first, so nothing can read an old result.
      const output = tempOutput();
      writeFileSync(output, `${JSON.stringify(viewShape)}\n`, 'utf8');
      await expect(cliMain([repository, runId, output], fakes(results))).resolves.toBe(1);
      expect(error).toHaveBeenLastCalledWith(`ERROR wait-for-run: ${code}`);
      expect(existsSync(output), code).toBe(false);
    }
    expect(error).toHaveBeenCalledTimes(cases.length);
    for (const call of error.mock.calls) expect(call).toHaveLength(1);
    expect(log).not.toHaveBeenCalled();
  });

  it('rejects bad arguments without calling gh or touching files', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const kept = tempOutput();
    writeFileSync(kept, 'keep', 'utf8');
    for (const args of [
      [repository, runId],
      [repository],
      [],
      [repository, runId, kept, 'extra'],
      [repository, runId, ''],
      [repository, 'abc', kept],
      ['bad', runId, kept],
    ]) {
      const f = fakes([ok()]);
      await expect(cliMain(args, f), JSON.stringify(args)).resolves.toBe(1);
      expect(error).toHaveBeenLastCalledWith('ERROR wait-for-run: invalid-run-id');
      expect(f.exec).not.toHaveBeenCalled();
    }
    expect(readFileSync(kept, 'utf8')).toBe('keep');
  });

  it('reports output-error when the result file cannot be written', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const output = join(tempOutput(), 'missing', 'ci-run.json');
    await expect(cliMain([repository, runId, output], fakes([ok()]))).resolves.toBe(1);
    expect(error).toHaveBeenLastCalledWith('ERROR wait-for-run: output-error');
  });

  it('runs as a Node CLI and rejects a non-numeric id without calling gh', () => {
    const script = fileURLToPath(new URL('../scripts/ci/wait-for-run.mjs', import.meta.url));
    const output = tempOutput();
    const run = spawnSync(process.execPath, [script, repository, 'not-a-run', output], {
      encoding: 'utf8',
      env: { ...process.env, PATH: '' },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe('ERROR wait-for-run: invalid-run-id\n');
    expect(existsSync(output)).toBe(false);
  });

  it('runs as a Node CLI and fails closed with api-error when gh cannot start', () => {
    const script = fileURLToPath(new URL('../scripts/ci/wait-for-run.mjs', import.meta.url));
    const output = tempOutput();
    const run = spawnSync(process.execPath, [script, repository, runId, output], {
      encoding: 'utf8',
      env: { ...process.env, PATH: '' },
    });
    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe('ERROR wait-for-run: api-error\n');
    expect(existsSync(output)).toBe(false);
  });
});
