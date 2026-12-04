import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
const lf = (text: string): string => text.replace(/\r\n?/gu, '\n');
const ciText = lf(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
const ingestUrl = new URL('../.github/workflows/ingest.yml', import.meta.url);
const ingestText = existsSync(ingestUrl) ? lf(readFileSync(ingestUrl, 'utf8')) : '';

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
      ['env:\n      CLOUDFLARE_API_TOKEN: x\n    steps:', 'forbidden-workflow-env'],
      ['env:\n      CLOUDFLARE_ACCOUNT_ID: x\n    steps:', 'forbidden-workflow-env'],
      ['env:\n      CF_API_TOKEN: x\n    steps:', 'forbidden-workflow-env'],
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
      ['run: npx wrangler deploy', 'forbidden-command'],
      ['run: npx --yes wrangler@4.168.0 deploy', 'forbidden-command'],
      ['run: wrangler deploy', 'forbidden-command'],
      ['run: npx wrangler versions upload', 'forbidden-command'],
      ['run: npx wrangler versions deploy', 'forbidden-command'],
      ['run: npx --yes wrangler@4.168.0 preview', 'forbidden-command'],
      ['run: npx wrangler pages deploy dist', 'forbidden-command'],
      ['run: npm install --global wrangler', 'forbidden-command'],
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

describe('checkWorkflow audit cases', () => {
  it('checks dash-form uses steps', () => {
    const text = cleanWorkflow().replace(
      '      - name: Check\n',
      '      - uses: evil/action@main\n      - name: Check\n',
    );
    const codes = checkWorkflow('clean.yml', text);
    expect(codes).toContain('action-not-allowed');
    expect(codes).toContain('action-pin');
  });

  it('rejects job-level broad permissions', () => {
    for (const value of ['write-all', 'read-all']) {
      const text = cleanWorkflow().replace(
        '    timeout-minutes: 15\n',
        `    timeout-minutes: 15\n    permissions: ${value}\n`,
      );
      expect(checkWorkflow('clean.yml', text), value).toContain('permissions-broad');
    }
  });

  it('reads block scalars with chomping and indentation indicators', () => {
    for (const indicator of ['|-', '|+', '>-', '>+', '|2']) {
      const text = cleanWorkflow(`run: ${indicator}\n          npm test`);
      expect(runBodies(text), indicator).toEqual(['npm test']);
      expect(checkWorkflow('clean.yml', text), indicator).toContain('stop-commands-missing');
    }
    const output = cleanWorkflow('run: |-\n          echo "x=$TITLE" >> "$GITHUB_OUTPUT"');
    expect(checkWorkflow('clean.yml', output)).toContain('github-output');
  });

  it('checks expressions that contain braces', () => {
    const text = cleanWorkflow().replace(
      'steps:',
      "env:\n      T: ${{ format('{0}', github.event.head_commit.message) }}\n    steps:",
    );
    expect(checkWorkflow('clean.yml', text)).toContain('expression-not-allowed');
  });

  it('requires stop-commands to open before and close after the command', () => {
    const late = cleanWorkflow(
      'run: |\n          token="$(openssl rand -hex 16)"\n          npm test\n          echo "::stop-commands::$token"\n          echo "::$token::"',
    );
    expect(checkWorkflow('clean.yml', late)).toContain('stop-commands-missing');
    const unclosed = cleanWorkflow(
      'run: |\n          token="$(openssl rand -hex 16)"\n          echo "::stop-commands::$token"\n          npm test',
    );
    expect(checkWorkflow('clean.yml', unclosed)).toContain('stop-commands-missing');
    const fixedToken = cleanWorkflow(
      'run: |\n          token="abc"\n          echo "::stop-commands::$token"\n          npm test\n          echo "::$token::"',
    );
    expect(checkWorkflow('clean.yml', fixedToken)).toContain('stop-commands-missing');
    const good = cleanWorkflow(
      'run: |\n          token="$(openssl rand -hex 16)"\n          echo "::stop-commands::$token"\n          npm test\n          echo "::$token::"',
    );
    expect(checkWorkflow('clean.yml', good)).toEqual([]);
  });

  it('rejects flow-form and single-line forbidden triggers', () => {
    for (const on of ['on: [push, pull_request_target]', 'on: workflow_run']) {
      const text = cleanWorkflow().replace('on:\n  workflow_dispatch:', on);
      expect(checkWorkflow('clean.yml', text), on).toContain('forbidden-trigger');
    }
  });

  it('allows github.token only in the ingest publish job', () => {
    const text = cleanWorkflow().replace(
      'steps:',
      'env:\n      GITHUB_TOKEN: ${{ github.token }}\n    steps:',
    );
    expect(checkWorkflow('clean.yml', text)).toContain('token-outside-publish');
    expect(checkWorkflow('ingest.yml', text)).toContain('token-outside-publish');
  });

  it('allows checks write only in the ingest publish job', () => {
    const text = cleanWorkflow().replace(
      '  contents: read',
      '  contents: read\n  checks: write',
    );
    expect(checkWorkflow('clean.yml', text)).toContain('checks-outside-publish');
    expect(checkWorkflow('ingest.yml', text)).toContain('checks-outside-publish');
  });

  it('allows only the bash shell', () => {
    for (const shell of ['python', 'sh', 'powershell', 'cmd']) {
      expect(checkWorkflow('clean.yml', cleanWorkflow(`shell: ${shell}`)), shell).toContain(
        'shell-not-bash',
      );
    }
    expect(checkWorkflow('clean.yml', cleanWorkflow('shell: bash'))).toEqual([]);
  });
});

describe('checkWorkflow security workflow policy cases', () => {
  const codeqlSha = 'b'.repeat(40);

  it('accepts pinned CodeQL init and analyze actions', () => {
    for (const action of ['init', 'analyze']) {
      const text = cleanWorkflow(`uses: github/codeql-action/${action}@${codeqlSha} # v4.0.0`);
      expect(checkWorkflow('clean.yml', text), action).toEqual([]);
    }
    expect(
      checkWorkflow('clean.yml', cleanWorkflow('uses: github/codeql-action/upload-sarif@' + codeqlSha + ' # v4.0.0')),
    ).toContain('action-not-allowed');
  });

  it('allows security-events write only in the security job of security.yml', () => {
    const jobLevel = cleanWorkflow().replace(
      '    timeout-minutes: 15\n',
      '    timeout-minutes: 15\n    permissions:\n      contents: read\n      security-events: write\n',
    );
    expect(checkWorkflow('clean.yml', jobLevel)).toContain('security-events-outside-security');
    expect(checkWorkflow('security.yml', jobLevel)).toContain('security-events-outside-security');
    const securityJob = jobLevel.replace('  check:\n', '  security:\n');
    expect(checkWorkflow('security.yml', securityJob)).not.toContain('security-events-outside-security');
    expect(checkWorkflow('clean.yml', securityJob)).toContain('security-events-outside-security');

    const workflowLevel = securityJob.replace(
      'permissions:\n  contents: read\n',
      'permissions:\n  contents: read\n  security-events: write\n',
    );
    expect(checkWorkflow('security.yml', workflowLevel)).toContain('security-events-outside-security');
    const flowForm = cleanWorkflow().replace(
      'permissions:\n  contents: read',
      'permissions: { contents: read, security-events: write }',
    );
    expect(checkWorkflow('clean.yml', flowForm)).toContain('security-events-outside-security');
  });

  it('requires a checksum check after every download and before any use', () => {
    const missing = cleanWorkflow('run: curl -fsSL -o x https://example.com/x');
    expect(checkWorkflow('clean.yml', missing)).toContain('unverified-download');

    const extractedFirst = cleanWorkflow(
      'run: |\n          curl -fsSL -o x https://example.com/x\n          tar -xzf x\n          echo "abc  x" | sha256sum --check --strict -',
    );
    expect(checkWorkflow('clean.yml', extractedFirst)).toContain('unverified-download');

    const ranFirst = cleanWorkflow(
      'run: |\n          curl -fsSL -o x https://example.com/x\n          ./x\n          echo "abc  x" | sha256sum --check --strict -',
    );
    expect(checkWorkflow('clean.yml', ranFirst)).toContain('unverified-download');

    const secondUnchecked = cleanWorkflow(
      'run: |\n          curl -fsSL -o x https://example.com/x\n          echo "abc  x" | sha256sum --check --strict -\n          curl -fsSL -o y https://example.com/y\n          ./y',
    );
    expect(checkWorkflow('clean.yml', secondUnchecked)).toContain('unverified-download');

    const verified = cleanWorkflow(
      'run: |\n          curl -fsSL -o x https://example.com/x\n\n          echo "abc  x" | sha256sum --check --strict -\n          tar -xzf x',
    );
    expect(checkWorkflow('clean.yml', verified)).toEqual([]);
  });

  it('requires one SHA and one version comment for all CodeQL actions in a file', () => {
    const pair = (initPin: string, analyzePin: string): string =>
      cleanWorkflow(
        `uses: github/codeql-action/init@${initPin}\n      - name: Analyze\n        uses: github/codeql-action/analyze@${analyzePin}`,
      );
    expect(checkWorkflow('clean.yml', pair(`${codeqlSha} # v4.0.0`, `${codeqlSha} # v4.0.0`))).toEqual([]);
    expect(
      checkWorkflow('clean.yml', pair(`${codeqlSha} # v4.0.0`, `${'c'.repeat(40)} # v4.0.0`)),
    ).toContain('codeql-pin-mismatch');
    expect(
      checkWorkflow('clean.yml', pair(`${codeqlSha} # v4.0.0`, `${codeqlSha} # v4.0.1`)),
    ).toContain('codeql-pin-mismatch');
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
  it('keeps the workflow directory to the three approved files', () => {
    // Every entry counts: GitHub also runs .yaml files.
    const names = readdirSync(workflowDirectory).sort();
    expect(names).toEqual(['ci.yml', 'ingest.yml', 'security.yml']);
  });

  it('checks every workflow file through the shared policy', () => {
    const names = readdirSync(workflowDirectory)
      .filter((entry) => /\.ya?ml$/u.test(entry))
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
    expect(jobs[1].text).toContain('timeout-minutes: 20');
  });

  it('grants read-only ingest and only the four publish write permissions', () => {
    const [ingest, publish] = jobBlocks(ingestText);
    expect(ingest.text).toContain('permissions:\n      contents: read');
    expect(ingest.text).not.toContain('contents: write');
    expect(publish.text).toContain(
      'permissions:\n      contents: write\n      pull-requests: write\n      actions: write\n      checks: write',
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

  it('adds only allowlisted data paths and bridges validated CI to the required check', () => {
    const addLines = ingestText
      .split(/\r?\n/gu)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('git add '));
    expect(addLines).toEqual([
      'git add --pathspec-from-file="$RUNNER_TEMP/apply-paths" --pathspec-file-nul',
    ]);
    expect(ingestText).toContain('gh pr merge "ingest/${RUN_ID}" --auto --squash');
    expect(ingestText).toContain('ci_url="$(gh workflow run ci.yml --ref "$branch")"');
    expect(ingestText).toContain(
      'node scripts/ci/wait-for-run.mjs "$GITHUB_REPOSITORY" "$ci_run_id" "$RUNNER_TEMP/ci-run.json"',
    );
    expect(ingestText).toContain(
      'node scripts/ci/required-check.mjs "$RUNNER_TEMP/ci-run.json" "$head_sha" "$ci_url" "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$RUNNER_TEMP/ci-check.json"',
    );
    expect(ingestText).toContain(
      'gh api --method POST "repos/${GITHUB_REPOSITORY}/check-runs" --input "$RUNNER_TEMP/ci-check.json"',
    );
    expect(ingestText).not.toContain('statuses/${');
    const bridgeBody = runBodies(ingestText).find((body) => body.includes('run_required_ci()')) ?? '';
    const bridgeCommands = [
      'ci_url="$(gh workflow run ci.yml --ref "$branch")"',
      'echo "ERROR ingest: invalid-ci-run"',
      'node scripts/ci/wait-for-run.mjs "$GITHUB_REPOSITORY" "$ci_run_id" "$RUNNER_TEMP/ci-run.json"',
      'node scripts/ci/required-check.mjs "$RUNNER_TEMP/ci-run.json"',
      'gh api --method POST "repos/${GITHUB_REPOSITORY}/check-runs"',
    ];
    let previous = -1;
    for (const command of bridgeCommands) {
      const position = bridgeBody.indexOf(command);
      expect(position, command).toBeGreaterThan(previous);
      previous = position;
    }
    expect(bridgeBody).toContain(
      "commit -m 'data: update prompts'\nhead_sha=\"$(git rev-parse HEAD)\"\ngit push origin \"ingest/${RUN_ID}\"",
    );
  });

  it('contains the open-PR age guard and validates changed paths twice', () => {
    expect(ingestText).toContain(
      'gh pr list --state open --limit 100 --json number,headRefName,headRefOid,baseRefName,author,createdAt,isCrossRepository',
    );
    expect(ingestText).toContain('3 * 60 * 60');
    // Changed paths of this run, of the publish checkout and of a stale PR being repaired.
    expect((ingestText.match(/check-ingest-artifact\.mjs --paths/gu) ?? []).length).toBe(3);
    expect(ingestText).toContain('check-ingest-artifact.mjs "$RUNNER_TEMP/ingest-in"');
  });
});

function permissionLines(jobText: string): string[] | null {
  const lines = jobText.split('\n');
  const starts = lines.flatMap((line, index) => (/^\s*permissions:/u.test(line) ? [index] : []));
  if (starts.length === 0) return null;
  expect(starts.length).toBe(1);
  const first = lines[starts[0]].trim();
  if (first !== 'permissions:') return [first];
  const result: string[] = [];
  for (let index = starts[0] + 1; index < lines.length && /^      \S/u.test(lines[index]); index += 1) {
    result.push(lines[index].trim());
  }
  return result;
}

function guardScript(): string {
  const body = runBodies(ingestText).find((text) => text.includes("<<'NODE'"));
  expect(body).toBeDefined();
  const lines = (body ?? '').split('\n');
  const start = lines.findIndex((line) => line.includes("<<'NODE'"));
  const end = lines.findIndex((line, index) => index > start && line === 'NODE');
  expect(end).toBeGreaterThan(start);
  return lines.slice(start + 1, end).join('\n');
}

function guardState(prs: unknown[]): string {
  const directory = mkdtempSync(join(tmpdir(), 'cue guard '));
  try {
    const file = join(directory, 'open prs.json');
    writeFileSync(file, JSON.stringify(prs), 'utf8');
    const run = spawnSync(process.execPath, ['--input-type=module', '-', file], {
      input: guardScript(),
      encoding: 'utf8',
    });
    expect(run.status).toBe(0);
    return run.stdout.trim();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

describe('ingest workflow audit checks', () => {
  it('grants exact permissions per job and none at job level in ci', () => {
    expect(permissionLines(jobBlocks(ciText)[0].text)).toBeNull();
    const [ingest, publish] = jobBlocks(ingestText);
    expect(permissionLines(ingest.text)).toEqual(['contents: read']);
    expect(permissionLines(publish.text)).toEqual([
      'contents: write',
      'pull-requests: write',
      'actions: write',
      'checks: write',
    ]);
    expect((ingestText.match(/^\s*permissions:/gmu) ?? []).length).toBe(3);
    expect((ciText.match(/^\s*permissions:/gmu) ?? []).length).toBe(1);
  });

  it('keeps the ingest exit code and fails the job on exit 1', () => {
    const body = runBodies(ingestText).find((text) => text.includes('npm run ingest')) ?? '';
    expect(body).toContain('set -o pipefail\nnpm run ingest 2>&1 | tee "$RUNNER_TEMP/ingest.log"\nstatus="${PIPESTATUS[0]}"');
    expect(body).toContain('if [ "$status" -ne 0 ]; then\n  exit "$status"\nfi');
  });

  it('maps a young PR to a warning and a stale PR to validated repair', () => {
    expect(ingestText).toContain(
      "          if [ \"$state\" = 'young' ]; then\n            echo \"::warning title=ingest::An ingest pull request is already open\"\n            echo \"no changes\" >> \"$GITHUB_STEP_SUMMARY\"\n            exit 0\n          fi\n          if [ \"$state\" = 'alarm' ]; then\n            echo \"::error title=ingest::An ingest pull request has been open for at least three hours\"\n            exit 1\n          fi\n          if [ \"$state\" = 'stale' ]; then\n            gh api \"repos/${GITHUB_REPOSITORY}/compare/main...${existing_sha}\"",
    );
    expect(ingestText).toContain(
      "          if [ \"$state\" != 'none' ]; then\n            echo \"ERROR ingest: invalid-pr-state\"\n            exit 1\n          fi\n",
    );
  });

  it('classifies open ingest pull requests by age and origin', () => {
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    const own = (minutes: number) => ({
      number: 11,
      headRefName: 'ingest/1',
      headRefOid: '9'.repeat(40),
      createdAt: ago(minutes),
      isCrossRepository: false,
      baseRefName: 'main',
      author: { login: 'app/github-actions', is_bot: true },
    });
    expect(guardState([])).toBe('none');
    expect(guardState([own(60)])).toBe('young');
    expect(guardState([own(175)])).toBe('young');
    expect(guardState([own(185)])).toBe(`stale\t11\tingest/1\t${'9'.repeat(40)}`);
    expect(guardState([{ ...own(600), headRefName: 'task-10-cloudflare' }])).toBe('none');
    expect(guardState([{ ...own(600), headRefName: 'ingestion' }])).toBe('none');
    // A fork can name its branch ingest/...; it must not block or fail publishing.
    expect(guardState([{ ...own(600), isCrossRepository: true }])).toBe('none');
    expect(guardState([own(10), { ...own(400), number: 12, headRefName: 'ingest/2' }])).toBe(
      `stale\t12\tingest/2\t${'9'.repeat(40)}`,
    );
    expect(guardState([{ ...own(10), createdAt: 'not a date' }])).toBe(
      `stale\t11\tingest/1\t${'9'.repeat(40)}`,
    );
    expect(guardState([{ ...own(400), headRefName: 'ingest/not-a-run' }])).toBe('none');
    expect(guardState([{ ...own(400), headRefOid: 'not-a-sha' }])).toBe('none');
  });

  it('repairs only stale PRs opened by the Actions bot against main and alarms otherwise', () => {
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    const own = (minutes: number) => ({
      number: 11,
      headRefName: 'ingest/1',
      headRefOid: '9'.repeat(40),
      createdAt: ago(minutes),
      isCrossRepository: false,
      baseRefName: 'main',
      author: { login: 'app/github-actions', is_bot: true },
    });
    expect(guardState([own(400)])).toBe(`stale\t11\tingest/1\t${'9'.repeat(40)}`);
    for (const author of [
      { login: 'muataz94', is_bot: false },
      { login: 'app/github-actions', is_bot: false },
      { login: 'app/other-bot', is_bot: true },
      { login: 'github-actions', is_bot: true },
      null,
      undefined,
    ]) {
      expect(guardState([{ ...own(400), author }]), JSON.stringify(author)).toBe('alarm');
    }
    expect(guardState([{ ...own(400), baseRefName: 'release' }])).toBe('alarm');
    expect(guardState([{ ...own(400), baseRefName: undefined }])).toBe('alarm');
    // A young PR from anyone still only blocks publishing with a warning.
    expect(guardState([{ ...own(30), author: { login: 'muataz94', is_bot: false } }])).toBe('young');
  });

  it('polls every dispatched ci run to completion with the helper, never gh run watch/view', () => {
    // gh run watch and gh run view do not retry the 404s GitHub can return for a
    // just-dispatched run, so the helper is the only reader of the run.
    expect(ingestText).not.toMatch(/\bgh\s+run\s+(?:watch|view)\b/u);
    expect(ingestText).not.toMatch(/\bgh\s+run\b/u);
    const waitLine =
      'node scripts/ci/wait-for-run.mjs "$GITHUB_REPOSITORY" "$ci_run_id" "$RUNNER_TEMP/ci-run.json"';
    expect((ingestText.match(/wait-for-run\.mjs/gu) ?? []).length).toBe(1);
    expect((ingestText.match(/\bgh\s+workflow\s+run\b/gu) ?? []).length).toBe(1);
    const body = runBodies(ingestText).find((text) => text.includes('run_required_ci()')) ?? '';
    const functionEnd = body.indexOf('\n}\n');
    expect(functionEnd).toBeGreaterThan(-1);
    const fn = body.slice(0, functionEnd).split('\n').map((line) => line.trim());
    // The helper sits right after the run-id/URL validation block and right before
    // required-check, which reads the file it writes.
    const waitIndex = fn.indexOf(waitLine);
    expect(waitIndex).toBeGreaterThan(-1);
    expect(fn.slice(waitIndex - 3, waitIndex)).toEqual([
      'echo "ERROR ingest: invalid-ci-run"',
      'return 1',
      'fi',
    ]);
    expect(fn[waitIndex + 1]).toBe(
      'node scripts/ci/required-check.mjs "$RUNNER_TEMP/ci-run.json" "$head_sha" "$ci_url" "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$RUNNER_TEMP/ci-check.json"',
    );
    expect(fn.filter((line) => line.includes('ci-run.json'))).toEqual([fn[waitIndex], fn[waitIndex + 1]]);
    expect(body.slice(0, functionEnd)).toContain('gh workflow run ci.yml');
    expect(body.slice(functionEnd)).not.toMatch(/\bgh\s+workflow\s+run\b|wait-for-run/u);
    // Every dispatch goes through the one bridge function, so the new-PR path and the
    // stale-repair path both use the helper.
    const calls = body
      .slice(functionEnd)
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('run_required_ci '));
    expect(calls).toEqual([
      'run_required_ci "$existing_branch" "$existing_sha"',
      'run_required_ci "ingest/${RUN_ID}" "$head_sha"',
    ]);
  });

  it('alarms on untrusted stale PRs and validates stale PR files and prior repair before CI', () => {
    expect(ingestText).toContain(
      'gh pr list --state open --limit 100 --json number,headRefName,headRefOid,baseRefName,author,createdAt,isCrossRepository',
    );
    expect(ingestText).toContain(
      "          if [ \"$state\" = 'alarm' ]; then\n            echo \"::error title=ingest::An ingest pull request has been open for at least three hours\"\n            exit 1\n          fi\n",
    );
    const body = runBodies(ingestText).find((text) => text.includes('run_required_ci()')) ?? '';
    const start = body.indexOf("if [ \"$state\" = 'stale' ]; then");
    const end = body.indexOf('fi\nif [ "$state" != \'none\' ]; then');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const stale = body.slice(start, end);
    const ordered = [
      'gh api "repos/${GITHUB_REPOSITORY}/compare/main...${existing_sha}" --jq \'.files[].filename\' > "$RUNNER_TEMP/stale-paths.txt"',
      'node scripts/ci/check-ingest-artifact.mjs --paths < "$RUNNER_TEMP/stale-paths.txt" > "$RUNNER_TEMP/stale-change-state"',
      "grep -qx 'changed' \"$RUNNER_TEMP/stale-change-state\"",
      'gh api "repos/${GITHUB_REPOSITORY}/commits/${existing_sha}/check-runs?check_name=ci&filter=all&per_page=100" > "$RUNNER_TEMP/stale-checks.json"',
      'node scripts/ci/required-check.mjs --bridged "$RUNNER_TEMP/stale-checks.json" "$existing_sha" > "$RUNNER_TEMP/stale-check-state"',
      "if grep -qx 'bridged' \"$RUNNER_TEMP/stale-check-state\"; then\n    echo \"::error title=ingest::An ingest pull request has been open for at least three hours\"\n    exit 1\n  fi",
      "grep -qx 'missing' \"$RUNNER_TEMP/stale-check-state\"",
      'run_required_ci "$existing_branch" "$existing_sha"',
      'echo "existing data PR repaired" >> "$GITHUB_STEP_SUMMARY"\n  exit 0',
    ];
    let previous = -1;
    for (const command of ordered) {
      const position = stale.indexOf(command);
      expect(position, command).toBeGreaterThan(previous);
      previous = position;
    }
  });
});

describe('real security workflow', () => {
  const securityUrl = new URL('../.github/workflows/security.yml', import.meta.url);
  const securityText = existsSync(securityUrl) ? lf(readFileSync(securityUrl, 'utf8')) : '';
  const codeqlUses = (): string[] =>
    usesLines(securityText).filter((line) => line.startsWith('uses: github/codeql-action/'));

  it('exists and passes the shared workflow policy', () => {
    expect(existsSync(securityUrl)).toBe(true);
    expect(checkWorkflow('security.yml', securityText)).toEqual([]);
  });

  it('keeps the workflow name, the four exact triggers and the weekly cron', () => {
    expect(securityText).toMatch(/^name: security$/mu);
    expect(securityText).toContain(
      "on:\n  pull_request:\n  push:\n    branches:\n      - main\n  schedule:\n    - cron: '41 3 * * 1'\n  workflow_dispatch:\n\n",
    );
    expect((securityText.match(/cron:/gu) ?? []).length).toBe(1);
    expect(securityText).not.toMatch(/workflow_dispatch:\s*\n\s+inputs:/u);
  });

  it('sets empty workflow permissions and PR-aware concurrency', () => {
    expect(securityText).toContain('\npermissions: {}\n');
    expect(securityText).toContain(
      "concurrency:\n  group: security-${{ github.ref }}\n  cancel-in-progress: ${{ github.event_name == 'pull_request' }}",
    );
  });

  it('defines exactly one job named security with exact permissions and a bounded timeout', () => {
    const jobs = jobBlocks(securityText);
    expect(jobs.map((job) => job.id)).toEqual(['security']);
    expect(jobs[0].text).toMatch(/^    name: security$/mu);
    expect(permissionLines(jobs[0].text)).toEqual(['contents: read', 'security-events: write']);
    expect((securityText.match(/^\s*permissions:/gmu) ?? []).length).toBe(2);
    const timeout = jobs[0].text.match(/^    timeout-minutes:\s*(\d+)\s*$/mu);
    expect(timeout).not.toBeNull();
    expect(Number(timeout?.[1])).toBeLessThanOrEqual(20);
  });

  it('pins checkout and setup-node exactly as ci.yml and checks out full history without credentials', () => {
    expect(securityText).toContain(`uses: actions/checkout@${checkoutSha} # v7.0.1`);
    expect(securityText).toContain(`uses: actions/setup-node@${setupNodeSha} # v7.1.0`);
    expect(ciText).toContain(`uses: actions/checkout@${checkoutSha} # v7.0.1`);
    expect(ciText).toContain(`uses: actions/setup-node@${setupNodeSha} # v7.1.0`);
    expect(securityText).toContain(
      '        with:\n          fetch-depth: 0\n          persist-credentials: false\n',
    );
    expect(securityText).toContain('node-version: 22');
  });

  it('runs audit, gitleaks, CodeQL init and analyze in that order without installing packages', () => {
    const ordered = [
      'npm audit --audit-level=high',
      '"$RUNNER_TEMP/gitleaks" git . --redact --no-banner --exit-code 1',
      'uses: github/codeql-action/init@',
      'uses: github/codeql-action/analyze@',
    ];
    let previous = -1;
    for (const marker of ordered) {
      const position = securityText.indexOf(marker);
      expect(position, marker).toBeGreaterThan(previous);
      previous = position;
    }
    expect(securityText).not.toMatch(/\bnpm\s+(?:ci|install|i)\b/u);
    expect(securityText).not.toMatch(/\bnpx\b/u);
  });

  it('downloads only the pinned official gitleaks release and verifies it before use', () => {
    const version = securityText.match(/^      GITLEAKS_VERSION: '([^']*)'$/mu)?.[1];
    const checksum = securityText.match(/^      GITLEAKS_SHA256: '([^']*)'$/mu)?.[1];
    expect(version).toBe('8.30.1');
    expect(checksum).toBe('551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb');

    const body = runBodies(securityText).find((text) => text.includes('gitleaks')) ?? '';
    const lines = body.split('\n');
    const download = lines.findIndex((line) => /^curl /u.test(line));
    const check = lines.findIndex((line) => line.includes('sha256sum --check --strict -'));
    const extract = lines.findIndex((line) => /^tar /u.test(line));
    const scan = lines.findIndex((line) => line.startsWith('"$RUNNER_TEMP/gitleaks" git '));
    expect(download).toBeGreaterThanOrEqual(0);
    expect(lines[download]).toContain(
      '"https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/gitleaks_${GITLEAKS_VERSION}_linux_x64.tar.gz"',
    );
    expect(lines[download]).toContain("--proto '=https'");
    expect(check).toBeGreaterThan(download);
    expect(extract).toBeGreaterThan(check);
    expect(scan).toBeGreaterThan(extract);
    expect(lines[check]).toBe('echo "${GITLEAKS_SHA256}  $archive" | sha256sum --check --strict -');
    expect((body.match(/\bcurl\b/gu) ?? []).length).toBe(1);
    expect(body).toContain('--redact');
    expect(body).not.toMatch(/--verbose|\s-v\b/u);
    expect(body).not.toMatch(/--report|--log-level/u);
    expect(body).toMatch(/token="\$\(openssl rand -hex 16\)"\necho "::stop-commands::\$token"\n"\$RUNNER_TEMP\/gitleaks" git [^\n]+\necho "::\$token::"/u);
  });

  it('configures CodeQL for JavaScript and TypeScript with one shared live pin', () => {
    const uses = codeqlUses();
    expect(uses.map((line) => line.slice(0, line.indexOf('@')))).toEqual([
      'uses: github/codeql-action/init',
      'uses: github/codeql-action/analyze',
    ]);
    const pins = new Set(uses.map((line) => line.slice(line.indexOf('@') + 1)));
    expect(pins.size).toBe(1);
    expect([...pins][0]).toBe('915412ff23e8b7659517e607487dbeae018f2934 # v4.39.5');
    expect(securityText).toContain(
      '        with:\n          languages: javascript-typescript\n          build-mode: none\n          queries: security-extended\n',
    );
    expect(securityText).toContain('          category: /language:javascript-typescript\n');
    expect(securityText).not.toMatch(/^\s+token:/mu);
    expect(securityText).not.toContain('secrets.');
    expect(securityText).not.toContain('github.token');
  });

  it('is one of exactly three workflow files', () => {
    expect(readdirSync(workflowDirectory).sort()).toEqual(['ci.yml', 'ingest.yml', 'security.yml']);
  });
});

// ---- 13h: the CP export pull ----

const mainIngestText = lf(readFileSync(new URL('./fixtures/cp/ingest-main.yml', import.meta.url), 'utf8'));
const expressions = (text: string): string[] => [...text.matchAll(/\$\{\{[\s\S]*?\}\}/gu)].map((match) => match[0]);
const permissionAndUsesLines = (text: string): string[] =>
  text.split('\n').filter((line) => /^\s*(?:permissions:|uses:|contents:|pull-requests:|actions:|checks:)/u.test(line));

describe('ingest workflow CP pull (13h)', () => {
  it('keeps uses lines, permission lines, expressions, triggers, job ids and conditions identical to main', () => {
    expect(usesLines(ingestText)).toEqual(usesLines(mainIngestText));
    expect(permissionAndUsesLines(ingestText)).toEqual(permissionAndUsesLines(mainIngestText));
    expect(expressions(ingestText)).toEqual(expressions(mainIngestText));
    expect(ingestText.split('\njobs:\n')[0]).toBe(mainIngestText.split('\njobs:\n')[0]);
    expect(jobBlocks(ingestText).map((job) => job.id)).toEqual(['ingest', 'publish']);
    for (const pattern of [/^    if: .*$/gmu, /^    timeout-minutes: .*$/gmu, /^    needs: .*$/gmu, /^    name: .*$/gmu, /^    runs-on: .*$/gmu]) {
      expect(ingestText.match(pattern)).toEqual(mainIngestText.match(pattern));
    }
  });

  it('has no expression inside any run body and no new expression anywhere', () => {
    for (const body of runBodies(ingestText)) expect(body).not.toContain('${{');
    expect(expressions(ingestText).length).toBe(expressions(mainIngestText).length);
    expect(checkWorkflow('ingest.yml', ingestText)).toEqual([]);
  });

  it('adds the Pull CP export step to the ingest job only, between Run ingest and Update monthly heartbeat', () => {
    const [ingest, publish] = jobBlocks(ingestText);
    const names = [...ingest.text.matchAll(/^      - name: (.*)$/gmu)].map((match) => match[1]);
    expect(names.indexOf('Pull CP export')).toBe(names.indexOf('Run ingest') + 1);
    expect(names.indexOf('Update monthly heartbeat')).toBe(names.indexOf('Pull CP export') + 1);
    expect(names.filter((name) => name === 'Pull CP export')).toHaveLength(1);
    expect(publish.text).not.toContain('Pull CP export');
    expect(ingestText.match(/scripts\/cp-pull\.ts/gu)).toHaveLength(1);
  });

  it('wraps the pull in a random stop-commands token and turns its WARN line into a fixed warning', () => {
    const body = runBodies(ingestText).find((text) => text.includes('scripts/cp-pull.ts')) ?? '';
    const open = body.indexOf('echo "::stop-commands::$token"');
    const command = body.indexOf('npx tsx scripts/cp-pull.ts');
    const close = body.indexOf('echo "::$token::"');
    expect(body).toContain('token="$(openssl rand -hex 16)"');
    expect(open).toBeGreaterThan(-1);
    expect(command).toBeGreaterThan(open);
    expect(close).toBeGreaterThan(command);
    expect(body).toContain('status="${PIPESTATUS[0]}"');
    expect(body).toContain("grep -q '^WARN cp-pull:' \"$RUNNER_TEMP/cp-pull.log\"");
    expect(body).toContain('echo "::warning title=ingest::CP export not applied; data kept"');
    expect(body).toContain('if [ "$status" -ne 0 ]; then\n  exit "$status"\nfi');
  });

  it('copies data/cp/site.json and the full media set into cp/ of the artifact only when they changed', () => {
    const body = runBodies(ingestText).find((text) => text.includes('ingest-out')) ?? '';
    expect(body).toContain('if [ -n "$(git status --porcelain -- data/cp public/media/cp)" ]; then');
    expect(body).toContain('mkdir -p "$RUNNER_TEMP/ingest-out/cp/media"');
    expect(body).toContain('cp -- data/cp/site.json "$RUNNER_TEMP/ingest-out/cp/site.json"');
    expect(body).toContain('find public/media/cp -maxdepth 1 -type f -exec cp -- {} "$RUNNER_TEMP/ingest-out/cp/media/" \\;');
    expect(body.indexOf('git status --porcelain')).toBeGreaterThan(body.indexOf('heartbeat.txt'));
    expect(body.trimEnd().endsWith('node scripts/ci/check-ingest-artifact.mjs "$RUNNER_TEMP/ingest-out"')).toBe(true);
  });

  it('applies the artifact in publish with --apply and stages the NUL path list, and nothing else', () => {
    const publish = jobBlocks(ingestText)[1].text;
    expect(publish).toContain('node scripts/ci/check-ingest-artifact.mjs "$RUNNER_TEMP/ingest-in"\n');
    expect(publish).toContain('node scripts/ci/check-ingest-artifact.mjs --apply "$RUNNER_TEMP/ingest-in" "$RUNNER_TEMP/apply-paths"');
    expect(publish).toContain('git add --pathspec-from-file="$RUNNER_TEMP/apply-paths" --pathspec-file-nul');
    expect(publish).not.toMatch(/git add -- /u);
    expect(publish).not.toMatch(/cp -- "\$RUNNER_TEMP\/ingest-in/u);
    const lines = publish.split('\n').map((line) => line.trim());
    const order = [
      'node scripts/ci/check-ingest-artifact.mjs --apply "$RUNNER_TEMP/ingest-in" "$RUNNER_TEMP/apply-paths"',
      'git ls-files --modified --deleted --others --exclude-standard | node scripts/ci/check-ingest-artifact.mjs --paths > "$RUNNER_TEMP/publish-change-state"',
      "grep -qx 'changed' \"$RUNNER_TEMP/publish-change-state\"",
      'git switch -c "ingest/${RUN_ID}"',
      'git add --pathspec-from-file="$RUNNER_TEMP/apply-paths" --pathspec-file-nul',
    ].map((line) => lines.indexOf(line));
    expect(order.every((position) => position >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('fails closed to owner review before applying a CP artifact', () => {
    const publish = jobBlocks(ingestText)[1].text;
    const validate = publish.indexOf('node scripts/ci/check-ingest-artifact.mjs "$RUNNER_TEMP/ingest-in"');
    const review = publish.indexOf("merge_mode='review'");
    const apply = publish.indexOf('node scripts/ci/check-ingest-artifact.mjs --apply');
    expect(review).toBeGreaterThan(validate);
    expect(review).toBeLessThan(apply);
    expect(publish).toContain('node scripts/ci/cp-review.mjs data/cp/site.json data/items.json "$RUNNER_TEMP/ingest-in" > "$RUNNER_TEMP/review-state"');
    expect(publish).toContain('Owner review required: this data PR adds or changes a URL in data/cp/site.json, or could not be checked. Auto-merge is off.');
    expect(publish).toContain('if [ "$merge_mode" = \'auto\' ]; then\n            gh pr merge "ingest/${RUN_ID}" --auto --squash');
    expect(publish).toContain('::warning title=ingest::Data PR needs owner review; auto-merge is off');
    expect((publish.match(/gh pr merge/gu) ?? [])).toHaveLength(1);
  });

  it('switches to auto only on the exact detector output and only before --apply', () => {
    const publish = jobBlocks(ingestText)[1].text;
    const gate = "          merge_mode='review'\n" + '          if node scripts/ci/cp-review.mjs data/cp/site.json data/items.json "$RUNNER_TEMP/ingest-in" > "$RUNNER_TEMP/review-state" && grep -qx \'auto\' "$RUNNER_TEMP/review-state"; then\n' + "            merge_mode='auto'\n" + '          fi\n' + '          node scripts/ci/check-ingest-artifact.mjs --apply "$RUNNER_TEMP/ingest-in" "$RUNNER_TEMP/apply-paths"\n';
    expect(publish).toContain(gate);
    expect((publish.match(/merge_mode='auto'/gu) ?? [])).toHaveLength(1);
    expect((publish.match(/cp-review\.mjs/gu) ?? [])).toHaveLength(1);
  });

  it('runs the bridged ci for the new data PR in both merge modes', () => {
    const publish = jobBlocks(ingestText)[1].text;
    expect(publish).toContain('          if [ "$merge_mode" = \'auto\' ]; then\n' + '            gh pr merge "ingest/${RUN_ID}" --auto --squash\n' + '          else\n' + "            echo '::warning title=ingest::Data PR needs owner review; auto-merge is off'\n" + '          fi\n' + '          run_required_ci "ingest/${RUN_ID}" "$head_sha"\n');
  });

  it('keeps the network out of publish and the export fetch in the ingest job', () => {
    const [ingest, publish] = jobBlocks(ingestText);
    expect(publish.text).not.toMatch(/cp-pull|\bcurl\b|\bwget\b|\bfetch\b|cue-ai|workers\.dev/u);
    expect(ingest.text).toContain('npx tsx scripts/cp-pull.ts');
    expect(ingest.text).toContain('persist-credentials: false');
    expect(ingest.text).not.toMatch(/\bcurl\b|\bwget\b/u);
  });

  it('adds exactly one git add line, the pathspec form', () => {
    const addLines = ingestText.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('git add '));
    expect(addLines).toEqual(['git add --pathspec-from-file="$RUNNER_TEMP/apply-paths" --pathspec-file-nul']);
  });
});
