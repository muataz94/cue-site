import { beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('guards admin routes and exposes settings to the owner', async () => {
  const opened = await openCpApp();
  const denied = await opened.app.fetch(new Request('https://cue-cp.example.workers.dev/api/admin/settings'));
  expect(denied.status).toBe(401);
  expect(denied.headers.get('Cache-Control')).toBe('no-store');
  expect(await denied.json()).not.toHaveProperty('reason');
  const allowed = await opened.app.fetch(opened.ownerRequest('GET', '/api/admin/settings'));
  expect(allowed.status).toBe(200);
  expect(await allowed.json()).toHaveProperty('settings.youtubeAutoPublish', false);
  opened.close();
});
