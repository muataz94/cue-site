import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAiApp } from '../src/ai';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
let opened: ReturnType<typeof openTestD1>;
let now: number;
beforeEach(() => { opened = openTestD1(); applyMigrations(opened.db); now = 1_800_000_000_000; });
afterEach(() => { vi.restoreAllMocks(); opened.close(); });

const site = () => new Request('https://cue-ai.example.workers.dev/export/v1/site.json');
const app = () => createAiApp({ env: { DB: opened.db }, clock: () => now, fetchFn: async () => { throw new Error('network disabled'); } });

it('does not memoise a failed export build (PR #35 L-1)', async () => {
  const ai = app();
  vi.spyOn(opened.db, 'prepare').mockImplementationOnce(() => { throw new Error('d1 down'); });
  expect((await ai.fetch(site())).status).toBe(500);
  const retry = await ai.fetch(site());
  expect(retry.status).toBe(200);
  expect(JSON.parse(await retry.text())).toMatchObject({ version: 1 });
});

it('keeps a successful export for 60 s and rebuilds after it (PR #35 L-1)', async () => {
  const ai = app();
  const first = await ai.fetch(site());
  expect(first.status).toBe(200);
  const body = await first.text();
  const spy = vi.spyOn(opened.db, 'prepare');
  now += 59999;
  const cached = await ai.fetch(site());
  expect(cached.status).toBe(200);
  expect(await cached.text()).toBe(body);
  expect(spy).not.toHaveBeenCalled();
  now += 2;
  expect((await ai.fetch(site())).status).toBe(200);
  expect(spy).toHaveBeenCalled();
});
