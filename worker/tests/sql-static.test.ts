import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('uses only literal or SQL-name prepare arguments', () => {
  const root = new URL('../src/', import.meta.url);
  const names = readdirSync(root, { recursive: true }).filter((name) => String(name).endsWith('.ts'));
  const calls = names.flatMap((name) => readFileSync(new URL(String(name), root), 'utf8').split('\n'))
    .filter((line) => line.includes('.prepare('));
  expect(calls.length).toBeGreaterThan(0);
  for (const line of calls) expect(line).toMatch(/\.prepare\((?:SQL\.[A-Za-z]+|'[^']*'|"[^"]*")\)/);
});
