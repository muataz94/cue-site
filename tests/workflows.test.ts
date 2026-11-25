import { describe, expect, it } from 'vitest';
import {
  checkWorkflow,
  jobBlocks,
  runBodies,
  usesLines,
} from './helpers/workflow-policy';

const checkoutSha = '3d3c42e5aac5ba805825da76410c181273ba90b1';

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
