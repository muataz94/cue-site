import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const securityPath = join(repositoryRoot, 'SECURITY.md');
const dependabotPath = join(repositoryRoot, '.github', 'dependabot.yml');
const gitignorePath = join(repositoryRoot, '.gitignore');

const readRaw = (path: string): string => (existsSync(path) ? readFileSync(path, 'utf8') : '');
const lf = (text: string): string => text.replace(/\r\n?/gu, '\n');

const headings = [
  '## 1. Report a vulnerability',
  '## 2. Scope',
  '## 3. Automated gates',
  '## 4. Account settings checklist',
  '## 5. Bug-hunt checklist for every PR',
];

const checkboxLine =
  /^- \[(?: |x)\] .+ \((?:done \d{4}-\d{2}-\d{2}|pending: .+|N\/A: .+)\)$/u;

// Plan Task 12 Step 5 items; each must appear on its own checkbox line.
const requiredSettings: Array<[string, RegExp]> = [
  ['GitHub 2FA or passkey', /GitHub account.*(?:two-factor|passkey)/iu],
  ['ruleset requires ci', /ruleset.*requires.*`ci`/iu],
  ['no force pushes', /force pushes/iu],
  ['secret scanning', /secret scanning/iu],
  ['push protection', /push protection/iu],
  ['Dependabot alerts', /Dependabot alerts/iu],
  ['private vulnerability reporting', /private vulnerability reporting/iu],
  ['Cloudflare 2FA', /Cloudflare account.*two-factor/iu],
  ['Always Use HTTPS', /Always Use HTTPS/u],
  ['HSTS', /\bHSTS\b/u],
  ['WAF managed rules', /WAF managed rules/iu],
  ['Bot Fight Mode', /Bot Fight Mode/u],
  ['registrar lock', /registrar transfer lock/iu],
  ['registrar 2FA', /registrar.*two-factor/iu],
];

const forbiddenContent: RegExp[] = [
  /ghp_/u,
  /gho_/u,
  /github_pat_/u,
  /AKIA[0-9A-Z]{16}/u,
  /-----BEGIN/u,
  /\b[a-f0-9]{40}\b/u,
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/u,
  /most used/iu,
  /most copied/iu,
];

function section(text: string, heading: string): string {
  const start = text.indexOf(`${heading}\n`);
  if (start < 0) return '';
  const rest = text.slice(start + heading.length + 1);
  const next = rest.search(/^## /mu);
  return next < 0 ? rest : rest.slice(0, next);
}

function ecosystemBlocks(text: string): string[] {
  const lines = text.split('\n');
  const starts = lines.flatMap((line, index) => (/^  - package-ecosystem:/u.test(line) ? [index] : []));
  return starts.map((start, position) =>
    lines.slice(start, starts[position + 1] ?? lines.length).join('\n'),
  );
}

describe('SECURITY.md', () => {
  const raw = readRaw(securityPath);
  const text = lf(raw);

  it('exists as ASCII with LF line endings and one final newline', () => {
    expect(existsSync(securityPath)).toBe(true);
    expect(raw).not.toContain('\r');
    expect(raw.endsWith('\n')).toBe(true);
    expect(raw.endsWith('\n\n')).toBe(false);
    expect(raw).toMatch(/^[\x09\x0a\x20-\x7e]*$/u);
  });

  it('has the five headings exactly once each and in order', () => {
    let previous = -1;
    for (const heading of headings) {
      const pattern = new RegExp(`^${heading.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}$`, 'gmu');
      expect((text.match(pattern) ?? []).length, heading).toBe(1);
      const position = text.indexOf(`${heading}\n`);
      expect(position, heading).toBeGreaterThan(previous);
      previous = position;
    }
    expect((text.match(/^## /gmu) ?? []).length).toBe(headings.length);
  });

  it('routes reports privately and never to a public issue', () => {
    const report = section(text, headings[0]);
    expect(report).toContain('Report a vulnerability');
    expect(report).toContain('public issue');
    expect(report).toMatch(/private vulnerability reporting/iu);
  });

  it('names the blocking and the informational gates', () => {
    const gates = section(text, headings[2]);
    expect(gates).toContain('`ci`');
    expect(gates).toContain('npm audit --audit-level=high');
    expect(gates).toContain('`security`');
    expect(gates).toMatch(/gitleaks/iu);
    expect(gates).toMatch(/CodeQL/u);
    expect(gates).toMatch(/Dependabot/u);
  });

  it('lists every plan Step 5 account setting as a dated, pending or N/A checkbox', () => {
    const checklist = section(text, headings[3]);
    const items = checklist.split('\n').filter((line) => line.startsWith('- '));
    expect(items.length).toBeGreaterThanOrEqual(requiredSettings.length);
    for (const line of items) expect(line, line).toMatch(checkboxLine);
    for (const line of items) {
      if (line.startsWith('- [x] ')) expect(line, line).toMatch(/\(done \d{4}-\d{2}-\d{2}\)$/u);
      else expect(line, line).not.toMatch(/\(done /u);
    }
    for (const [name, pattern] of requiredSettings) {
      expect(items.some((line) => pattern.test(line)), name).toBe(true);
    }
  });

  it('keeps a bug-hunt checklist for later tasks', () => {
    const hunt = section(text, headings[4]);
    expect(hunt.split('\n').filter((line) => line.startsWith('- ')).length).toBeGreaterThanOrEqual(5);
  });

  it('contains no secret-shaped value, email, commit SHA or popularity wording', () => {
    for (const pattern of forbiddenContent) expect(text, String(pattern)).not.toMatch(pattern);
  });
});

describe('.github/dependabot.yml', () => {
  const raw = readRaw(dependabotPath);
  const text = lf(raw);

  it('exists as ASCII with LF line endings and version 2', () => {
    expect(existsSync(dependabotPath)).toBe(true);
    expect(raw).not.toContain('\r');
    expect(raw.endsWith('\n')).toBe(true);
    expect(raw).toMatch(/^[\x0a\x20-\x7e]*$/u);
    expect(text).toMatch(/^version: 2$/mu);
  });

  it('updates exactly npm and github-actions at the repository root, weekly, with at most five PRs', () => {
    const ecosystems = [...text.matchAll(/^\s*- package-ecosystem:\s*"?([^"\s]+)"?\s*$/gmu)].map(
      (match) => match[1],
    );
    expect(ecosystems).toEqual(['npm', 'github-actions']);
    const blocks = ecosystemBlocks(text);
    expect(blocks).toHaveLength(2);
    for (const block of blocks) {
      expect(block).toMatch(/^    directory: "\/"$/mu);
      expect(block).toMatch(/^      interval: weekly$/mu);
      expect(block).toMatch(/^      day: monday$/mu);
      expect(block).toMatch(/^      time: "06:00"$/mu);
      expect(block).toMatch(/^      timezone: Asia\/Baghdad$/mu);
      const limit = block.match(/^    open-pull-requests-limit:\s*(\d+)\s*$/mu);
      expect(limit).not.toBeNull();
      expect(Number(limit?.[1])).toBeLessThanOrEqual(5);
      expect(block).toMatch(/^    cooldown:\n      default-days: 7$/mu);
    }
    expect(blocks[0]).toMatch(/^      prefix: deps$/mu);
    expect(blocks[1]).toMatch(/^      prefix: ci$/mu);
  });

  it('has no registries, external code execution, expressions or allow/ignore lists', () => {
    expect(text).not.toMatch(/registries:/u);
    expect(text).not.toMatch(/insecure-external-code-execution/u);
    expect(text).not.toContain('${{');
    expect(text).not.toMatch(/^\s*(?:allow|ignore):/mu);
    expect(text).not.toMatch(/auto-?merge/iu);
  });
});

describe('.gitignore secret patterns', () => {
  it('still ignores environment, deployment-state and key files', () => {
    const lines = lf(readRaw(gitignorePath)).split('\n');
    for (const pattern of ['.env*', '.dev.vars*', '.wrangler/', '*.pem', '*.key']) {
      expect(lines, pattern).toContain(pattern);
    }
  });
});
