import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

// GitHub can answer 404 for a workflow run looked up in the same second it was
// dispatched. Poll the run until it is visible before `gh run watch` reads it.
const runIdPattern = /^[1-9][0-9]*$/u;
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u;
const defaultAttempts = 10;
const defaultDelayMs = 3000;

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

export async function waitForRun({
  repository,
  runId,
  exec = ghExec,
  sleep = delay,
  attempts = defaultAttempts,
  delayMs = defaultDelayMs,
}) {
  if (
    typeof runId !== 'string' ||
    !runIdPattern.test(runId) ||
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
