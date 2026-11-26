import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { requiredCheckPayload, cliMain } from '../scripts/ci/required-check.mjs';

const temporaryDirectories: string[] = [];
const headSha = '96c13c8ac125cd939c05463b91e285e3744476fd';
const runUrl = 'https://github.com/muataz94/cue-site/actions/runs/45706480058';
const expected = {
  headSha,
  runUrl,
  serverUrl: 'https://github.com',
  repository: 'muataz94/cue-site',
};
const validRun = {
  name: 'ci',
  event: 'workflow_dispatch',
  headSha,
  status: 'completed',
  conclusion: 'success',
  url: runUrl,
};

function temporaryDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'cue required check '));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('requiredCheckPayload', () => {
  it('builds one completed ci check for the validated dispatched run', () => {
    expect(requiredCheckPayload(validRun, expected)).toEqual({
      name: 'ci',
      head_sha: headSha,
      details_url: runUrl,
      external_id: 'workflow-run:45706480058',
      status: 'completed',
      conclusion: 'success',
      output: {
        title: 'Required CI passed',
        summary: 'The dispatched ci workflow completed successfully for this commit.',
      },
    });
  });

  it('rejects any run or expected value that could report the wrong check', () => {
    const badRuns = [
      null,
      [],
      { ...validRun, name: 'security' },
      { ...validRun, event: 'push' },
      { ...validRun, headSha: 'a'.repeat(40) },
      { ...validRun, status: 'in_progress' },
      { ...validRun, conclusion: 'failure' },
      { ...validRun, url: `${runUrl}/jobs/1` },
    ];
    for (const run of badRuns) {
      expect(() => requiredCheckPayload(run, expected)).toThrow('invalid-run');
    }

    for (const override of [
      { headSha: 'not-a-sha' },
      { runUrl: `${runUrl}?x=1` },
      { runUrl: 'https://evil.example/actions/runs/45706480058' },
      { serverUrl: 'http://github.com' },
      { repository: 'muataz94/other' },
    ]) {
      expect(() => requiredCheckPayload(validRun, { ...expected, ...override })).toThrow(
        'invalid-run',
      );
    }
  });
});

describe('required-check cli', () => {
  it('writes only the validated payload with LF and reports no success data', () => {
    const directory = temporaryDirectory();
    const runPath = join(directory, 'run.json');
    const outputPath = join(directory, 'check.json');
    writeFileSync(runPath, JSON.stringify(validRun), 'utf8');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    expect(
      cliMain([
        runPath,
        headSha,
        runUrl,
        'https://github.com',
        'muataz94/cue-site',
        outputPath,
      ]),
    ).toBe(0);
    expect(readFileSync(outputPath, 'utf8')).toBe(
      `${JSON.stringify(requiredCheckPayload(validRun, expected))}\n`,
    );
    expect(log).not.toHaveBeenCalled();
  });

  it('fails closed with fixed text and never writes a payload', () => {
    const directory = temporaryDirectory();
    const runPath = join(directory, 'run.json');
    const outputPath = join(directory, 'check.json');
    writeFileSync(runPath, '{bad', 'utf8');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(
      cliMain([
        runPath,
        headSha,
        runUrl,
        'https://github.com',
        'muataz94/cue-site',
        outputPath,
      ]),
    ).toBe(1);
    expect(error).toHaveBeenCalledWith('ERROR required-check: invalid-run');
    expect(() => readFileSync(outputPath, 'utf8')).toThrow();
  });

  it('runs as a Node CLI in a path with spaces', () => {
    const directory = temporaryDirectory();
    const runPath = join(directory, 'run data.json');
    const outputPath = join(directory, 'check data.json');
    writeFileSync(runPath, JSON.stringify(validRun), 'utf8');
    const script = fileURLToPath(new URL('../scripts/ci/required-check.mjs', import.meta.url));
    const run = spawnSync(
      process.execPath,
      [
        script,
        runPath,
        headSha,
        runUrl,
        'https://github.com',
        'muataz94/cue-site',
        outputPath,
      ],
      { encoding: 'utf8' },
    );

    expect(run.status).toBe(0);
    expect(run.stdout).toBe('');
    expect(run.stderr).toBe('');
    expect(JSON.parse(readFileSync(outputPath, 'utf8'))).toEqual(
      requiredCheckPayload(validRun, expected),
    );
  });
});
