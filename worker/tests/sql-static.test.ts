import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('keeps token and MCP SQL in plain module-level string constants with SQL-name prepare arguments', () => {
  for (const name of ['tokens.ts', 'mcp.ts']) {
    const source = readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
    const block = /const SQL = \{([\s\S]*?)\n\};/.exec(source);
    expect(block, name).not.toBeNull();
    for (const line of (block?.[1] ?? '').split('\n').filter((value) => value.trim() !== '')) expect(line, name).toMatch(/^\s+[A-Za-z]+: '(?:[^'\\]|\\.)*',$/);
    for (const line of source.split('\n').filter((value) => value.includes('.prepare('))) expect(line, name).toMatch(/\.prepare\(SQL\.[A-Za-z]+\)/);
  }
  const proposals = readFileSync(new URL('../src/proposals.ts', import.meta.url), 'utf8');
  const block = /const SQL = \{([\s\S]*?)\n\};/.exec(proposals);
  expect(block).not.toBeNull();
  for (const line of (block?.[1] ?? '').split('\n').filter((value) => value.trim() !== '')) expect(line).toMatch(/^\s+[A-Za-z]+: '(?:[^'\\]|\\.)*',$/);
  for (const line of proposals.split('\n').filter((value) => value.includes('.prepare('))) expect(line).toMatch(/\.prepare\(SQL\.[A-Za-z]+\)/);
});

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
