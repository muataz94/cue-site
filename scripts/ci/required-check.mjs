import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const shaPattern = /^[0-9a-f]{40}$/u;
const repositoryPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u;

function invalidRun() {
  throw new Error('invalid-run');
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function requiredCheckPayload(run, expected) {
  if (!isRecord(run) || !isRecord(expected)) invalidRun();

  const { headSha, runUrl, serverUrl, repository } = expected;
  if (
    typeof headSha !== 'string' ||
    !shaPattern.test(headSha) ||
    typeof serverUrl !== 'string' ||
    serverUrl !== 'https://github.com' ||
    typeof repository !== 'string' ||
    !repositoryPattern.test(repository) ||
    typeof runUrl !== 'string'
  ) {
    invalidRun();
  }

  const prefix = `${serverUrl}/${repository}/actions/runs/`;
  if (!runUrl.startsWith(prefix)) invalidRun();
  const runId = runUrl.slice(prefix.length);
  if (!/^[1-9][0-9]*$/u.test(runId)) invalidRun();

  if (
    run.name !== 'ci' ||
    run.event !== 'workflow_dispatch' ||
    run.headSha !== headSha ||
    run.status !== 'completed' ||
    run.conclusion !== 'success' ||
    run.url !== runUrl
  ) {
    invalidRun();
  }

  return {
    name: 'ci',
    head_sha: headSha,
    details_url: runUrl,
    external_id: `workflow-run:${runId}`,
    status: 'completed',
    conclusion: 'success',
    output: {
      title: 'Required CI passed',
      summary: 'The dispatched ci workflow completed successfully for this commit.',
    },
  };
}

function invalidChecks() {
  throw new Error('invalid-checks');
}

const githubActionsAppId = 15368;

// 'bridged' when this commit already has a successful ci check created by the bridge
// (external_id workflow-run:<id>); workflow job checks carry UUID external_ids.
export function bridgedCheckState(response, headSha) {
  if (
    !isRecord(response) ||
    !Array.isArray(response.check_runs) ||
    typeof headSha !== 'string' ||
    !shaPattern.test(headSha)
  ) {
    invalidChecks();
  }
  for (const check of response.check_runs) {
    if (!isRecord(check)) invalidChecks();
  }
  const bridged = response.check_runs.some(
    (check) =>
      check.name === 'ci' &&
      check.head_sha === headSha &&
      check.status === 'completed' &&
      check.conclusion === 'success' &&
      isRecord(check.app) &&
      check.app.id === githubActionsAppId &&
      typeof check.external_id === 'string' &&
      /^workflow-run:[1-9][0-9]*$/u.test(check.external_id),
  );
  return bridged ? 'bridged' : 'missing';
}

function bridgedMain(args) {
  if (args.length !== 2) {
    console.error('ERROR required-check: invalid-checks');
    return 1;
  }
  try {
    const [checksPath, headSha] = args;
    const state = bridgedCheckState(JSON.parse(readFileSync(checksPath, 'utf8')), headSha);
    console.log(state);
    return 0;
  } catch {
    console.error('ERROR required-check: invalid-checks');
    return 1;
  }
}

export function cliMain(args) {
  if (args[0] === '--bridged') return bridgedMain(args.slice(1));
  if (args.length !== 6) {
    console.error('ERROR required-check: invalid-run');
    return 1;
  }

  try {
    const [runPath, headSha, runUrl, serverUrl, repository, outputPath] = args;
    const run = JSON.parse(readFileSync(runPath, 'utf8'));
    const payload = requiredCheckPayload(run, {
      headSha,
      runUrl,
      serverUrl,
      repository,
    });
    writeFileSync(outputPath, `${JSON.stringify(payload)}\n`, 'utf8');
    return 0;
  } catch {
    console.error('ERROR required-check: invalid-run');
    return 1;
  }
}

const invokedPath = process.argv[1] === undefined ? '' : resolve(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = cliMain(process.argv.slice(2));
}
