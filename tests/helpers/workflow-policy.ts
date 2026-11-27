export type JobBlock = { id: string; text: string };

const allowedActions = new Set([
  'actions/checkout',
  'actions/setup-node',
  'actions/upload-artifact',
  'actions/download-artifact',
  'github/codeql-action/init',
  'github/codeql-action/analyze',
]);

const allowedExpressions = [
  /^github\.ref$/u,
  /^github\.event_name$/u,
  /^github\.event_name == 'pull_request'$/u,
  /^github\.ref == 'refs\/heads\/main'$/u,
  /^github\.ref == 'refs\/heads\/main' && needs\.ingest\.outputs\.changed == 'true'$/u,
  /^github\.token$/u,
  /^github\.run_id$/u,
  /^needs\.ingest\.outputs\.changed$/u,
  /^steps\.[A-Za-z0-9_-]+\.outputs\.changed$/u,
  /^runner\.temp$/u,
];

function normalized(text: string): string {
  return text.replace(/\r\n?/gu, '\n');
}

function indentation(line: string): number {
  return line.match(/^ */u)?.[0].length ?? 0;
}

export function runBodies(text: string): string[] {
  const lines = normalized(text).split('\n');
  const bodies: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^( *)run:\s*(.*)$/u);
    if (match === null) continue;
    const baseIndent = match[1].length;
    const value = match[2].trim();
    if (!/^[|>](?:[-+]?[1-9]?|[1-9][-+])$/u.test(value)) {
      bodies.push(value);
      continue;
    }

    const block: string[] = [];
    let cursor = index + 1;
    while (cursor < lines.length) {
      const line = lines[cursor];
      if (line.trim().length > 0 && indentation(line) <= baseIndent) break;
      block.push(line);
      cursor += 1;
    }
    const nonEmpty = block.filter((line) => line.trim().length > 0);
    const trimIndent =
      nonEmpty.length === 0
        ? baseIndent + 2
        : Math.min(...nonEmpty.map((line) => indentation(line)));
    bodies.push(block.map((line) => line.slice(trimIndent)).join('\n').trimEnd());
    index = cursor - 1;
  }
  return bodies;
}

export function usesLines(text: string): string[] {
  return normalized(text)
    .split('\n')
    .map((line) => line.trim().replace(/^-\s+/u, ''))
    .filter((line) => line.startsWith('uses:'));
}

export function jobBlocks(text: string): JobBlock[] {
  const lines = normalized(text).split('\n');
  const jobsIndex = lines.findIndex((line) => line === 'jobs:');
  if (jobsIndex < 0) return [];

  const jobs: JobBlock[] = [];
  for (let index = jobsIndex + 1; index < lines.length; index += 1) {
    if (lines[index].length > 0 && indentation(lines[index]) === 0) break;
    const match = lines[index].match(/^  ([A-Za-z0-9_-]+):\s*$/u);
    if (match === null) continue;
    let end = index + 1;
    while (end < lines.length) {
      if (lines[end].length > 0 && indentation(lines[end]) === 0) break;
      if (/^  [A-Za-z0-9_-]+:\s*$/u.test(lines[end])) break;
      end += 1;
    }
    jobs.push({ id: match[1], text: lines.slice(index, end).join('\n') });
    index = end - 1;
  }
  return jobs;
}

function stepBlocks(jobText: string): string[] {
  const lines = jobText.split('\n');
  const starts: number[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (/^      - /u.test(lines[index])) starts.push(index);
  }
  return starts.map((start, position) =>
    lines.slice(start, starts[position + 1] ?? lines.length).join('\n'),
  );
}

// The token is random, set before the opener, the opener comes before the first
// untrusted-output command, and the matching closer comes after the last one.
function stopCommandsWrap(body: string): boolean {
  const lines = body.split('\n').map((line) => line.trim());
  const command = /\bnpm\s+(?:test|run\s+(?:build|ingest))\b/u;
  const first = lines.findIndex((line) => command.test(line));
  const last = lines.length - 1 - [...lines].reverse().findIndex((line) => command.test(line));
  const tokenLine = lines.indexOf('token="$(openssl rand -hex 16)"');
  const opener = lines.indexOf('echo "::stop-commands::$token"');
  const closer = lines.lastIndexOf('echo "::$token::"');
  return tokenLine >= 0 && tokenLine < opener && opener < first && closer > last;
}

// Every curl download must be followed, before any other command, by a
// sha256sum --check line (blank lines and further curl downloads may sit between).
function downloadsVerified(body: string): boolean {
  const lines = body.split('\n').map((line) => line.trim());
  for (let index = 0; index < lines.length; index += 1) {
    if (!/\bcurl\b/u.test(lines[index])) continue;
    let cursor = index + 1;
    while (cursor < lines.length && (lines[cursor] === '' || /\bcurl\b/u.test(lines[cursor]))) {
      cursor += 1;
    }
    if (cursor >= lines.length || !/\bsha256sum\s+--check\b/u.test(lines[cursor])) return false;
  }
  return true;
}

function hasWorkflowConcurrency(text: string): boolean {
  return /^concurrency:(?:\s|$)/mu.test(text);
}

function workflowDispatchHasInputs(text: string): boolean {
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^( *)workflow_dispatch:\s*$/u);
    if (match === null) continue;
    const baseIndent = match[1].length;
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      if (lines[cursor].trim().length === 0) continue;
      if (indentation(lines[cursor]) <= baseIndent) break;
      if (/^\s*inputs:\s*$/u.test(lines[cursor])) return true;
    }
  }
  return false;
}

export function checkWorkflow(fileName: string, source: string): string[] {
  const text = normalized(source);
  const violations = new Set<string>();
  const add = (code: string) => violations.add(code);

  for (const line of usesLines(text)) {
    const value = line.slice('uses:'.length).trim();
    if (value.startsWith('docker://') || value.startsWith('./')) {
      add('action-source');
      continue;
    }
    const at = value.indexOf('@');
    const action = at < 0 ? value : value.slice(0, at);
    if (!allowedActions.has(action)) add('action-not-allowed');
    if (!/^[^@\s]+@[0-9a-f]{40}(?:\s|$)/u.test(value)) {
      add('action-pin');
      continue;
    }
    if (!/\s+# v\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.-]+)?\s*$/u.test(value)) {
      add('action-version-comment');
    }
  }

  if (/\b(?:pull_request_target|workflow_run|issue_comment|repository_dispatch)\b/u.test(text)) {
    add('forbidden-trigger');
  }
  if (workflowDispatchHasInputs(text)) add('dispatch-inputs');

  if (!/^permissions:(?:\s|$)/mu.test(text)) add('permissions-missing');
  if (/^\s*permissions:\s*(?:write-all|read-all)\s*$/mu.test(text)) add('permissions-broad');

  const bodies = runBodies(text);
  if (bodies.some((body) => body.includes('${{'))) add('expression-in-run');

  for (const match of text.matchAll(/\$\{\{([\s\S]*?)\}\}/gu)) {
    const expression = match[1].trim();
    if (expression.startsWith('secrets.')) add('secret-expression');
    if (!allowedExpressions.some((pattern) => pattern.test(expression))) {
      add('expression-not-allowed');
    }
  }

  if (text.includes('GITHUB_ENV')) add('github-env');
  if (text.includes('GITHUB_PATH')) add('github-path');
  if (
    /\b(?:CUE_FEED_FILE|CUE_DATA_DIR|SITE_URL|CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|CF_API_TOKEN)\b/u.test(
      text,
    )
  ) {
    add('forbidden-workflow-env');
  }

  const allowedOutputLines = new Set([
    'echo "changed=true" >> "$GITHUB_OUTPUT"',
    'echo "changed=false" >> "$GITHUB_OUTPUT"',
  ]);
  const allowedSummaryLines = new Set([
    'echo "no changes" >> "$GITHUB_STEP_SUMMARY"',
    'echo "data changed, PR opened" >> "$GITHUB_STEP_SUMMARY"',
    'echo "existing data PR repaired" >> "$GITHUB_STEP_SUMMARY"',
    'echo "feed unavailable" >> "$GITHUB_STEP_SUMMARY"',
  ]);
  for (const body of bodies) {
    for (const line of body.split('\n').map((part) => part.trim())) {
      if (line.includes('GITHUB_OUTPUT') && !allowedOutputLines.has(line)) add('github-output');
      if (line.includes('GITHUB_STEP_SUMMARY') && !allowedSummaryLines.has(line)) {
        add('github-summary');
      }
    }
  }

  if (!hasWorkflowConcurrency(text)) add('concurrency-missing');
  for (const job of jobBlocks(text)) {
    const match = job.text.match(/^    timeout-minutes:\s*(\d+)\s*$/mu);
    if (match === null) add('timeout-missing');
    else if (Number(match[1]) > 20) add('timeout-too-high');

    for (const step of stepBlocks(job.text)) {
      if (!step.includes('uses: actions/checkout@')) continue;
      if (fileName === 'ingest.yml' && job.id === 'publish') continue;
      if (!/^\s+persist-credentials:\s*false\s*$/mu.test(step)) {
        add('checkout-credentials');
      }
    }
  }

  const forbiddenCommands = [
    /\bnpm\s+install\b/u,
    /\bcurl\b[^\n]*\|\s*(?:ba)?sh\b/u,
    /\bwget\b/u,
    /\bgit\s+push\b[^\n]*--force/u,
    /\bgit\s+push\s+-f\b/u,
    /\bgit\s+push\s+origin\s+(?:HEAD:)?main(?:\s|$)/u,
    /\bgit\s+add\s+(?:-A|\.)\s*$/mu,
    /\bgit\s+commit\s+-(?:a|am)\b/u,
    /\bwrangler\b/iu,
  ];
  if (forbiddenCommands.some((pattern) => pattern.test(text))) add('forbidden-command');
  if (/^\s*continue-on-error:\s*true\s*$/mu.test(text)) add('continue-on-error');
  if (/^\s*shell:\s*pwsh\s*$/mu.test(text)) add('powershell-shell');
  for (const match of text.matchAll(/^\s*shell:\s*(.*?)\s*$/gmu)) {
    if (match[1] !== 'bash') add('shell-not-bash');
  }

  const tokenPattern = /\$\{\{\s*github\.token\s*\}\}/gu;
  const publishJob = fileName === 'ingest.yml'
    ? jobBlocks(text).find((job) => job.id === 'publish')?.text ?? ''
    : '';
  if ((text.match(tokenPattern) ?? []).length !== (publishJob.match(tokenPattern) ?? []).length) {
    add('token-outside-publish');
  }
  const checksWritePattern = /^\s*checks:\s*write\s*$/gmu;
  if (
    (text.match(checksWritePattern) ?? []).length !==
    (publishJob.match(checksWritePattern) ?? []).length
  ) {
    add('checks-outside-publish');
  }

  for (const body of bodies) {
    if (/\bnpm\s+(?:test|run\s+(?:build|ingest))\b/u.test(body) && !stopCommandsWrap(body)) {
      add('stop-commands-missing');
    }
  }

  const securityJob = fileName === 'security.yml'
    ? jobBlocks(text).find((job) => job.id === 'security')?.text ?? ''
    : '';
  const securityEventsPattern = /security-events:\s*write/gu;
  if (
    (text.match(securityEventsPattern) ?? []).length !==
    (securityJob.match(securityEventsPattern) ?? []).length
  ) {
    add('security-events-outside-security');
  }

  if (bodies.some((body) => !downloadsVerified(body))) add('unverified-download');

  const codeqlPins = new Set(
    usesLines(text)
      .map((line) => line.slice('uses:'.length).trim())
      .filter((value) => value.startsWith('github/codeql-action/'))
      .map((value) => value.slice(value.indexOf('@') + 1).replace(/\s+/gu, ' ')),
  );
  if (codeqlPins.size > 1) add('codeql-pin-mismatch');

  return [...violations].sort();
}
