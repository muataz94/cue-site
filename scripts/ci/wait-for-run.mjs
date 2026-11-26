import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

// GitHub's read replicas can answer 404 for a just-dispatched workflow run at any
// lookup, not only the first, and `gh run watch`/`gh run view` do not retry. Poll the
// run through the API until it completes, tolerating a bounded number of 404s, and
// write the same JSON `gh run view --json name,event,headSha,status,conclusion,url`
// gives, so required-check.mjs decides on it unchanged.
const runIdPattern = /^[1-9][0-9]*$/u;
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u;
const defaultIntervalMs = 10_000;
const defaultDeadlineMs = 15 * 60 * 1000;
const defaultMaxNotFound = 20;

function ghExec(args) {
  const result = spawnSync('gh', args, { encoding: 'utf8' });
  return Promise.resolve({
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  });
}

function isNotFound(result) {
  return result.status !== 0 && /\(HTTP 404\)/u.test(result.stderr);
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function apiError() {
  throw new Error('api-error');
}

function parseRun(stdout, runId) {
  let run;
  try {
    run = JSON.parse(stdout);
  } catch {
    apiError();
  }
  if (
    !isRecord(run) ||
    typeof run.id !== 'number' ||
    String(run.id) !== runId ||
    typeof run.status !== 'string'
  ) {
    apiError();
  }
  return run;
}

function validArgs(repository, runId) {
  return (
    typeof runId === 'string' &&
    runIdPattern.test(runId) &&
    typeof repository === 'string' &&
    repositoryPattern.test(repository) &&
    !repository.split('/').some((part) => part === '.' || part === '..')
  );
}

export async function waitForRun({
  repository,
  runId,
  exec = ghExec,
  sleep = delay,
  now = Date.now,
  intervalMs = defaultIntervalMs,
  deadlineMs = defaultDeadlineMs,
  maxNotFound = defaultMaxNotFound,
}) {
  if (!validArgs(repository, runId)) throw new Error('invalid-run-id');

  const args = ['api', `repos/${repository}/actions/runs/${runId}`];
  const start = now();
  let notFoundCount = 0;
  for (;;) {
    const result = await exec(args);
    if (result.status === 0) {
      const run = parseRun(result.stdout, runId);
      if (run.status === 'completed') {
        for (const key of ['name', 'event', 'head_sha', 'conclusion', 'html_url']) {
          if (typeof run[key] !== 'string') apiError();
        }
        if (run.conclusion !== 'success') throw new Error('run-failed');
        return {
          conclusion: run.conclusion,
          event: run.event,
          headSha: run.head_sha,
          name: run.name,
          status: run.status,
          url: run.html_url,
        };
      }
    } else if (isNotFound(result)) {
      notFoundCount += 1;
      if (notFoundCount >= maxNotFound) throw new Error('run-not-found');
    } else {
      apiError();
    }
    if (now() - start + intervalMs > deadlineMs) throw new Error('run-timeout');
    await sleep(intervalMs);
  }
}

const knownErrors = new Set([
  'invalid-run-id',
  'api-error',
  'run-not-found',
  'run-timeout',
  'run-failed',
  'output-error',
]);

export async function cliMain(args, options = {}) {
  try {
    if (args.length !== 3) throw new Error('invalid-run-id');
    const [repository, runId, outputPath] = args;
    if (!validArgs(repository, runId) || typeof outputPath !== 'string' || outputPath === '') {
      throw new Error('invalid-run-id');
    }
    try {
      rmSync(outputPath, { force: true });
    } catch {
      throw new Error('output-error');
    }
    const run = await waitForRun({ ...options, repository, runId });
    try {
      writeFileSync(outputPath, `${JSON.stringify(run)}\n`, 'utf8');
    } catch {
      throw new Error('output-error');
    }
    return 0;
  } catch (error) {
    const code = error instanceof Error && knownErrors.has(error.message) ? error.message : 'api-error';
    console.error(`ERROR wait-for-run: ${code}`);
    return 1;
  }
}

const invokedPath = process.argv[1] === undefined ? '' : resolve(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = await cliMain(process.argv.slice(2));
}

    typeof repository !== 'string' ||
    !repositoryPattern.test(repository) ||
    repository.split('/').some((part) => part === '.' || part === '..')
  ) {
    throw new Error('invalid-run-id');
  }

  const args = ['api', `repos/${repository}/actions/runs/${runId}`, '--jq', '.id'];
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const result = await exec(args);
    if (result.status === 0) {
      if (result.stdout.trim() !== runId) throw new Error('api-error');
      return 'found';
    }
    if (!isNotFound(result)) throw new Error('api-error');
    if (attempt < attempts) await sleep(delayMs);
  }
  throw new Error('run-not-found');
}

const knownErrors = new Set(['invalid-run-id', 'api-error', 'run-not-found']);

export async function cliMain(args, options = {}) {
  try {
    if (args.length !== 2) throw new Error('invalid-run-id');
    const [repository, runId] = args;
    await waitForRun({ ...options, repository, runId });
    return 0;
  } catch (error) {
    const code = error instanceof Error && knownErrors.has(error.message) ? error.message : 'api-error';
    console.error(`ERROR wait-for-run: ${code}`);
    return 1;
  }
}

const invokedPath = process.argv[1] === undefined ? '' : resolve(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = await cliMain(process.argv.slice(2));
}
