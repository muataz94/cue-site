import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../', import.meta.url));
const raw = readFileSync(join(root, 'docs/launch-checklist.md'), 'utf8');
const text = raw.replace(/\r\n/g, '\n');

const headings = [
  '## 1. Scope and how to read this',
  '## 2. Lighthouse',
  '## 3. Manual checks',
  '## 4. YouTube description convention',
  '## 5. Channel links and avatar',
  '## 6. Search Console',
  '## 7. Carried-over verification items',
  '## 8. Open owner decisions',
  '## 9. After the first real prompt',
];

function tableRows(header: string): string[][] {
  const lines = text.split('\n');
  const rows: string[][] = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index] !== header) continue;
    for (let row = index + 2; row < lines.length; row += 1) {
      if (!lines[row].startsWith('|')) break;
      rows.push(
        lines[row]
          .slice(1, -1)
          .split('|')
          .map((cell) => cell.trim()),
      );
    }
  }
  return rows;
}

describe('launch checklist document', () => {
  it('uses LF only, one final LF and ASCII only', () => {
    expect(raw).not.toContain('\r');
    expect(raw.endsWith('\n')).toBe(true);
    expect(raw.endsWith('\n\n')).toBe(false);
    expect(/[^\x00-\x7f]/.test(raw)).toBe(false);
  });

  it('has the nine headings once each, in order', () => {
    const found = text.split('\n').filter((line) => line.startsWith('## '));
    expect(found).toEqual(headings);
  });

  it('has the four required Lighthouse rows with a number or PENDING', () => {
    const rows = tableRows(
      '| Page | Device | Performance | Accessibility | Best Practices | SEO | Date |',
    );
    const keys = rows.map((row) => `${row[0]} | ${row[1]}`);
    for (const key of [
      'home /en/ | mobile',
      'home /en/ | desktop',
      'prompt page | mobile',
      'prompt page | desktop',
    ]) {
      expect(keys).toContain(key);
    }
    for (const row of rows) {
      for (const score of row.slice(2, 6)) {
        expect(score).toMatch(/^(?:\d|[1-9]\d|100|PENDING)$/);
      }
    }
  });

  it('gives every check row a valid result', () => {
    const rows = tableRows('| Check | Where | How | Result | Date |');
    expect(rows.length).toBeGreaterThan(10);
    for (const row of rows) {
      expect(row).toHaveLength(5);
      expect(row[3]).toMatch(/^(?:PASS|PENDING|FAIL: .+|N\/A: .+)$/);
    }
  });

  it('shows the description convention with PROMPT: and MODEL: lines', () => {
    const section = text.split('## 4. YouTube description convention')[1] ?? '';
    const block = section.split('## 5.')[0];
    const fence = block.split('```')[1] ?? '';
    expect(fence).toMatch(/^PROMPT:/m);
    expect(fence).toMatch(/^MODEL:/m);
  });

  it('holds no secret, email, verification code or popularity wording', () => {
    const forbidden: RegExp[] = [
      /ghp_/,
      /gho_/,
      /github_pat_/,
      /AKIA[0-9A-Z]{16}/,
      /-----BEGIN/,
      /\b[a-f0-9]{32}\b/,
      /\b[A-Za-z0-9_-]{40,}\b/,
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/,
      /google-site-verification" content=/,
      /most used/i,
      /most copied/i,
    ];
    for (const pattern of forbidden) {
      expect(text).not.toMatch(pattern);
    }
  });
});
