import { expect, it, vi } from 'vitest';
import { openButton } from '../worker/cp-ui/skills.js';
import { mount } from '../worker/cp-ui/lib/dom.js';
import { createApp } from '../worker/cp-ui/app.js';
import { prepareSave } from '../worker/cp-ui/lib/fields.js';
import { setSelects } from '../worker/cp-ui/lib/selects.js';
import { FakeDocument, byTag, elements, oneByText } from './helpers/fake-dom';

const skillId = 'sk_00000000000000000000000001';
const templateId = 'tp_00000000000000000000000001';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function harness(reply: (url: string, init: RequestInit) => Response | Promise<Response>, copyText?: (text: string) => Promise<boolean>) {
  const doc = new FakeDocument();
  for (const id of ['nav', 'banner', 'status', 'main']) {
    const el = doc.createElement('div'); el.setAttribute('id', id); doc.body.append(el);
  }
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const hashes: string[] = [];
  const app = createApp({ doc, copyText, setHash: (hash: string) => { hashes.push(hash); }, fetchFn: async (url, init) => { calls.push({ url, init }); return reply(url, init); }, timers: { set: () => 0, clear: () => undefined }, now: () => 0 });
  const main = doc.getElementById('main')!;
  const field = (id: string) => { const el = doc.getElementById(id); if (el === null) throw new Error(`missing ${id}`); return el; };
  const change = (id: string, value: string) => { const el = field(id); el.value = value; el.dispatch('change'); };
  const click = (text: string) => oneByText(main, text, 'button').dispatch('click');
  return { doc, main, app, calls, hashes, field, change, click };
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

function deferred() {
  let resolve!: (value: Response) => void;
  const promise = new Promise<Response>((done) => { resolve = done; });
  return { promise, resolve };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
it('drops a late secret and does not reload tokens after leaving (M3)', async () => {
  const slow = deferred(); const secret = 'cue_codex_' + 'A'.repeat(43);
  const h = harness((url, init) => url === '/api/admin/tokens' ? init.method === 'POST' ? slow.promise : json({ tokens: [] }) : json({}));
  await h.app.route('#/ai-access'); h.change('token-label', 'Label'); h.click('Create token');
  await h.app.route('#/overview'); const count = h.calls.length;
  slow.resolve(json({ secret })); await tick();
  expect(h.main.textContent).toContain('Overview'); expect(h.main.textContent).not.toContain('AI access'); expect(h.main.textContent).not.toContain('New token');
  expect(elements(h.doc.body).filter((el) => el.value.includes(secret) || el.textContent.includes(secret))).toHaveLength(0);
  expect(h.field('status').textContent).not.toContain('Token created.'); expect(h.calls).toHaveLength(count);
});
it('drops a late skills list paint (M3)', async () => {
  const slow = deferred(); const h = harness((url) => url === '/api/admin/skills' ? slow.promise : json({}));
  const old = h.app.route('#/skills'); await h.app.route('#/overview'); slow.resolve(json({ items: [] })); await old;
  expect(h.main.textContent).toContain('Overview'); expect(h.main.textContent).not.toContain('No skills yet.');
});
it('preserves the newer secret cleanup when an older settings route finishes (M3)', async () => {
  const slow = deferred(); const secret = 'cue_codex_' + 'B'.repeat(43);
  const h = harness((url, init) => url === '/api/admin/settings' ? slow.promise : url === '/api/admin/tokens' ? json(init.method === 'POST' ? { secret } : { tokens: [] }) : json({}));
  const old = h.app.route('#/settings'); await h.app.route('#/ai-access'); h.change('token-label', 'Label'); h.click('Create token');
  await vi.waitFor(() => expect(h.field('new-token').value).toBe(secret)); const input = h.field('new-token');
  slow.resolve(json({ settings: {} })); await old; await h.app.route('#/overview');
  expect(input.value).toBe('');
  expect(elements(h.doc.body).filter((el) => el.value.includes(secret) || el.textContent.includes(secret))).toHaveLength(0);
});
it('does not navigate on a late skill import (M3)', async () => {
  const slow = deferred(); const h = harness((url) => url.endsWith('/import') ? slow.promise : json({ items: [] }));
  await h.app.route('#/skills'); h.change('skill-url', 'https://github.com/a/b'); h.click('Import');
  await h.app.route('#/overview'); const count = h.calls.length;
  slow.resolve(json({ skill: { id: skillId } })); await tick();
  expect(h.hashes).toEqual([]); expect(h.calls).toHaveLength(count); expect(h.main.textContent).toContain('Overview');
});

for (const action of ['token', 'template', 'import', 'transition', 'refresh', 'save']) it(`sends one ${action} request while pending (M4)`, async () => {
  const slow = deferred();
  const item = { id: action === 'refresh' ? templateId : skillId, rev: 1, status: 'draft', displayName: 'Old', nameEn: 'Old' };
  const h = harness((_url, init) => init.method === 'GET' ? json({ tokens: [], items: [], item }) : slow.promise);
  const route = action === 'token' ? '#/ai-access' : action === 'template' ? '#/templates' : action === 'import' ? '#/skills' : action === 'refresh' ? `#/templates/${templateId}` : `#/skills/${skillId}`;
  await h.app.route(route);
  if (action === 'token') h.change('token-label', 'Label');
  if (action === 'template') h.change('new-slug', 'valid-slug');
  if (action === 'import') h.change('skill-url', 'https://github.com/a/b');
  if (action === 'save') h.change('f-displayName', 'New');
  const button = action === 'token' ? 'Create token' : action === 'template' ? 'Create template' : action === 'import' ? 'Import' : action === 'transition' ? 'Send to review' : action === 'refresh' ? 'Refresh size' : 'Save';
  h.click(button);
  if (action === 'save') byTag(h.main, 'form')[0]!.dispatch('submit'); else h.click(button);
  try { expect(h.calls.filter((call) => call.init.method !== 'GET')).toHaveLength(1); }
  finally { slow.resolve(json({ item })); await tick(); }
});

for (const action of ['import', 'skill-delete', 'create', 'template-delete']) {
  const message = action === 'import' ? 'Imported. Check the fields marked Check it.' : action === 'create' ? 'Created.' : 'Deleted.';
  for (const stale of [false, true]) it(`carries ${action} message once and rejects stale navigation ${stale} (M3 message)`, async () => {
    const slow = deferred(); const skill = action === 'import' || action === 'skill-delete';
    const id = skill ? skillId : templateId; const item = { id, rev: 1, status: 'draft', displayName: 'Name', nameEn: 'Name' };
    const response = () => json({ item, skill: item });
    const h = harness((_url, init) => init.method === 'GET' ? json({ item, items: [] }) : stale ? slow.promise : response());
    await h.app.route(action === 'import' ? '#/skills' : action === 'create' ? '#/templates' : `#/${skill ? 'skills' : 'templates'}/${id}`);
    if (action === 'import') { h.change('skill-url', 'https://github.com/a/b'); h.click('Import'); }
    else if (action === 'create') { h.change('new-slug', 'valid-slug'); h.click('Create template'); }
    else { h.click('Delete'); h.click('Confirm delete'); }
    if (stale) {
      await h.app.route('#/overview'); slow.resolve(response()); await tick();
      expect(h.hashes).toEqual([]); expect(h.field('status').textContent).toBe('');
      expect(h.main.textContent).toContain('Overview');
    } else {
      await vi.waitFor(() => expect(h.field('status').textContent).toBe(message));
      expect(h.hashes).toHaveLength(1);
      await h.app.route('#/overview'); expect(h.field('status').textContent).toBe('');
      await h.app.route('#/overview'); expect(h.field('status').textContent).toBe('');
    }
  });
}

it('drops a late say from the previous screen (M3 message)', async () => {
  let finish!: (ok: boolean) => void;
  const copy = new Promise<boolean>((resolve) => { finish = resolve; });
  const h = harness((_url, init) => json(init.method === 'POST' ? { secret: 'cue_codex_' + 'C'.repeat(43) } : { tokens: [] }), () => copy);
  await h.app.route('#/ai-access'); h.change('token-label', 'Label'); h.click('Create token');
  await vi.waitFor(() => expect(h.field('new-token').value).not.toBe(''));
  h.click('Copy'); await h.app.route('#/overview'); finish(true); await tick();
  expect(h.field('status').textContent).toBe('');
});

it('keeps the edited skill input attached and focused (M5)', async () => {
  const h = harness(() => json({ item: { id: skillId, displayName: 'Old' } })); await h.app.route(`#/skills/${skillId}`);
  const input = h.field('f-displayName'); input.focus(); h.change('f-displayName', 'New');
  expect(h.doc.activeElement).toBe(input); expect(elements(h.main)).toContain(input);
});
it('updates the date hint without replacing the focused input (M5)', async () => {
  const h = harness(() => json({ item: { id: templateId, showFrom: '2026-12-09T10:00:00Z', hideAfter: '2026-12-09T09:00:00Z' } }));
  await h.app.route(`#/templates/${templateId}`); expect(h.main.textContent).toContain('Hide after must be later than Show from.');
  const input = h.field('f-hideAfter'); input.focus(); h.change('f-hideAfter', '2026-12-09T11:00:00Z');
  expect(h.doc.activeElement).toBe(input); expect(elements(h.main)).toContain(input);
  expect(h.main.textContent).not.toContain('Hide after must be later than Show from.');
});
it('keeps the chosen screenshot through a validation repaint (M5)', async () => {
  const item = { id: templateId, rev: 1, sortOrder: 3, nameEn: 'Name' };
  const h = harness(() => json({ item })); await h.app.route(`#/templates/${templateId}`);
  const blob = new Blob(['png'], { type: 'image/png' }); const input = h.field('file-desktop');
  Object.assign(input, { files: [blob] }); input.dispatch('change');
  h.change('f-sortOrder', ''); h.click('Save'); expect(h.field('e-sortOrder').textContent).toBe('Required.');
  h.click('Upload desktop'); await vi.waitFor(() => expect(h.calls.filter((call) => call.init.method === 'PUT')).toHaveLength(1));
  expect(h.calls.find((call) => call.init.method === 'PUT')?.init.body).toBe(blob);
});

it('uses only click for the native Open button (L1)', () => {
  const go = vi.fn(); const node = openButton('x', go);
  expect(node.attrs.on).toEqual({ click: go });
  const doc = new FakeDocument(); mount(doc, doc.body, node);
  const button = byTag(doc.body, 'button')[0]!;
  button.dispatch('keydown', { key: 'Enter' }); button.dispatch('keydown', { key: ' ' }); expect(go).not.toHaveBeenCalled();
  button.dispatch('click'); expect(go).toHaveBeenCalledTimes(1);
});

for (const kind of ['skill', 'template']) it(`keeps unsaved ${kind} edits after transition with the new rev (L2)`, async () => {
  const id = kind === 'skill' ? skillId : templateId; const key = kind === 'skill' ? 'displayName' : 'nameEn';
  const item = { id, rev: 1, status: 'draft', [key]: 'Old' };
  const h = harness((_url, init) => json({ item: init.method === 'POST' ? { ...item, rev: 2, status: 'pending_review' } : item }));
  await h.app.route(`#/${kind}s/${id}`); h.change(`f-${key}`, 'Unsaved'); h.click('Send to review');
  await vi.waitFor(() => expect(oneByText(h.main, 'Save', 'button').hasAttribute('disabled')).toBe(false));
  expect(h.field(`f-${key}`).value).toBe('Unsaved'); h.click('Save');
  await vi.waitFor(() => expect(h.calls.filter((call) => call.init.method === 'PATCH')).toHaveLength(1));
  expect(JSON.parse(String(h.calls.find((call) => call.init.method === 'PATCH')?.init.body))).toEqual({ rev: 2, fields: { [key]: 'Unsaved' } });
});

it('keeps English names out of the Arabic skill preview (L4)', async () => {
  const h = harness(() => json({ item: { id: skillId, displayName: 'EnglishOnly', descriptionAr: null } }));
  await h.app.route(`#/skills/${skillId}`);
  expect(h.field('arabic-preview').textContent).not.toContain('EnglishOnly');
  expect(h.field('arabic-preview').textContent).toContain('(empty)');
});

for (const kind of ['skill', 'template']) it(`focuses and cancels ${kind} Delete confirmation (L5)`, async () => {
  const id = kind === 'skill' ? skillId : templateId;
  const h = harness(() => json({ item: { id, rev: 1 } })); await h.app.route(`#/${kind}s/${id}`);
  h.click('Delete'); expect(h.doc.activeElement?.getAttribute('id')).toBe('confirm-delete');
  h.field('confirm-delete').dispatch('keydown', { key: 'Escape' });
  expect(h.doc.getElementById('confirm-delete')).toBeNull(); expect(h.doc.activeElement).toBe(h.field('editor-delete'));
  expect(h.calls.filter((call) => call.init.method !== 'GET')).toHaveLength(0);
});

it('shows no preview link for a null URL (L7)', async () => {
  const h = harness(() => json({ item: { id: templateId, previewUrl: null } })); await h.app.route(`#/templates/${templateId}`);
  expect(byTag(h.main, 'a').filter((el) => el.textContent === 'Open preview')).toHaveLength(0);
  expect(h.main.textContent).toContain('No preview link yet.');
});
