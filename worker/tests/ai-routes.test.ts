import { beforeAll, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAiApp } from '../src/ai';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('serves public export GET/HEAD, refuses POST and has no mcp route', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const app = createAiApp({ env: { DB: opened.db }, clock: () => 1_800_000_000_000 });
  const get = await app.fetch(new Request('https://cue-ai.example.workers.dev/export/v1/site.json'));
  expect(get.status).toBe(200);
  expect(get.headers.get('Cache-Control')).toBe('public, max-age=60');
  const head = await app.fetch(new Request('https://cue-ai.example.workers.dev/export/v1/site.json', { method: 'HEAD' }));
  expect(head.status).toBe(200);
  expect(await head.text()).toBe('');
  const post = await app.fetch(new Request('https://cue-ai.example.workers.dev/export/v1/site.json', { method: 'POST' }));
  expect(post.status).toBe(405);
  expect(post.headers.get('Allow')).toBe('GET, HEAD');
  expect((await app.fetch(new Request('https://cue-ai.example.workers.dev/mcp', { method: 'POST' }))).status).toBe(401);
  opened.close();
});

it('does not serve malformed or unreferenced media paths', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const app = createAiApp({ env: { DB: opened.db }, clock: () => 1_800_000_000_000 });
  expect((await app.fetch(new Request(`https://cue-ai.example.workers.dev/export/v1/media/${'a'.repeat(64)}.png`))).status).toBe(404);
  expect((await app.fetch(new Request(`https://cue-ai.example.workers.dev/export/v1/media/${'a'.repeat(64)}`))).status).toBe(404);
  opened.close();
});
