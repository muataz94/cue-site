import { expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { PROMPT_CATEGORIES } from '../worker/cp-ui/lib/fields.js';
import { renderPrompts } from '../worker/cp-ui/prompts.js';
import { FakeDocument, byAttr, byTag, oneByText } from './helpers/fake-dom';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const item = { videoId: 'vid1', title: '<img src=x onerror=alert(1)>', status: 'approved', rev: 3, category: 'other', categoryOverride: null, hasPrompt: true, changedSinceApproval: true };

function harness(reply: (url: string, init: RequestInit) => Response) {
  const doc = new FakeDocument();
  for (const id of ['nav', 'banner', 'status', 'main']) {
    const el = doc.createElement(id === 'main' ? 'main' : 'div');
    el.setAttribute('id', id); doc.body.append(el);
  }
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const app = createApp({ doc, fetchFn: async (url, init) => { calls.push({ url, init }); return reply(url, init); }, timers: { set: () => 1, clear: () => undefined }, now: () => 0 });
  const main = doc.getElementById('main');
  if (main === null) throw new Error('main missing');
  return { doc, app, calls, main };
}

it('loads prompts, filters status, and loads the opaque next cursor', async () => {
  const h = harness((url) => json({ items: [item], nextCursor: url.includes('cursor=') ? null : 'a,b' }));
  await h.app.route('#/prompts');
  expect(h.calls[0]?.url).toBe('/api/admin/prompts');
  expect(h.main.textContent).toContain('<img src=x onerror=alert(1)>');
  expect(byTag(h.main, 'img')).toHaveLength(0);
  oneByText(h.main, 'Load more', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls[1]?.url).toBe('/api/admin/prompts?cursor=a%2Cb'));
  const status = byAttr(h.main, 'name', 'status')[0];
  if (status === undefined) throw new Error('status missing');
  status.value = 'hidden'; status.dispatch('change');
  oneByText(h.main, 'Apply', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.at(-1)?.url).toBe('/api/admin/prompts?status=hidden'));
});

it('shows the category options and sends only the override and row revision', async () => {
  const h = harness((url, init) => init.method === 'PATCH' ? json({ item: { ...item, rev: 4, categoryOverride: 'ugc' } }) : json({ items: [item], nextCursor: null }));
  await h.app.route('#/prompts');
  expect(byAttr(h.main, 'name', 'categoryOverride')[0]?.children.map((option) => option.getAttribute('value'))).toEqual(['', ...PROMPT_CATEGORIES]);
  const category = byAttr(h.main, 'name', 'categoryOverride')[0];
  if (category === undefined) throw new Error('category missing');
  category.value = 'ugc'; category.dispatch('change');
  oneByText(h.main, 'Save category', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.at(-1)?.init.method).toBe('PATCH'));
  expect(JSON.parse(String(h.calls.at(-1)?.init.body))).toEqual({ rev: 3, fields: { categoryOverride: 'ugc' } });
  expect(h.main.textContent).toContain('Changed since approval');
});

it('hides and unhides only allowed row statuses', async () => {
  let current = item;
  const h = harness((_url, init) => init.method === 'POST' ? json({ item: { ...current, status: current.status === 'hidden' ? 'approved' : 'hidden', rev: current.rev + 1 } }) : json({ items: [current], nextCursor: null }));
  await h.app.route('#/prompts');
  oneByText(h.main, 'Hide', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.at(-1)?.init.method).toBe('POST'));
  expect(JSON.parse(String(h.calls.at(-1)?.init.body))).toEqual({ to: 'hidden', rev: 3 });
  await vi.waitFor(() => expect(h.main.textContent).toContain('Unhide'));
  current = { ...item, status: 'draft' };
  await h.app.route('#/prompts');
  expect(byTag(h.main, 'button').map((button) => button.textContent)).not.toContain('Hide');
});

it('renders the two empty states and a 409 conflict banner', async () => {
  const doc = new FakeDocument();
  const actions = { status: () => undefined, apply: () => undefined, more: () => undefined, category: () => undefined, save: () => undefined, transition: () => undefined, clear: () => undefined };
  const empty = renderPrompts({ items: [], status: '', nextCursor: null }, actions);
  const filtered = renderPrompts({ items: [], status: 'hidden', nextCursor: null }, actions);
  const { mount } = await import('../worker/cp-ui/lib/dom.js');
  mount(doc, doc.body, empty);
  expect(doc.body.textContent).toContain('No prompts yet. They appear after the next YouTube sync.');
  mount(doc, doc.body, filtered);
  expect(doc.body.textContent).toContain('No prompts match this filter.');
  const h = harness((_url, init) => init.method === 'PATCH' ? json({ error: { code: 'conflict', current_rev: 4 } }, 409) : json({ items: [item], nextCursor: null }));
  await h.app.route('#/prompts');
  oneByText(h.main, 'Save category', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.doc.getElementById('banner')?.textContent).toContain('This item changed elsewhere.'));
});
