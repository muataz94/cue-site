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

export function cliMain(args) {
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
