import { expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { setSelects } from '../worker/cp-ui/lib/selects.js';
import { FakeDocument, oneByText } from './helpers/fake-dom';

const skillId = 'sk_00000000000000000000000001';
const templateId = 'tp_00000000000000000000000001';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function harness(reply: (url: string, init: RequestInit) => Response | Promise<Response>) {
  const doc = new FakeDocument();
  for (const id of ['nav', 'banner', 'status', 'main']) {
    const el = doc.createElement('div'); el.setAttribute('id', id); doc.body.append(el);
  }
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const app = createApp({ doc, fetchFn: async (url, init) => { calls.push({ url, init }); return reply(url, init); }, timers: { set: () => 0, clear: () => undefined }, now: () => 0 });
  const main = doc.getElementById('main')!;
  const field = (id: string) => { const el = doc.getElementById(id); if (el === null) throw new Error(`missing ${id}`); return el; };
  const change = (id: string, value: string) => { const el = field(id); el.value = value; el.dispatch('change'); };
  const click = (text: string) => oneByText(main, text, 'button').dispatch('click');
  return { doc, main, app, calls, field, change, click };
}

it('sets select properties, skips missing ids and never sets attributes (H1)', () => {
  const doc = new FakeDocument();
  const select = doc.createElement('select');
  const attr = vi.spyOn(select, 'setAttribute');
  const lookup = { createElement: doc.createElement.bind(doc), createTextNode: doc.createTextNode.bind(doc), getElementById: (id: string) => id === 'select' ? select : null };
  setSelects(lookup, { select: 'draft', missing: 'x' });
  expect(select.value).toBe('draft');
  setSelects(lookup, { select: null }); expect(select.value).toBe('');
  setSelects(lookup, { select: undefined }); expect(select.value).toBe('');
  expect(attr).not.toHaveBeenCalled();
});

it('keeps token scope and tool after a field error (H1)', async () => {
  const h = harness((_url, init) => init.method === 'POST' ? json({ error: { code: 'validation_failed', fields: { label: 'required' } } }, 400) : json({ tokens: [] }));
  await h.app.route('#/ai-access');
  h.change('token-scope', 'draft'); h.change('token-tool', 'gemini_cli'); h.click('Create token');
  await vi.waitFor(() => expect(h.field('e-token-label').textContent).toBe('Required.'));
  expect(h.field('token-scope').value).toBe('draft'); expect(h.field('token-tool').value).toBe('gemini_cli');
});

it('shows stored skill editor selects (H1)', async () => {
  const h = harness(() => json({ item: { id: skillId, licenseSpdx: 'MIT', language: 'ar' } }));
  await h.app.route(`#/skills/${skillId}`);
  expect(h.field('f-licenseSpdx').value).toBe('MIT'); expect(h.field('f-language').value).toBe('ar');
});

it('shows stored template editor selects (H1)', async () => {
  const h = harness(() => json({ item: { id: templateId, kind: 'curated', category: 'blog', language: 'en', licenseSpdx: null } }));
  await h.app.route(`#/templates/${templateId}`);
  for (const [key, value] of Object.entries({ kind: 'curated', category: 'blog', language: 'en', licenseSpdx: '' })) expect(h.field(`f-${key}`).value).toBe(value);
});

it('keeps prompt overrides and status after reload (H1)', async () => {
  const h = harness(() => json({ items: [{ videoId: 'abcdefghijk', categoryOverride: 'asmr' }] }));
  await h.app.route('#/prompts'); expect(h.field('category-abcdefghijk').value).toBe('asmr');
  h.change('prompt-status', 'hidden'); h.click('Apply');
  await vi.waitFor(() => expect(h.field('prompt-status').value).toBe('hidden'));
});

it('keeps list filters and new template selects after repaint (H1)', async () => {
  for (const kind of ['skills', 'templates']) {
    const h = harness(() => json({ items: [] })); await h.app.route(`#/${kind}`);
    const id = kind === 'skills' ? 'skill-status' : 'template-status';
    h.change(id, 'approved'); h.click('Apply');
    await vi.waitFor(() => expect(h.field(id).value).toBe('approved'));
    if (kind === 'templates') {
      h.change('new-kind', 'curated'); h.change('new-category', 'docs'); h.change('new-slug', 'BAD'); h.click('Create template');
      expect(h.field('new-kind').value).toBe('curated'); expect(h.field('new-category').value).toBe('docs');
    }
  }
});
