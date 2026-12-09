import { readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { changedFields, descriptors, tagsFromText, tagsToText } from '../worker/cp-ui/lib/fields.js';
import { renderEditor } from '../worker/cp-ui/lib/editor.js';
import { formatBaghdad } from '../worker/cp-ui/lib/format.js';
import { h, mount } from '../worker/cp-ui/lib/dom.js';
import { FakeDocument, byAttr, byTag, oneByText } from './helpers/fake-dom';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const source = readFileSync(new URL('../worker/src/routes/admin-items.ts', import.meta.url), 'utf8');
const keys = (kind: string) => {
  const block = source.split(`  ${kind}: [`)[1]?.split(']')[0] ?? '';
  return [...block.matchAll(/'([A-Za-z]+)'/g)].map((match) => match[1]);
};

it('uses exactly the owner edit keys, with RTL on each Arabic field', () => {
  for (const kind of ['prompt', 'skill', 'template']) {
    const found = descriptors(kind);
    expect(found.map((field) => field.key)).toEqual(keys(kind));
    expect(found.filter((field) => field.ar === true).map((field) => field.key)).toEqual(keys(kind).filter((key) => key.endsWith('Ar')));
  }
});

it('sends only changed values and parses tags as text', () => {
  expect(changedFields({ nameEn: 'Old', tags: ['a'], status: 'draft' }, { nameEn: 'New', tags: ['a'], status: 'approved' }, ['nameEn', 'tags'])).toEqual({ nameEn: 'New' });
  expect(changedFields({ nameEn: 'Old' }, { nameEn: '' }, ['nameEn'])).toEqual({ nameEn: '' });
  expect(tagsFromText(' a, b\n\nc ')).toEqual(['a', 'b', 'c']);
  expect(tagsToText(['a', 'b'])).toBe('a, b');
});

it('formats Baghdad time across midnight and ignores invalid input', () => {
  expect(formatBaghdad('2026-12-31T22:30:00Z')).toBe('2027-01-01 01:30 (UTC+3)');
  expect(formatBaghdad('')).toBe('');
  expect(formatBaghdad('x')).toBe('');
});

it('renders editor labels, Arabic direction and hostile content as text', () => {
  const doc = new FakeDocument();
  const item = { id: 'tp_00000000000000000000000001', status: 'draft', rev: 1, nameAr: '<img src=x onerror=alert(1)>', descAr: '<script>alert(1)</script>' };
  mount(doc, doc.body, renderEditor({ kind: 'template', item, draft: item, errors: {}, busy: false }, { change: () => undefined, save: () => undefined, transition: () => undefined, delete: () => undefined }));
  expect(byTag(doc.body, 'img')).toEqual([]);
  expect(byTag(doc.body, 'script')).toEqual([]);
  expect(doc.body.textContent).toContain('<img src=x onerror=alert(1)>');
  for (const input of [...byTag(doc.body, 'input'), ...byTag(doc.body, 'textarea'), ...byTag(doc.body, 'select')]) {
    const id = input.getAttribute('id');
    if (id !== null) expect(byAttr(doc.body, 'for', id)).toHaveLength(1);
    if (input.getAttribute('name')?.endsWith('Ar')) { expect(input.getAttribute('dir')).toBe('rtl'); expect(input.getAttribute('lang')).toBe('ar'); }
  }
});

it('adds the editor routes to the shell navigation in order', async () => {
  const doc = new FakeDocument();
  for (const id of ['nav', 'banner', 'status', 'main']) { const el = doc.createElement(id === 'main' ? 'main' : 'div'); el.setAttribute('id', id); doc.body.append(el); }
  const app = createApp({ doc, fetchFn: async () => new Response('{}', { status: 200 }), timers: { set: () => 1, clear: () => undefined }, now: () => 0 });
  await app.start('#/overview');
  const nav = doc.getElementById('nav');
  if (nav === null) throw new Error('missing nav');
  expect(byTag(nav, 'a').map((link) => link.getAttribute('href'))).toEqual(['#/overview', '#/review', '#/prompts', '#/skills', '#/templates', '#/sync', '#/ai-access', '#/settings', '#/audit', '/cdn-cgi/access/logout']);
});

it('links required errors and offers only the current status transitions', () => {
  const doc = new FakeDocument();
  const item = { id: 'tp_00000000000000000000000001', status: 'draft', rev: 2, slug: '' };
  mount(doc, doc.body, renderEditor({ kind: 'template', item, draft: item, errors: { slug: 'Required.' }, busy: false }, { change: () => undefined, save: () => undefined, transition: () => undefined, delete: () => undefined }));
  expect(byAttr(doc.body, 'id', 'f-slug')[0]?.getAttribute('aria-describedby')).toBe('e-slug');
  expect(byAttr(doc.body, 'id', 'e-slug')[0]?.textContent).toBe('Required.');
  expect(oneByText(doc.body, 'Send to review', 'button')).toBeDefined();
  expect(byTag(doc.body, 'button').map((button) => button.textContent)).not.toContain('Approve');
  expect(oneByText(doc.body, 'Delete', 'button')).toBeDefined();
});

it('shows a separate read-only facts list and the Baghdad schedule hints', () => {
  const doc = new FakeDocument();
  const item = { id: 'tp_00000000000000000000000001', status: 'approved', rev: 2, repoOwner: 'owner', showFrom: '2026-12-31T22:30:00Z', hideAfter: '2026-12-31T22:00:00Z' };
  mount(doc, doc.body, renderEditor({ kind: 'template', item, draft: item, errors: {}, busy: false }, { change: () => undefined, save: () => undefined, transition: () => undefined, delete: () => undefined }));
  expect(doc.body.textContent).toContain('Read only');
  expect(doc.body.textContent).toContain('Baghdad time: 2027-01-01 01:30 (UTC+3)');
  expect(doc.body.textContent).toContain('Hide after must be later than Show from.');
  expect(oneByText(doc.body, 'Hide', 'button')).toBeDefined();
});
