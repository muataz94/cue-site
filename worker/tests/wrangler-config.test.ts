import { readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const jsonc = (name: string): Record<string, unknown> => JSON.parse(
  readFileSync(new URL(`../wrangler.${name}.jsonc`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ''),
);

it('pins the two Workers to shared D1 without previews, vars or routes', () => {
  const cp = jsonc('cp');
  const ai = jsonc('ai');
  expect(cp).toMatchObject({ name: 'cue-cp', main: 'src/cp.ts', workers_dev: true, preview_urls: false });
  expect(ai).toMatchObject({ name: 'cue-ai', main: 'src/ai.ts', workers_dev: true, preview_urls: false });
  expect(cp).not.toHaveProperty('vars');
  expect(ai).not.toHaveProperty('routes');
});
