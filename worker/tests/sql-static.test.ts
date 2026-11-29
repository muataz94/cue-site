import { readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('uses only literal or SQL-name prepare arguments', () => {
  const source = readFileSync(new URL('../src/db.ts', import.meta.url), 'utf8');
  const calls = source.split('\n').filter((line) => line.includes('.prepare('));
  expect(calls.length).toBeGreaterThan(0);
  for (const line of calls) expect(line).toMatch(/\.prepare\((?:SQL\.[A-Za-z]+|'[^']*'|"[^"]*")\)/);
});
