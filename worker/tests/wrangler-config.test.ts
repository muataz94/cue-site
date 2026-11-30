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

it('binds exactly one D1 database DB to cue-cp with the placeholder id in both Workers', () => {
  for (const name of ['cp', 'ai']) {
    expect(jsonc(name).d1_databases, name).toEqual([
      expect.objectContaining({ binding: 'DB', database_name: 'cue-cp', database_id: '00000000-0000-0000-0000-000000000000' }),
    ]);
    expect(jsonc(name).d1_databases as unknown[], name).toHaveLength(1);
  }
});

it('runs the hourly cron on cue-cp only', () => {
  expect(jsonc('cp').triggers).toEqual({ crons: ['47 * * * *'] });
  expect(jsonc('ai')).not.toHaveProperty('triggers');
});
