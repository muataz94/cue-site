import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const root = new URL('../src/', import.meta.url);
const sources = (): [string, string][] => readdirSync(root, { recursive: true })
  .filter((name) => String(name).endsWith('.ts'))
  .map((name) => [String(name), readFileSync(new URL(String(name), root), 'utf8')]);

it('uses only literal or SQL-name prepare arguments', () => {
  const calls = sources().flatMap(([, source]) => source.split('\n'))
    .filter((line) => line.includes('.prepare('));
  expect(calls.length).toBeGreaterThan(0);
  for (const line of calls) expect(line).toMatch(/\.prepare\((?:SQL\.[A-Za-z]+|'[^']*'|"[^"]*")\)/);
});

it('keeps every SQL constant a plain string literal with no interpolation', () => {
  let blocks = 0;
  for (const [name, source] of sources()) {
    for (const match of source.matchAll(/const SQL = \{([\s\S]*?)\n\} as const;/g)) {
      blocks += 1;
      const body = match[1] ?? '';
      expect(body, name).not.toContain('${');
      expect(body, name).not.toContain('`');
      for (const line of body.split('\n').filter((entry) => entry.trim() !== '')) {
        expect(line, name).toMatch(/^\s+[A-Za-z]+: '(?:[^'\\]|\\.)*',$/);
      }
    }
  }
  expect(blocks).toBeGreaterThan(5);
});
