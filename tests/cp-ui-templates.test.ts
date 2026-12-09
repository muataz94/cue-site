import { beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { descriptors } from '../worker/cp-ui/lib/fields.js';
import { FakeDocument, byAttr, byTag, byText, elements, oneByText } from './helpers/fake-dom';

beforeAll(() => { vi.stubGlobal('fetch', () => Promise.reject(new Error('network is not allowed in unit tests'))); });

const id = 'tp_00000000000000000000000001';
const NOW = Date.parse('2026-12-09T12:00:00Z');
const template = {
  id, slug: 't-one', kind: 'own', status: 'draft', rev: 3, nameEn: '<img src=x onerror=alert(1)>', nameAr: 'مرحبا‮',
  descEn: '<script>alert(1)</script>', descAr: null, category: 'landing', tags: ['a', 'b'], previewUrl: 'javascript:alert(1)', downloadUrl: null,
  downloadBytes: null, licenseSpdx: null, placeTemplatesPage: false, placeHome: false, placeCategory: false, placeSearch: false, language: 'en_ar',
  showFrom: '2026-12-31T22:30:00Z', hideAfter: '2026-12-30T00:00:00Z', pinned: false, sortOrder: 0, needsCheck: [], updatedAt: '2026-12-09T09:00:00Z',
};
const detail = (item: Record<string, unknown> = template) => ({ item, media: { desktop: null, phone: null }, live: { missing: ['descAr', 'media.desktop', 'placements'] } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function harness(reply: (url: string, init: RequestInit) => Response) {
  const doc = new FakeDocument();
  for (const name of ['nav', 'banner', 'status', 'main']) { const el = doc.createElement(name === 'main' ? 'main' : 'div'); el.setAttribute('id', name); doc.body.append(el); }
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const pending: Array<() => void> = [];
  const app = createApp({ doc, fetchFn: async (url, init) => { calls.push({ url, init }); return reply(url, init); }, timers: { set: (fn) => { pending.push(fn); return pending.length; }, clear: () => undefined }, now: () => NOW });
  const main = doc.getElementById('main'); if (main === null) throw new Error('main missing');
  return { doc, app, calls, main, pending };
}
const body = (init: RequestInit | undefined): unknown => JSON.parse(String(init?.body));
const input = (root: ReturnType<typeof harness>['main'], key: string) => { const el = byAttr(root, 'id', `f-${key}`)[0]; if (el === undefined) throw new Error(`f-${key} missing`); return el; };

it('lists templates with schedule labels and shows the empty state', async () => {
  const items = [
    { ...template, status: 'approved', nameEn: null, showFrom: '2026-12-31T09:00:00Z', hideAfter: null },
    { ...template, id: 'tp_00000000000000000000000002', slug: 't-two', status: 'published', nameEn: 'Two', showFrom: null, hideAfter: '2026-12-01T00:00:00Z' },
  ];
  const h = harness(() => json({ items, nextCursor: null }));
  await h.app.route('#/templates');
  expect(h.calls.map((call) => call.url)).toEqual(['/api/admin/templates']);
  expect(byTag(h.main, 'h1')[0]?.textContent).toBe('Templates');
  expect(h.main.textContent).toContain('t-one');
  expect(h.main.textContent).toContain('Scheduled for 2026-12-31 09:00 UTC');
  expect(h.main.textContent).toContain('Ended 2026-12-01 00:00 UTC');
  expect(oneByText(h.main, 'Open t-one', 'button').hasAttribute('href')).toBe(false);
  const empty = harness(() => json({ items: [], nextCursor: null }));
  await empty.app.route('#/templates');
  expect(empty.main.textContent).toContain('No templates yet. Create one above.');
});

it('creates a template with slug, kind and category only and opens it', async () => {
  const h = harness((url, init) => init.method === 'POST' ? json({ item: template }, 201) : url.endsWith(id) ? json(detail()) : json({ items: [], nextCursor: null }));
  await h.app.route('#/templates');
  const slug = byAttr(h.main, 'name', 'slug')[0]; if (slug === undefined) throw new Error('slug missing');
  slug.value = 'Bad Slug'; slug.dispatch('change');
  oneByText(h.main, 'Create template', 'button').dispatch('click');
  expect(h.calls).toHaveLength(1);
  expect(h.main.textContent).toContain('Use lowercase letters, digits and hyphens.');
  slug.value = 't-one'; slug.dispatch('change');
  const kind = byAttr(h.main, 'name', 'kind')[0]; if (kind === undefined) throw new Error('kind missing');
  kind.value = 'curated'; kind.dispatch('change');
  const category = byAttr(h.main, 'name', 'category')[0]; if (category === undefined) throw new Error('category missing');
  category.value = 'blog'; category.dispatch('change');
  oneByText(h.main, 'Create template', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.some((call) => call.url === `/api/admin/templates/${id}`)).toBe(true));
  const create = h.calls.find((call) => call.init.method === 'POST');
  expect(create?.url).toBe('/api/admin/templates');
  expect(body(create?.init)).toEqual({ slug: 't-one', kind: 'curated', category: 'blog' });
});

it('renders exactly the template allowlist with RTL Arabic fields, option labels and hostile text as text', async () => {
  const h = harness(() => json(detail()));
  await h.app.route(`#/templates/${id}`);
  const keys = elements(h.main).map((el) => el.getAttribute('id') ?? '').filter((value) => value.startsWith('f-')).map((value) => value.slice(2)).sort();
  expect(keys).toEqual(descriptors('template').map((field) => field.key).sort());
  for (const key of ['nameAr', 'descAr']) { expect(input(h.main, key).getAttribute('dir')).toBe('rtl'); expect(input(h.main, key).getAttribute('lang')).toBe('ar'); }
  expect(input(h.main, 'descEn').tagName).toBe('textarea');
  expect(input(h.main, 'descEn').getAttribute('rows')).toBe('3');
  expect(byTag(input(h.main, 'language'), 'option').map((option) => option.textContent)).toEqual(['English and Arabic', 'English only', 'Arabic only']);
  expect(byTag(input(h.main, 'licenseSpdx'), 'option')[0]?.textContent).toBe('(none)');
  expect(h.main.textContent).toContain('Up to 8 tags: lowercase letters, digits and hyphens.');
  expect(byTag(h.main, 'img')).toHaveLength(0);
  expect(byTag(h.main, 'script')).toHaveLength(0);
  expect(h.main.textContent).toContain('<img src=x onerror=alert(1)>');
  const preview = oneByText(h.main, 'Open preview', 'a');
  expect(preview.getAttribute('href')).toBeNull();
  expect(elements(h.main).some((el) => (el.getAttribute('href') ?? '').toLowerCase().startsWith('javascript'))).toBe(false);
  const arabic = byAttr(h.main, 'dir', 'rtl').filter((el) => el.tagName === 'section');
  expect(arabic).toHaveLength(1);
  expect(arabic[0]?.textContent).toContain('Arabic preview');
});

it('links a safe preview URL in a new tab without framing it', async () => {
  const h = harness(() => json(detail({ ...template, previewUrl: 'https://example.com/demo' })));
  await h.app.route(`#/templates/${id}`);
  const preview = oneByText(h.main, 'Open preview', 'a');
  expect(preview.getAttribute('href')).toBe('https://example.com/demo');
  expect(preview.getAttribute('rel')).toBe('noopener noreferrer');
  expect(preview.getAttribute('target')).toBe('_blank');
  expect(h.calls).toHaveLength(1);
});

it('saves tags as an array with rev, keeps the placement hint advisory and shows the time hints', async () => {
  const h = harness((_url, init) => init.method === 'PATCH' ? json({ item: { ...template, rev: 4, tags: ['x', 'y'] } }) : json(detail()));
  await h.app.route(`#/templates/${id}`);
  expect(h.main.textContent).toContain('Choose at least one.');
  expect(h.main.textContent).toContain('Baghdad time: 2027-01-01 01:30 (UTC+3)');
  expect(h.main.textContent).toContain('Hide after must be later than Show from.');
  const tags = input(h.main, 'tags');
  tags.value = 'x, y'; tags.dispatch('change');
  oneByText(h.main, 'Save', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.at(-1)?.init.method).toBe('PATCH'));
  expect(h.calls.at(-1)?.url).toBe(`/api/admin/templates/${id}`);
  expect(body(h.calls.at(-1)?.init)).toEqual({ rev: 3, fields: { tags: ['x', 'y'] } });
  await vi.waitFor(() => expect(h.doc.getElementById('status')?.textContent).toBe('Saved.'));
});

it('shows the Live guard from GET and from a failed Approve', async () => {
  const pending = { ...template, status: 'pending_review' };
  const h = harness((_url, init) => init.method === 'POST' ? json({ error: { code: 'validation_failed', fields: { previewUrl: 'required', downloadUrl: 'required' } } }, 400) : json(detail(pending)));
  await h.app.route(`#/templates/${id}`);
  const guard = () => byText(h.main, 'Missing for Live:')[0]?.parent ?? null;
  expect(guard()?.textContent).toContain('Description (Arabic)');
  expect(guard()?.textContent).toContain('Desktop screenshot');
  expect(guard()?.textContent).toContain('Placements');
  oneByText(h.main, 'Approve', 'button').dispatch('click');
  await vi.waitFor(() => expect(guard()?.textContent).toContain('Preview URL'));
  expect(guard()?.textContent).toContain('Download URL');
  expect(body(h.calls.at(-1)?.init)).toEqual({ to: 'approved', rev: 3 });
});

it('hides the Live guard when nothing is missing', async () => {
  const h = harness(() => json({ ...detail(), live: { missing: [] } }));
  await h.app.route(`#/templates/${id}`);
  expect(byText(h.main, 'Missing for Live:')).toHaveLength(0);
});

it('deletes only after the confirm press with the current rev', async () => {
  const h = harness((url, init) => init.method === 'DELETE' ? json({ item: { ...template, rev: 4 } }) : url.endsWith(id) ? json(detail()) : json({ items: [], nextCursor: null }));
  await h.app.route(`#/templates/${id}`);
  oneByText(h.main, 'Delete', 'button').dispatch('click');
  expect(h.calls).toHaveLength(1);
  oneByText(h.main, 'Confirm delete', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.some((call) => call.init.method === 'DELETE')).toBe(true));
  const remove = h.calls.find((call) => call.init.method === 'DELETE');
  expect(remove?.url).toBe(`/api/admin/templates/${id}`);
  expect(body(remove?.init)).toEqual({ rev: 3 });
  await vi.waitFor(() => expect(h.doc.getElementById('status')?.textContent).toBe('Deleted.'));
});

it('opens a template row from a focusable button that sets the hash on click, Enter and Space', async () => {
  const odd = 'tp_01HZX9ABCDEFGHJKMNPQRSTVWX';
  const doc = new FakeDocument();
  for (const name of ['nav', 'banner', 'status', 'main']) { const el = doc.createElement(name === 'main' ? 'main' : 'div'); el.setAttribute('id', name); doc.body.append(el); }
  const hashes: string[] = [];
  const urls: string[] = [];
  const app = createApp({ doc, fetchFn: async (url) => { urls.push(url); return url.endsWith(odd) ? json(detail({ ...template, id: odd })) : json({ items: [{ ...template, id: odd, nameEn: 'Odd' }], nextCursor: null }); }, timers: { set: () => 1, clear: () => undefined }, now: () => NOW, setHash: (hash: string) => { hashes.push(hash); } });
  const main = doc.getElementById('main'); if (main === null) throw new Error('main missing');
  await app.route('#/templates');
  const open = oneByText(main, 'Open Odd', 'button');
  expect(open.getAttribute('type')).toBe('button');
  expect(open.hasAttribute('href')).toBe(false);
  expect(open.getAttribute('tabindex')).toBeNull();
  expect(byAttr(main, 'href').filter((el) => (el.getAttribute('href') ?? '').includes(odd))).toHaveLength(0);
  open.dispatch('click');
  await vi.waitFor(() => expect(urls.at(-1)).toBe(`/api/admin/templates/${odd}`));
  await app.route('#/templates');
  oneByText(main, 'Open Odd', 'button').dispatch('keydown', { key: 'Enter' });
  await vi.waitFor(() => expect(hashes).toHaveLength(2));
  await app.route('#/templates');
  oneByText(main, 'Open Odd', 'button').dispatch('keydown', { key: ' ' });
  await vi.waitFor(() => expect(hashes).toHaveLength(3));
  expect(hashes.every((hash) => hash === `#/templates/${odd}`)).toBe(true);
});
