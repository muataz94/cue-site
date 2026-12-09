import { expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { prepareSave } from '../worker/cp-ui/lib/fields.js';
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
  const old = h.field('prompt-status');
  h.change('prompt-status', 'hidden'); h.click('Apply');
  await vi.waitFor(() => expect(h.field('prompt-status')).not.toBe(old));
  await vi.waitFor(() => expect(h.field('prompt-status').value).toBe('hidden'));
});

it('keeps list filters and new template selects after repaint (H1)', async () => {
  for (const kind of ['skills', 'templates']) {
    const h = harness(() => json({ items: [] })); await h.app.route(`#/${kind}`);
    const id = kind === 'skills' ? 'skill-status' : 'template-status';
    const old = h.field(id);
    h.change(id, 'approved'); h.click('Apply');
    await vi.waitFor(() => expect(h.field(id)).not.toBe(old));
    await vi.waitFor(() => expect(h.field(id).value).toBe('approved'));
    if (kind === 'templates') {
      h.change('new-kind', 'curated'); h.change('new-category', 'docs'); h.change('new-slug', 'BAD'); h.click('Create template');
      expect(h.field('new-kind').value).toBe('curated'); expect(h.field('new-category').value).toBe('docs');
    }
  }
});

it('normalizes cleared optional skill values and rejects an empty name (M1)', () => {
  const item = { descriptionEn: 'x', homepageUrl: 'https://a.example/', installCommand: 'npm i', licenseSpdx: 'MIT' };
  expect(prepareSave('skill', item, { descriptionEn: '', homepageUrl: '  ', installCommand: '', licenseSpdx: '' })).toEqual({ fields: { descriptionEn: null, homepageUrl: null, installCommand: null, licenseSpdx: null }, errors: {} });
  expect(prepareSave('skill', { displayName: 'A' }, { displayName: '' }).errors.displayName).toBe('required');
});
it('normalizes template clears and validates numeric fields (M1)', () => {
  const keys = ['nameAr', 'descEn', 'descAr', 'previewUrl', 'downloadUrl', 'showFrom', 'hideAfter'];
  const item = Object.fromEntries(keys.map((key) => [key, 'old']));
  const draft = Object.fromEntries(keys.map((key) => [key, '']));
  expect(prepareSave('template', item, draft)).toEqual({ fields: Object.fromEntries(keys.map((key) => [key, null])), errors: {} });
  expect(prepareSave('template', { downloadBytes: 5 }, { downloadBytes: null })).toEqual({ fields: { downloadBytes: null }, errors: {} });
  expect(prepareSave('template', { downloadBytes: 5 }, { downloadBytes: '' })).toEqual({ fields: { downloadBytes: null }, errors: {} });
  expect(prepareSave('template', { sortOrder: 3 }, { sortOrder: null }).errors.sortOrder).toBe('required');
  expect(prepareSave('template', { sortOrder: 3 }, { sortOrder: 2.5 }).errors.sortOrder).toBe('invalid');
  expect(prepareSave('template', { nameAr: null }, { nameAr: '' })).toEqual({ fields: {}, errors: {} });
});
it('blocks a cleared sort order and focuses its error (M1)', async () => {
  const h = harness(() => json({ item: { id: templateId, sortOrder: 3, nameEn: 'Name' } }));
  await h.app.route(`#/templates/${templateId}`); h.change('f-sortOrder', ''); h.click('Save');
  expect(h.calls.filter((call) => call.init.method === 'PATCH')).toHaveLength(0);
  expect(h.field('e-sortOrder').textContent).toBe('Required.'); expect(h.doc.activeElement).toBe(h.field('f-sortOrder'));
});
it('sends null for cleared skill URL and licence (M1)', async () => {
  const item = { id: skillId, rev: 1, displayName: 'Name', category: 'other', homepageUrl: 'https://a.example/', licenseSpdx: 'MIT' };
  const h = harness(() => json({ item })); await h.app.route(`#/skills/${skillId}`);
  h.change('f-homepageUrl', ''); h.change('f-licenseSpdx', ''); h.click('Save');
  await vi.waitFor(() => expect(h.calls.some((call) => call.init.method === 'PATCH')).toBe(true));
  expect(JSON.parse(String(h.calls.find((call) => call.init.method === 'PATCH')?.init.body))).toEqual({ rev: 1, fields: { homepageUrl: null, licenseSpdx: null } });
});

for (const scenario of [
  { kind: 'skill', key: 'body', rule: 'unknown_key', action: 'Save', text: 'body: This field cannot be changed here.' },
  { kind: 'skill', key: 'to', rule: 'not_allowed', action: 'Send to review', text: 'to: This change is not allowed from the current status.' },
  { kind: 'template', key: 'media.desktop', rule: 'required', action: 'Save', text: 'Desktop screenshot: Required.' },
  { kind: 'skill', key: 'displayName', rule: 'required', action: 'Save', text: '' },
]) it(`places or lists ${scenario.kind} ${scenario.key} errors (M2)`, async () => {
  const id = scenario.kind === 'skill' ? skillId : templateId;
  const item = { id, rev: 1, status: 'draft', displayName: 'Old', nameEn: 'Old' };
  const h = harness((_url, init) => init.method === 'GET' ? json({ item }) : json({ error: { code: 'validation_failed', fields: { [scenario.key]: scenario.rule } } }, 400));
  await h.app.route(`#/${scenario.kind}s/${id}`);
  if (scenario.action === 'Save') h.change(scenario.kind === 'skill' ? 'f-displayName' : 'f-nameEn', 'New');
  h.click(scenario.action);
  if (scenario.text) {
    await vi.waitFor(() => expect(h.field('other-errors').textContent).toContain(scenario.text));
    expect(h.field('banner').textContent).toContain('Check the fields marked below.');
    expect(h.doc.activeElement).toBe(h.field('other-errors'));
  } else {
    await vi.waitFor(() => expect(h.field('e-displayName').textContent).toBe('Required.'));
    expect(h.field('banner').textContent).toBe('');
  }
});
