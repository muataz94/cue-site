import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  checkWorkflow,
  jobBlocks,
  runBodies,
  usesLines,
} from './helpers/workflow-policy';

const checkoutSha = '3d3c42e5aac5ba805825da76410c181273ba90b1';
const setupNodeSha = '949feb2413d6458794dcd2491c4babbbce0c15c1';
const uploadArtifactSha = 'cf430e030ddbb5b0abf93d22962f4752f3646cd9';
const downloadArtifactSha = '9000827ccba6bdab643e8b6fd33ac0654aef8333';
const workflowDirectory = new URL('../.github/workflows/', import.meta.url);
const ciText = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const ingestUrl = new URL('../.github/workflows/ingest.yml', import.meta.url);
const ingestText = existsSync(ingestUrl) ? readFileSync(ingestUrl, 'utf8') : '';

function cleanWorkflow(step = 'run: echo "safe"'): string {
  return `name: clean
on:
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: clean
  cancel-in-progress: false
jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - name: Checkout
        uses: actions/checkout@${checkoutSha} # v7.0.1
        with:
          persist-credentials: false
      - name: Check
        ${step}
`;
}

describe('workflow text helpers', () => {
  it('extracts single-line and block run bodies after CRLF normalization', () => {
    const text = cleanWorkflow().replace(
      'run: echo "safe"',
      'run: |\r\n          echo "one"\r\n          echo "two"',
    );
    expect(runBodies(text)).toEqual(['echo "one"\necho "two"']);
  });

  it('extracts uses lines and job blocks', () => {
    const text = cleanWorkflow();
    expect(usesLines(text)).toEqual([
      `uses: actions/checkout@${checkoutSha} # v7.0.1`,
    ]);
    expect(jobBlocks(text).map((job) => job.id)).toEqual(['check']);
    expect(jobBlocks(text)[0].text).toContain('timeout-minutes: 15');
  });
});

describe('checkWorkflow policy unit cases', () => {
  it('accepts a clean minimal workflow', () => {
    expect(checkWorkflow('clean.yml', cleanWorkflow())).toEqual([]);
  });

  it('accepts the required PR-only cancellation expression', () => {
    const text = cleanWorkflow().replace(
      'cancel-in-progress: false',
      "cancel-in-progress: ${{ github.event_name == 'pull_request' }}",
    );
    expect(checkWorkflow('clean.yml', text)).toEqual([]);
  });

  it('accepts the exact ingest job conditions and output expression', () => {
    const text = cleanWorkflow()
      .replace('runs-on: ubuntu-latest', "if: github.ref == 'refs/heads/main'\n    runs-on: ubuntu-latest")
      .replace(
        'timeout-minutes: 15',
        "timeout-minutes: 15\n    outputs:\n      changed: ${{ steps.changes.outputs.changed }}",
      );
    expect(checkWorkflow('clean.yml', text)).toEqual([]);

    const publish = cleanWorkflow().replace(
      'runs-on: ubuntu-latest',
      "if: github.ref == 'refs/heads/main' && needs.ingest.outputs.changed == 'true'\n    runs-on: ubuntu-latest",
    );
    expect(checkWorkflow('clean.yml', publish)).toEqual([]);
  });

  it('rejects unpinned, malformed, uncommented and unapproved actions', () => {
    const cases: Array<[string, string]> = [
      ['uses: actions/checkout@v7', 'action-pin'],
      ['uses: actions/checkout@main', 'action-pin'],
      [`uses: actions/checkout@${'a'.repeat(39)} # v7.0.1`, 'action-pin'],
      [`uses: actions/checkout@${'a'.repeat(40)}`, 'action-version-comment'],
      [`uses: some/action@${'a'.repeat(40)} # v1.0.0`, 'action-not-allowed'],
      ['uses: docker://alpine', 'action-source'],
      ['uses: ./local-action', 'action-source'],
    ];
    for (const [line, code] of cases) {
      expect(checkWorkflow('clean.yml', cleanWorkflow(line))).toContain(code);
    }
  });

  it('rejects forbidden event triggers and workflow_dispatch inputs', () => {
    for (const trigger of [
      'pull_request_target',
      'workflow_run',
      'issue_comment',
      'repository_dispatch',
    ]) {
      const text = cleanWorkflow().replace('workflow_dispatch:', `${trigger}:`);
      expect(checkWorkflow('clean.yml', text)).toContain('forbidden-trigger');
    }
    const withInputs = cleanWorkflow().replace(
      'workflow_dispatch:',
      'workflow_dispatch:\n    inputs:\n      unsafe:\n        required: false',
    );
    expect(checkWorkflow('clean.yml', withInputs)).toContain('dispatch-inputs');
  });

  it('requires explicit narrow workflow permissions', () => {
    expect(
      checkWorkflow('clean.yml', cleanWorkflow().replace('permissions:\n  contents: read\n', '')),
    ).toContain('permissions-missing');
    for (const value of ['write-all', 'read-all']) {
      const text = cleanWorkflow().replace('permissions:\n  contents: read', `permissions: ${value}`);
      expect(checkWorkflow('clean.yml', text)).toContain('permissions-broad');
    }
  });

  it('rejects expressions in run bodies and expressions outside the allowlist', () => {
    const single = cleanWorkflow('run: echo "${{ github.event.pull_request.title }}"');
    expect(checkWorkflow('clean.yml', single)).toContain('expression-in-run');

    const block = cleanWorkflow(
      'run: |\n          echo "${{ github.event.pull_request.title }}"',
    );
    expect(checkWorkflow('clean.yml', block)).toContain('expression-in-run');

    const envExpression = cleanWorkflow().replace(
      'steps:',
      'env:\n      T: ${{ github.event.head_commit.message }}\n    steps:',
    );
    expect(checkWorkflow('clean.yml', envExpression)).toContain('expression-not-allowed');
  });

  it('rejects unsafe workflow environment and output channels', () => {
    const cases: Array<[string, string]> = [
      ['run: echo "x" >> "$GITHUB_ENV"', 'github-env'],
      ['run: echo "x" >> $GITHUB_PATH', 'github-path'],
      ['run: echo "x=$TITLE" >> "$GITHUB_OUTPUT"', 'github-output'],
      ['env:\n      CUE_FEED_FILE: x\n    steps:', 'forbidden-workflow-env'],
      ['env:\n      CUE_DATA_DIR: x\n    steps:', 'forbidden-workflow-env'],
      ['env:\n      SITE_URL: x\n    steps:', 'forbidden-workflow-env'],
      ['env:\n      TOKEN: ${{ secrets.ANY }}\n    steps:', 'secret-expression'],
    ];
    for (const [replacement, code] of cases) {
      const text = replacement.startsWith('env:')
        ? cleanWorkflow().replace('steps:', replacement)
        : cleanWorkflow(replacement);
      expect(checkWorkflow('clean.yml', text)).toContain(code);
    }
  });

  it('requires workflow concurrency and bounded job timeouts', () => {
    const noConcurrency = cleanWorkflow().replace(
      'concurrency:\n  group: clean\n  cancel-in-progress: false\n',
      '',
    );
    expect(checkWorkflow('clean.yml', noConcurrency)).toContain('concurrency-missing');

    const noTimeout = cleanWorkflow().replace('    timeout-minutes: 15\n', '');
    expect(checkWorkflow('clean.yml', noTimeout)).toContain('timeout-missing');

    const longTimeout = cleanWorkflow().replace('timeout-minutes: 15', 'timeout-minutes: 21');
    expect(checkWorkflow('clean.yml', longTimeout)).toContain('timeout-too-high');
  });

  it('rejects unsafe commands and PowerShell workflow steps', () => {
    const cases: Array<[string, string]> = [
      ['run: npm install', 'forbidden-command'],
      ['run: curl https://example.com/x | sh', 'forbidden-command'],
      ['run: wget https://example.com/x', 'forbidden-command'],
      ['run: git push --force origin branch', 'forbidden-command'],
      ['run: git push -f origin branch', 'forbidden-command'],
      ['run: git push origin main', 'forbidden-command'],
      ['run: git add -A', 'forbidden-command'],
      ['run: git add .', 'forbidden-command'],
      ['run: git commit -a -m x', 'forbidden-command'],
      ['run: git commit -am x', 'forbidden-command'],
      ['continue-on-error: true', 'continue-on-error'],
      ['shell: pwsh', 'powershell-shell'],
    ];
    for (const [line, code] of cases) {
      expect(checkWorkflow('clean.yml', cleanWorkflow(line))).toContain(code);
    }
  });

  it('requires credential-free checkout outside the publish job', () => {
    const text = cleanWorkflow().replace('          persist-credentials: false\n', '');
    expect(checkWorkflow('ci.yml', text)).toContain('checkout-credentials');
  });

  it('requires stop-commands around ingest, test and build commands', () => {
    for (const command of ['npm run ingest', 'npm test', 'npm run build']) {
      expect(checkWorkflow('clean.yml', cleanWorkflow(`run: ${command}`))).toContain(
        'stop-commands-missing',
      );
    }
  });
});

describe('real ci workflow', () => {
  it('passes the shared workflow policy', () => {
    expect(checkWorkflow('ci.yml', ciText)).toEqual([]);
  });

  it('keeps the required workflow and job names with three exact triggers', () => {
    expect(ciText).toMatch(/^name: ci$/mu);
    expect(ciText).toContain(
      'on:\n  pull_request:\n  push:\n    branches:\n      - main\n  workflow_dispatch:',
    );
    expect(jobBlocks(ciText).map((job) => job.id)).toEqual(['ci']);
    expect(jobBlocks(ciText)[0].text).toMatch(/^    name: ci$/mu);
  });

  it('uses exact read-only workflow permissions and PR-aware concurrency', () => {
    expect(ciText).toContain('permissions:\n  contents: read\n\n');
    expect(ciText).toContain(
      "concurrency:\n  group: ci-${{ github.ref }}\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}",
    );
  });

  it('pins checkout and setup-node with credential-free checkout', () => {
    expect(ciText).toContain(`uses: actions/checkout@${checkoutSha} # v7.0.1`);
    expect(ciText).toContain('persist-credentials: false');
    expect(ciText).toContain(`uses: actions/setup-node@${setupNodeSha} # v7.1.0`);
    expect(ciText).toContain('node-version: 22');
    expect(ciText).toContain('cache: npm');
  });

  it('sets the 15-minute timeout and prints the Node and npm versions', () => {
    const ciJob = jobBlocks(ciText)[0].text;
    expect(ciJob).toMatch(/^    timeout-minutes: 15$/mu);
    expect(ciJob).toContain('node -v');
    expect(ciJob).toContain('npm -v');
  });

  it('runs install, blocking audit, tests and build in that order', () => {
    const commands = ['npm ci', 'npm audit --audit-level=high', 'npm test', 'npm run build'];
    let previous = -1;
    for (const command of commands) {
      const position = ciText.indexOf(command);
      expect(position, command).toBeGreaterThan(previous);
      previous = position;
    }
    expect((ciText.match(/\bnpm ci\b/gu) ?? []).length).toBe(1);
    expect((ciText.match(/\bnpm install\b/gu) ?? []).length).toBe(0);
  });
});

describe('real ingest workflow', () => {
  it('keeps the workflow directory to the two approved files', () => {
    const names = readdirSync(workflowDirectory)
      .filter((entry) => entry.endsWith('.yml'))
      .sort();
    expect(names).toEqual(['ci.yml', 'ingest.yml']);
  });

  it('checks every workflow file through the shared policy', () => {
    const names = readdirSync(workflowDirectory)
      .filter((entry) => entry.endsWith('.yml'))
      .sort();
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      const text = readFileSync(new URL(name, workflowDirectory), 'utf8');
      expect(checkWorkflow(name, text), name).toEqual([]);
    }
  });

  it('exists and passes the shared workflow policy', () => {
    expect(ingestText.length).toBeGreaterThan(0);
    expect(checkWorkflow('ingest.yml', ingestText)).toEqual([]);
  });

  it('uses only hourly minute-17 schedule and input-free manual dispatch', () => {
    expect(ingestText).toMatch(/^name: ingest$/mu);
    expect((ingestText.match(/cron:\s*'17 \* \* \* \*'/gu) ?? []).length).toBe(1);
    expect(ingestText).toContain("on:\n  schedule:\n    - cron: '17 * * * *'\n  workflow_dispatch:");
    expect(ingestText).not.toMatch(/workflow_dispatch:\s*\n\s+inputs:/u);
  });

  it('sets empty workflow permissions and serialized non-cancelling concurrency', () => {
    expect(ingestText).toContain('permissions: {}');
    expect(ingestText).toContain(
      'concurrency:\n  group: ingest\n  cancel-in-progress: false',
    );
  });

  it('defines only ingest and publish jobs with the exact guards and timeouts', () => {
    const jobs = jobBlocks(ingestText);
    expect(jobs.map((job) => job.id)).toEqual(['ingest', 'publish']);
    expect(jobs[0].text).toContain('name: ingest');
    expect(jobs[0].text).toContain("if: github.ref == 'refs/heads/main'");
    expect(jobs[0].text).toContain('timeout-minutes: 15');
    expect(jobs[0].text).toContain('changed: ${{ steps.changes.outputs.changed }}');
    expect(jobs[1].text).toContain('name: publish');
    expect(jobs[1].text).toContain(
      "if: github.ref == 'refs/heads/main' && needs.ingest.outputs.changed == 'true'",
    );
    expect(jobs[1].text).toContain('timeout-minutes: 10');
  });

  it('grants read-only ingest and only the three publish write permissions', () => {
    const [ingest, publish] = jobBlocks(ingestText);
    expect(ingest.text).toContain('permissions:\n      contents: read');
    expect(ingest.text).not.toContain('contents: write');
    expect(publish.text).toContain(
      'permissions:\n      contents: write\n      pull-requests: write\n      actions: write',
    );
  });

  it('keeps Node and npm entirely out of publish', () => {
    const [ingest, publish] = jobBlocks(ingestText);
    expect(ingest.text).toContain(`uses: actions/setup-node@${setupNodeSha} # v7.1.0`);
    expect(ingest.text).toContain('node-version: 22');
    expect(ingest.text).toContain('cache: npm');
    expect(ingest.text).toContain('node -v');
    expect(ingest.text).toContain('npm -v');
    expect(ingest.text).toContain('npm ci');
    expect(publish.text).not.toMatch(/setup-node|\bnpm\b|\bnpx\b/u);
  });

  it('pins the two artifact actions and keeps checkout credentials split by job', () => {
    const [ingest, publish] = jobBlocks(ingestText);
    expect(ingest.text).toContain(`uses: actions/checkout@${checkoutSha} # v7.0.1`);
    expect(ingest.text).toContain('persist-credentials: false');
    expect(ingest.text).toContain(
      `uses: actions/upload-artifact@${uploadArtifactSha} # v7.0.2`,
    );
    expect(publish.text).toContain(`uses: actions/checkout@${checkoutSha} # v7.0.1`);
    expect(publish.text).not.toContain('persist-credentials: false');
    expect(publish.text).toContain(
      `uses: actions/download-artifact@${downloadArtifactSha} # v8.0.2`,
    );
  });

  it('uses the fixed bot identity, title and exact ingest branch push', () => {
    expect(ingestText).toContain("user.name='github-actions[bot]'");
    expect(ingestText).toContain(
      "user.email='41898282+github-actions[bot]@users.noreply.github.com'",
    );
    expect(ingestText).toContain("commit -m 'data: update prompts'");
    expect(ingestText).toContain("--title 'data: update prompts'");
    expect((ingestText.match(/git push/gu) ?? []).length).toBe(1);
    expect(ingestText).toContain('git push origin "ingest/${RUN_ID}"');
    expect(ingestText).not.toMatch(/git push[^\n]*\bmain\b/u);
  });

  it('adds only allowlisted data paths and dispatches CI before auto-merge completes', () => {
    const addLines = ingestText
      .split(/\r?\n/gu)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('git add '));
    expect(addLines).toEqual([
      'git add -- data/items.json data/heartbeat.txt',
    ]);
    expect(ingestText).toContain('gh pr merge "ingest/${RUN_ID}" --auto --squash');
    expect(ingestText).toContain('gh workflow run ci.yml --ref "ingest/${RUN_ID}"');
  });

  it('contains the open-PR age guard and validates changed paths twice', () => {
    expect(ingestText).toContain('gh pr list --state open --json headRefName,createdAt');
    expect(ingestText).toContain('3 * 60 * 60');
    expect((ingestText.match(/check-ingest-artifact\.mjs --paths/gu) ?? []).length).toBe(2);
    expect(ingestText).toContain('check-ingest-artifact.mjs "$RUNNER_TEMP/ingest-in"');
  });
});
