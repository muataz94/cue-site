import { expect, it, vi } from 'vitest';
import { parseGithubRepoUrl } from '../src/lib/cp/validate';
import { createApp } from '../worker/cp-ui/app.js';
import { validGithubRepoUrl } from '../worker/cp-ui/lib/fields.js';
import { FakeDocument, byAttr, byTag, oneByText } from './helpers/fake-dom';

const id = 'sk_00000000000000000000000001';
const skill = { id, status: 'pending_review', rev: 1, displayName: '<script>alert(1)</script>', repoOwner: 'owner', repoName: 'repo', descriptionEn: null, descriptionAr: null, category: 'other', tags: [], licenseSpdx: null, needsCheck: ['description_en'], factsStatus: 'pending', updatedAt: '2026-12-09T09:00:00Z' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function harness(reply: (url: string, init: RequestInit) => Response) {
  const doc = new FakeDocument();
  for (const name of ['nav', 'banner', 'status', 'main']) { const el = doc.createElement(name === 'main' ? 'main' : 'div'); el.setAttribute('id', name); doc.body.append(el); }
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const app = createApp({ doc, fetchFn: async (url, init) => { calls.push({ url, init }); return reply(url, init); }, timers: { set: (fn, ms) => setTimeout(fn, ms), clear: () => undefined }, now: () => 0 });
  const main = doc.getElementById('main'); if (main === null) throw new Error('main missing');
  return { doc, app, calls, main };
}

it('matches the server GitHub URL parser over good and hostile forms', () => {
  const urls = ['https://github.com/a/b', 'https://github.com/a/b.git', 'https://github.com/a/b/tree/main/x', 'http://github.com/a/b', 'https://github.com.evil/a/b', 'https://user@github.com/a/b', 'https://github.com/a/%2e%2e', 'https://gist.github.com/a/b', 'https://raw.githubusercontent.com/a/b/c', 'https://1.2.3.4/a/b', 'https://github.com/./x', 'https://github.com/a/b?x=1'];
  for (const url of urls) expect(validGithubRepoUrl(url), url).toBe(parseGithubRepoUrl(url) !== null);
});

it('lists skills, rejects a bad import and opens a successful import', async () => {
  const h = harness((url, init) => url.endsWith('/import') ? json({ skill }) : url.endsWith(`/${id}`) ? json({ item: skill }) : json({ items: [skill], nextCursor: null }));
  await h.app.route('#/skills');
  expect(h.calls[0]?.url).toBe('/api/admin/skills');
  expect(h.main.textContent).toContain('GitHub facts pending');
  expect(byTag(h.main, 'script')).toHaveLength(0);
  const input = byAttr(h.main, 'name', 'url')[0]; if (input === undefined) throw new Error('URL input missing');
  input.value = 'https://github.com.evil/a/b'; input.dispatch('change');
  oneByText(h.main, 'Import', 'button').dispatch('click');
  expect(h.calls).toHaveLength(1);
  expect(h.main.textContent).toContain('Not a GitHub repository link.');
  input.value = 'https://github.com/a/b'; input.dispatch('change');
  oneByText(h.main, 'Import', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.some((call) => call.url === '/api/admin/skills/import')).toBe(true));
  expect(JSON.parse(String(h.calls.find((call) => call.url === '/api/admin/skills/import')?.init.body))).toEqual({ url: 'https://github.com/a/b' });
  await vi.waitFor(() => expect(h.main.textContent).toContain('Check it'));
  expect(h.doc.getElementById('status')?.textContent).toContain('Imported. Check the fields marked Check it.');
});

it('edits only owner fields and maps server field errors', async () => {
  const h = harness((_url, init) => init.method === 'PATCH' ? json({ error: { code: 'validation_failed', fields: { displayName: 'required' } } }, 400) : json({ item: skill }));
  await h.app.route(`#/skills/${id}`);
  expect(h.calls[0]?.url).toBe(`/api/admin/skills/${id}`);
  expect(byAttr(h.main, 'name', 'repoOwner')).toHaveLength(0);
  expect(byAttr(h.main, 'name', 'status')).toHaveLength(0);
  const input = byAttr(h.main, 'name', 'displayName')[0]; if (input === undefined) throw new Error('name input missing');
  input.value = 'New name'; input.dispatch('change');
  oneByText(h.main, 'Save', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.at(-1)?.init.method).toBe('PATCH'));
  expect(JSON.parse(String(h.calls.at(-1)?.init.body))).toEqual({ rev: 1, fields: { displayName: 'New name' } });
  await vi.waitFor(() => expect(byAttr(h.main, 'id', 'e-displayName')[0]?.textContent).toBe('Required.'));
  expect(h.doc.activeElement?.getAttribute('id')).toBe('f-displayName');
});

it('shows empty state and licence approval control', async () => {
  const empty = harness(() => json({ items: [], nextCursor: null }));
  await empty.app.route('#/skills');
  expect(empty.main.textContent).toContain('No skills yet. Import one from a GitHub link above.');
  const h = harness(() => json({ item: skill }));
  await h.app.route(`#/skills/${id}`);
  expect(h.main.textContent).toContain('Approve without a licence');
  expect(h.main.textContent).toContain('Write it');
});

it('opens a skill row from a focusable button that sets the hash on click, Enter and Space', async () => {
  const odd = 'sk_01HZX9ABCDEFGHJKMNPQRSTVWX';
  const doc = new FakeDocument();
  for (const name of ['nav', 'banner', 'status', 'main']) { const el = doc.createElement(name === 'main' ? 'main' : 'div'); el.setAttribute('id', name); doc.body.append(el); }
  const hashes: string[] = [];
  const urls: string[] = [];
  const app = createApp({ doc, fetchFn: async (url) => { urls.push(url); return url.endsWith(odd) ? json({ item: { ...skill, id: odd } }) : json({ items: [{ ...skill, id: odd }], nextCursor: null }); }, timers: { set: (fn, ms) => setTimeout(fn, ms), clear: () => undefined }, now: () => 0, setHash: (hash: string) => { hashes.push(hash); } });
  const main = doc.getElementById('main'); if (main === null) throw new Error('main missing');
  await app.route('#/skills');
  const open = byTag(main, 'button').filter((el) => (el.textContent).startsWith('Open '));
  expect(open).toHaveLength(1);
  expect(open[0]?.textContent).toBe('Open <script>alert(1)</script>');
  expect(open[0]?.getAttribute('type')).toBe('button');
  expect(open[0]?.hasAttribute('href')).toBe(false);
  expect(open[0]?.hasAttribute('disabled')).toBe(false);
  expect(open[0]?.getAttribute('tabindex')).toBeNull();
  expect(byAttr(main, 'href').filter((el) => (el.getAttribute('href') ?? '').includes(odd))).toHaveLength(0);
  open[0]?.dispatch('click');
  await vi.waitFor(() => expect(urls.at(-1)).toBe(`/api/admin/skills/${odd}`));
  expect(hashes).toEqual([`#/skills/${odd}`]);
  await app.route('#/skills');
  byTag(main, 'button').find((el) => el.textContent.startsWith('Open '))?.dispatch('keydown', { key: 'Enter' });
  await vi.waitFor(() => expect(hashes).toHaveLength(2));
  await app.route('#/skills');
  byTag(main, 'button').find((el) => el.textContent.startsWith('Open '))?.dispatch('keydown', { key: ' ' });
  await vi.waitFor(() => expect(hashes).toHaveLength(3));
  expect(hashes.every((hash) => hash === `#/skills/${odd}`)).toBe(true);
});

it('deletes a skill only after Confirm delete, with the current rev', async () => {
  const h = harness((url, init) => init.method === 'DELETE' ? json({ item: { ...skill, rev: 2 } }) : url.endsWith(`/${id}`) ? json({ item: skill }) : json({ items: [], nextCursor: null }));
  await h.app.route(`#/skills/${id}`);
  oneByText(h.main, 'Delete', 'button').dispatch('click');
  await Promise.resolve();
  expect(h.calls).toHaveLength(1);
  oneByText(h.main, 'Confirm delete', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.some((call) => call.init.method === 'DELETE')).toBe(true));
  const remove = h.calls.find((call) => call.init.method === 'DELETE');
  expect(remove?.url).toBe(`/api/admin/skills/${id}`);
  expect(JSON.parse(String(remove?.init.body))).toEqual({ rev: 1 });
});

it('sends approveAnyway only when ticked and only with to approved', async () => {
  const h = harness((_url, init) => init.method === 'POST'
    ? JSON.parse(String(init.body)).approveAnyway === true ? json({ item: { ...skill, status: 'approved', rev: 2 } }) : json({ error: { code: 'validation_failed', fields: { approveAnyway: 'required' } } }, 400)
    : json({ item: skill }));
  await h.app.route(`#/skills/${id}`);
  const posts = () => h.calls.filter((call) => call.init.method === 'POST').map((call) => JSON.parse(String(call.init.body)));
  oneByText(h.main, 'Approve', 'button').dispatch('click');
  await vi.waitFor(() => expect(byAttr(h.main, 'id', 'e-approveAnyway')[0]?.textContent).toBe('Required.'));
  expect(posts()).toEqual([{ to: 'approved', rev: 1 }]);
  oneByText(h.main, 'Back to draft', 'button').dispatch('click');
  await vi.waitFor(() => expect(posts()).toHaveLength(2));
  expect(posts()[1]).toEqual({ to: 'draft', rev: 1 });
  await vi.waitFor(() => expect(oneByText(h.main, 'Approve', 'button').hasAttribute('disabled')).toBe(false));
  const tick = byAttr(h.main, 'name', 'approveAnyway')[0]; if (tick === undefined) throw new Error('tick missing');
  tick.checked = true; tick.dispatch('change');
  oneByText(h.main, 'Approve', 'button').dispatch('click');
  await vi.waitFor(() => expect(posts()).toHaveLength(3));
  expect(posts()[2]).toEqual({ to: 'approved', rev: 1, approveAnyway: true });
});

it('blocks a cleared required name and focuses the error (M1)', async () => {
  const h = harness(() => json({ item: { id, rev: 1, displayName: 'Name', category: 'other', slug: 'name', kind: 'own' } }));
  await h.app.route(`#/skills/${id}`);
  const input = h.doc.getElementById('f-displayName'); if (input === null) throw new Error('name input missing');
  input.value = ''; input.dispatch('change'); oneByText(h.main, 'Save', 'button').dispatch('click');
  expect(h.doc.getElementById('e-displayName')?.textContent).toBe('Required.');
  expect(h.calls.filter((call) => call.init.method === 'PATCH')).toHaveLength(0);
  expect(h.doc.activeElement).toBe(h.doc.getElementById('f-displayName'));
});
