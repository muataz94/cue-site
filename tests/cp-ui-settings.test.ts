import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { FakeDocument, byAttr, byTag, byText, oneByText } from './helpers/fake-dom';

beforeAll(() => { vi.stubGlobal('fetch', () => Promise.reject(new Error('network is not allowed in unit tests'))); });
afterEach(() => { vi.useRealTimers(); });

type Settings = { youtubeAutoPublish: boolean; skillsAutoPublish: boolean; templatesAutoPublish: boolean; youtubeReapproveOnEdit: boolean; aiDrafting: string };
const base: Settings = { youtubeAutoPublish: false, skillsAutoPublish: false, templatesAutoPublish: false, youtubeReapproveOnEdit: true, aiDrafting: 'off' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const FIELD: Record<string, keyof Settings> = { 'skills.auto_publish': 'skillsAutoPublish', 'templates.auto_publish': 'templatesAutoPublish' };

function harness(start: Partial<Settings> = {}) {
  const doc = new FakeDocument();
  for (const name of ['nav', 'banner', 'status', 'main']) { const el = doc.createElement(name === 'main' ? 'main' : 'div'); el.setAttribute('id', name); doc.body.append(el); }
  let settings: Settings = { ...base, ...start };
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const app = createApp({
    doc, now: () => 0,
    fetchFn: async (url, init) => {
      calls.push({ url, init });
      if (init.method === 'PATCH') {
        const sent = JSON.parse(String(init.body));
        const key = FIELD[String(sent.key)];
        settings = key === undefined ? { ...settings, aiDrafting: String(sent.value) } : { ...settings, [key]: sent.value === '1' };
      }
      return json({ settings });
    },
    timers: { set: (fn, ms) => setTimeout(fn, ms), clear: (handle) => { clearTimeout(Number(handle)); } },
  });
  const main = doc.getElementById('main'); if (main === null) throw new Error('main missing');
  const box = (key: string) => { const el = byAttr(main, 'name', key)[0]; if (el === undefined) throw new Error(`${key} missing`); return el; };
  const toggle = (key: string, checked: boolean) => { const el = box(key); el.checked = checked; el.dispatch('change'); };
  const patches = () => calls.filter((call) => call.init.method === 'PATCH').map((call) => JSON.parse(String(call.init.body)));
  return { doc, app, main, calls, box, toggle, patches };
}

it('shows only the skills, templates and AI drafting settings with a link to YouTube sync', async () => {
  const h = harness();
  await h.app.route('#/settings');
  expect(h.calls.map((call) => call.url)).toEqual(['/api/admin/settings']);
  expect(byTag(h.main, 'h1')[0]?.textContent).toBe('Settings');
  const boxes = byTag(h.main, 'input').filter((el) => el.getAttribute('type') === 'checkbox');
  expect(boxes.map((el) => el.getAttribute('name'))).toEqual(['skills.auto_publish', 'templates.auto_publish', 'ai.drafting']);
  for (const el of boxes) expect(byAttr(h.main, 'for', el.getAttribute('id') ?? 'x')).toHaveLength(1);
  expect(h.main.textContent).not.toMatch(/youtube\.|auto_publish.*youtube/i);
  expect(h.main.textContent).toContain('When on, Workers AI drafts skill text; drafts are marked Check it and still need your review.');
  expect(h.main.textContent).toContain('YouTube settings are on the YouTube sync screen.');
  expect(byAttr(h.main, 'href', '#/sync')).toHaveLength(1);
});

it.each(['skills.auto_publish', 'templates.auto_publish'])('%s ON needs the confirm within 4 s and shows the warning', async (key) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const h = harness();
  await h.app.route('#/settings');
  h.toggle(key, true);
  expect(h.patches()).toEqual([]);
  expect(oneByText(h.main, 'Confirm turn on', 'button')).toBeDefined();
  expect(h.main.textContent).toContain('Owner decision: keep this off.');
  vi.advanceTimersByTime(3999);
  oneByText(h.main, 'Confirm turn on', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.patches()).toHaveLength(1));
  expect(h.patches()[0]).toEqual({ key, value: '1' });
  await vi.waitFor(() => expect(h.box(key).checked).toBe(true));
  expect(byText(h.main, 'Confirm turn on')).toHaveLength(0);
  vi.advanceTimersByTime(5000);
  expect(h.patches()).toHaveLength(1);
});

it.each(['skills.auto_publish', 'templates.auto_publish'])('%s ON expires after 4 s and Escape disarms it', async (key) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const h = harness();
  await h.app.route('#/settings');
  h.toggle(key, true);
  vi.advanceTimersByTime(4001);
  expect(byText(h.main, 'Confirm turn on')).toHaveLength(0);
  expect(h.box(key).checked).toBe(false);
  h.toggle(key, true);
  oneByText(h.main, 'Confirm turn on', 'button').dispatch('keydown', { key: 'Escape' });
  expect(byText(h.main, 'Confirm turn on')).toHaveLength(0);
  expect(h.box(key).checked).toBe(false);
  expect(h.patches()).toEqual([]);
});

it.each(['skills.auto_publish', 'templates.auto_publish'])('%s OFF is one press', async (key) => {
  const h = harness({ skillsAutoPublish: true, templatesAutoPublish: true });
  await h.app.route('#/settings');
  expect(h.box(key).checked).toBe(true);
  h.toggle(key, false);
  await vi.waitFor(() => expect(h.patches()).toEqual([{ key, value: '0' }]));
  await vi.waitFor(() => expect(h.box(key).checked).toBe(false));
});

it('turns AI drafting on and off with one press each, with the API values', async () => {
  const h = harness();
  await h.app.route('#/settings');
  expect(h.box('ai.drafting').checked).toBe(false);
  h.toggle('ai.drafting', true);
  await vi.waitFor(() => expect(h.patches()).toEqual([{ key: 'ai.drafting', value: 'workers_ai' }]));
  await vi.waitFor(() => expect(h.box('ai.drafting').checked).toBe(true));
  h.toggle('ai.drafting', false);
  await vi.waitFor(() => expect(h.patches()).toHaveLength(2));
  expect(h.patches()[1]).toEqual({ key: 'ai.drafting', value: 'off' });
});
