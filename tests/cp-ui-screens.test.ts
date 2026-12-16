import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { renderAudit } from '../worker/cp-ui/audit.js';
import { renderOverview, parseOverview } from '../worker/cp-ui/overview.js';
import { parseReview, renderReview, showReview } from '../worker/cp-ui/review.js';
import { mount } from '../worker/cp-ui/lib/dom.js';
import { renderBanner } from '../worker/cp-ui/lib/errors.js';
import { AUTO_PUBLISH_WARNING, renderSync } from '../worker/cp-ui/sync.js';
import { FakeDocument, byAttr, byTag, byText, elements, oneByText, type FakeElement } from './helpers/fake-dom';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const SCRIPT_TAG = /<script\b[^>]*>/gi;

type Call = { method: string; url: string; body: unknown };
type Handler = (body: unknown) => Response | Promise<Response>;
const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
const flush = async () => { for (let index = 0; index < 8; index += 1) await new Promise((resolve) => setImmediate(resolve)); };

function harness(routes: Record<string, Handler | Handler[]>) {
  const doc = new FakeDocument();
  for (const [tag, id] of [['nav', 'nav'], ['div', 'banner'], ['div', 'status'], ['main', 'main']]) {
    const el = doc.createElement(tag ?? 'div');
    el.setAttribute('id', id ?? '');
    doc.body.append(el);
  }
  const calls: Call[] = [];
  const fetchFn = async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, url, body });
    const route = routes[`${method} ${url}`];
    const handler = Array.isArray(route) ? route.shift() : route;
    return handler === undefined ? json(404, { error: { code: 'not_found', message: 'x' } }) : handler(body);
  };
  const pending = new Map<number, ReturnType<typeof setTimeout>>();
  let seq = 0;
  const timers = {
    set: (fn: () => void, ms: number) => { seq += 1; pending.set(seq, setTimeout(fn, ms)); return seq; },
    clear: (handle: unknown) => { if (typeof handle === 'number') { clearTimeout(pending.get(handle)); pending.delete(handle); } },
  };
  const app = createApp({ doc, fetchFn, timers, now: () => Date.parse('2026-12-07T12:00:00Z') });
  const region = (id: string): FakeElement => {
    const el = doc.getElementById(id);
    if (el === null) throw new Error(`missing ${id}`);
    return el;
  };
  return { doc, app, calls, main: region('main'), banner: region('banner'), status: region('status'), nav: region('nav') };
}

const skillA = { kind: 'skill', id: 'sk_00000000000000000000000001', status: 'pending_review', rev: 1, updatedAt: '2026-12-07T10:00:00Z', summary: 'Skill A' };
const templateB = { kind: 'template', id: 'tp_00000000000000000000000002', status: 'pending_review', rev: 3, updatedAt: '2026-12-07T11:00:00Z', summary: 'Template B' };
const proposal = (extra: Record<string, unknown> = {}) => ({
  id: 'pr_00000000000000000000000003', kind: 'template', action: 'update', targetId: templateB.id, baseRev: 3, createdAt: '2026-12-07T09:00:00Z',
  diff: [{ field: 'nameEn', current: 'Old', proposed: 'New' }], reason: null, tokenId: 'tk_1', tokenLabel: 'Laptop', tokenTool: 'codex',
  tokenActive: true, tokenExpiresAt: '2027-03-01T00:00:00Z', ...extra,
});
const reviewBody = (extra: Record<string, unknown> = {}) => ({ entities: [skillA, templateB], changedSinceApproval: [], proposals: [proposal()], proposalsTruncated: false, ...extra });
const badgeLink = (nav: FakeElement) => byAttr(nav, 'href', '#/review')[0];

describe('Review queue', () => {
  it('shows the badge count with its accessible name and approves a card: exact body, card gone, badge N-1, focus next', async () => {
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      [`POST /api/admin/skills/${skillA.id}/transition`]: () => json(200, { item: {} }),
    });
    await h.app.start('#/review');
    expect(badgeLink(h.nav)?.getAttribute('aria-label')).toBe('Review, 3 waiting');
    expect(h.doc.activeElement?.getAttribute('id')).toBe('screen-title');
    oneByText(h.main, 'Approve', 'button').dispatch('click');
    await flush();
    expect(h.calls.at(-1)).toEqual({ method: 'POST', url: `/api/admin/skills/${skillA.id}/transition`, body: { to: 'approved', rev: 1 } });
    expect(byText(h.main, `skill: ${skillA.summary}`)).toEqual([]);
    expect(badgeLink(h.nav)?.getAttribute('aria-label')).toBe('Review, 2 waiting');
    expect(h.doc.activeElement?.getAttribute('id')).toBe(`card-${templateB.id}`);
    expect(h.status.textContent).toBe('Approved.');
  });

  it('shows the empty state and focuses it after the last decision', async () => {
    const h = harness({
      'GET /api/admin/review': () => json(200, { entities: [skillA], changedSinceApproval: [], proposals: [], proposalsTruncated: false }),
      [`POST /api/admin/skills/${skillA.id}/transition`]: () => json(200, { item: {} }),
    });
    await h.app.start('#/review');
    expect(byText(h.main, 'No AI proposals waiting.')).toHaveLength(1);
    oneByText(h.main, 'Approve', 'button').dispatch('click');
    await flush();
    expect(h.doc.activeElement?.textContent).toBe('Nothing waiting for review.');
    expect(byAttr(h.main, 'href', '#/sync')[0]?.textContent).toBe('Run YouTube sync');
    expect(badgeLink(h.nav)?.getAttribute('aria-label')).toBe('Review, 0 waiting');
  });

  it('shows the 200 notice and an N+ badge when proposals are truncated', async () => {
    const h = harness({ 'GET /api/admin/review': () => json(200, reviewBody({ proposalsTruncated: true })) });
    await h.app.start('#/review');
    expect(byText(h.main, 'Showing the oldest 200 AI proposals. Decide these to see the rest.')).toHaveLength(1);
    expect(badgeLink(h.nav)?.getAttribute('aria-label')).toBe('Review, 3+ waiting');
  });

  it('keeps the card and shows the conflict banner with Reload on a 409', async () => {
    const h = harness({
      'GET /api/admin/review': [() => json(200, reviewBody()), () => json(200, reviewBody())],
      [`POST /api/admin/skills/${skillA.id}/transition`]: () => json(409, { error: { code: 'conflict', message: 'SENTINEL-MSG', current_rev: 2 } }),
    });
    await h.app.start('#/review');
    oneByText(h.main, 'Approve', 'button').dispatch('click');
    await flush();
    expect(h.banner.textContent).toContain('This item changed elsewhere. Reload to see the latest version.');
    expect(h.banner.textContent).not.toContain('SENTINEL-MSG');
    expect(byText(h.main, `skill: ${skillA.summary}`)).toHaveLength(1);
    oneByText(h.banner, 'Reload', 'button').dispatch('click');
    await flush();
    expect(h.calls.filter((call) => call.url === '/api/admin/review')).toHaveLength(2);
    expect(h.banner.textContent).toBe('');
  });

  it('renders proposal provenance, a revoked token, hostile diff values as text and AR values right to left', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    const h = harness({ 'GET /api/admin/review': () => json(200, reviewBody({ proposals: [proposal({ tokenActive: false, reason: '<script>x</script>', diff: [{ field: 'nameEn', current: hostile, proposed: { x: hostile } }, { field: 'nameAr', current: null, proposed: '\u0627\u0633\u0645' }] })] })) });
    await h.app.start('#/review');
    expect(byText(h.main, 'Token revoked or disabled')).toHaveLength(1);
    expect(byText(h.main, 'Reason: <script>x</script>')).toHaveLength(1);
    expect(byTag(h.main, 'img')).toEqual([]);
    expect(byTag(h.main, 'script')).toEqual([]);
    expect(byText(h.main, hostile)[0]?.tagName).toBe('td');
    const ar = oneByText(h.main, '\u0627\u0633\u0645', 'td');
    expect([ar.getAttribute('dir'), ar.getAttribute('lang')]).toEqual(['rtl', 'ar']);
    expect(oneByText(h.main, '(empty)', 'td').getAttribute('dir')).toBe('rtl');
    expect(byText(h.main, 'Token: Laptop (codex), expires 2027-03-01 00:00 UTC')).toHaveLength(1);
  });

  it('fetches details once on demand and shows Check it, Write it and the RTL preview', async () => {
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      [`GET /api/admin/skills/${skillA.id}`]: () => json(200, { item: { ...skillA, needsCheck: ['category'], descriptionEn: 'Text', descriptionAr: null, displayNameAr: '\u0646\u0635', licenseSpdx: 'MIT' } }),
    });
    await h.app.start('#/review');
    const before = h.calls.length;
    oneByText(h.main, 'Show details', 'button').dispatch('click');
    await flush();
    expect(h.calls.slice(before)).toEqual([{ method: 'GET', url: `/api/admin/skills/${skillA.id}`, body: undefined }]);
    expect(byText(h.main, 'Check it')).toHaveLength(1);
    expect(byText(h.main, 'Write it')).toHaveLength(1);
    expect(byText(h.main, 'descriptionAr Write it').filter((el) => el.tagName === 'li')).toHaveLength(1);
    const preview = byAttr(h.main, 'dir', 'rtl').find((el) => el.tagName === 'div');
    expect(preview?.getAttribute('lang')).toBe('ar');
    expect(preview?.textContent).toBe('\u0646\u0635');
    expect(byTag(h.main, 'input').filter((el) => el.getAttribute('type') === 'checkbox')).toEqual([]);
  });

  it('sends approveAnyway only when ticked and only on approve, and reveals the box on approveAnyway required', async () => {
    const posts: unknown[] = [];
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody({ proposals: [] })),
      [`POST /api/admin/skills/${skillA.id}/transition`]: [
        (body) => { posts.push(body); return json(400, { error: { code: 'validation_failed', message: 'm', fields: { approveAnyway: 'required' } } }); },
        (body) => { posts.push(body); return json(200, { item: {} }); },
      ],
    });
    await h.app.start('#/review');
    oneByText(h.main, 'Approve', 'button').dispatch('click');
    await flush();
    const box = h.doc.getElementById(`licence-${skillA.id}`);
    expect(box?.getAttribute('aria-describedby')).toBe(`licence-error-${skillA.id}`);
    expect(h.doc.getElementById(`licence-error-${skillA.id}`)?.textContent).toBe('Required.');
    if (box === null) throw new Error('no box');
    box.checked = true;
    box.dispatch('change');
    byText(h.main, 'Approve').filter((el) => el.tagName === 'button')[0]?.dispatch('click');
    await flush();
    expect(posts).toEqual([{ to: 'approved', rev: 1 }, { to: 'approved', rev: 1, approveAnyway: true }]);
  });

  it('rejects only after the 4 s confirm, never with approveAnyway, and sends a proposal note', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody({ entities: [skillA] })),
      [`POST /api/admin/skills/${skillA.id}/transition`]: () => json(200, { item: {} }),
      [`POST /api/admin/proposals/${proposal().id}/reject`]: () => json(200, { proposal: {} }),
    });
    await h.app.start('#/review');
    const reject = () => h.doc.getElementById(`reject-${skillA.id}`);
    reject()?.dispatch('click');
    await flush();
    expect(h.calls.filter((call) => call.method === 'POST')).toEqual([]);
    expect(reject()?.textContent).toBe('Confirm reject');
    vi.advanceTimersByTime(4001);
    expect(reject()?.textContent).toBe('Reject');
    reject()?.dispatch('click');
    reject()?.dispatch('keydown', { key: 'Escape' });
    expect(reject()?.textContent).toBe('Reject');
    reject()?.dispatch('click');
    vi.advanceTimersByTime(3000);
    reject()?.dispatch('click');
    await flush();
    expect(h.calls.filter((call) => call.method === 'POST')).toEqual([{ method: 'POST', url: `/api/admin/skills/${skillA.id}/transition`, body: { to: 'rejected', rev: 1 } }]);
    const note = h.doc.getElementById(`note-${proposal().id}`);
    if (note === null) throw new Error('no note');
    note.value = 'Wrong <b>name</b>';
    note.dispatch('change');
    h.doc.getElementById(`reject-${proposal().id}`)?.dispatch('click');
    h.doc.getElementById(`reject-${proposal().id}`)?.dispatch('click');
    await flush();
    expect(h.calls.at(-1)).toEqual({ method: 'POST', url: `/api/admin/proposals/${proposal().id}/reject`, body: { note: 'Wrong <b>name</b>' } });
  });
});

describe('YouTube sync', () => {
  const runs = { items: [{ id: 1, source: 'youtube', started_at: '2026-12-07T08:00:00Z', finished_at: '2026-12-07T08:00:01Z', status: 'ok', found: 3, added: 1, updated: 0, error_code: null }] };
  const settings = (auto: boolean) => ({ settings: { youtubeAutoPublish: auto, skillsAutoPublish: false, templatesAutoPublish: false, youtubeReapproveOnEdit: true, aiDrafting: 'off' } });

  it('disables Sync now during the request, writes the result line and refreshes the runs', async () => {
    let release: (value: Response) => void = () => undefined;
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      'GET /api/admin/sync/runs': [() => json(200, { items: [] }), () => json(200, runs)],
      'GET /api/admin/settings': () => json(200, settings(false)),
      'POST /api/admin/sync/youtube': () => new Promise((resolve) => { release = resolve; }),
    });
    await h.app.start('#/sync');
    expect(byText(h.main, 'No sync runs yet.')).toHaveLength(1);
    expect(byText(h.main, AUTO_PUBLISH_WARNING)).toHaveLength(1);
    oneByText(h.main, 'Sync now', 'button').dispatch('click');
    await flush();
    expect(h.doc.getElementById('sync-now')?.hasAttribute('disabled')).toBe(true);
    release(json(200, { youtube: { status: 'ok', found: 3, added: 1, updated: 0, errorCode: null }, publishCheck: { status: 'error', found: 0, added: 0, updated: 0, errorCode: 'upstream_unavailable' } }));
    await flush();
    expect(h.calls.find((call) => call.method === 'POST')?.body).toEqual({});
    expect(h.status.textContent).toBe('YouTube: ok, found 3, added 1, updated 0. Publish check: error, found 0, added 0, updated 0, error upstream_unavailable.');
    expect(h.doc.getElementById('sync-now')?.hasAttribute('disabled')).toBe(false);
    expect(byText(h.main, '2026-12-07 08:00 UTC')).toHaveLength(1);
  });

  it('shows the rate-limit banner with the seconds on a 429', async () => {
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      'GET /api/admin/sync/runs': () => json(200, runs),
      'GET /api/admin/settings': () => json(200, settings(false)),
      'POST /api/admin/sync/youtube': () => json(429, { error: { code: 'rate_limited', message: 'm' } }, { 'Retry-After': '42' }),
    });
    await h.app.start('#/sync');
    oneByText(h.main, 'Sync now', 'button').dispatch('click');
    await flush();
    expect(h.banner.textContent).toContain('Too many requests. Try again in 42 seconds.');
  });

  it("turns youtube.auto_publish on only after Confirm turn on, and off at once", async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      'GET /api/admin/sync/runs': () => json(200, runs),
      'GET /api/admin/settings': () => json(200, settings(false)),
      'PATCH /api/admin/settings': [() => json(200, settings(true)), () => json(200, settings(false))],
    });
    await h.app.start('#/sync');
    const box = () => h.doc.getElementById('youtube-auto-publish');
    const check = (value: boolean) => { const el = box(); if (el === null) throw new Error('no box'); el.checked = value; el.dispatch('change'); };
    check(true);
    await flush();
    expect(h.calls.filter((call) => call.method === 'PATCH')).toEqual([]);
    expect(h.doc.getElementById('confirm-turn-on')?.textContent).toBe('Confirm turn on');
    vi.advanceTimersByTime(4001);
    expect(h.doc.getElementById('confirm-turn-on')).toBeNull();
    check(true);
    h.doc.getElementById('confirm-turn-on')?.dispatch('click');
    await flush();
    expect(h.calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([{ key: 'youtube.auto_publish', value: '1' }]);
    expect(box()?.hasAttribute('checked')).toBe(true);
    check(false);
    await flush();
    expect(h.calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([{ key: 'youtube.auto_publish', value: '1' }, { key: 'youtube.auto_publish', value: '0' }]);
  });
});

describe('Audit', () => {
  const entry = { id: 7, at: '2026-12-07T07:00:00Z', actor: 'owner', action: 'transition', kind: 'skill', targetId: 'sk_1', detail: { note: '<img src=x onerror=alert(1)>' }, ray: null };
  it('refuses an empty filter with Required. linked by aria-describedby, focuses it and sends nothing', async () => {
    const h = harness({ 'GET /api/admin/review': () => json(200, reviewBody()), 'GET /api/admin/audit': () => json(200, { items: [], nextCursor: null }) });
    await h.app.start('#/audit');
    expect(byText(h.main, 'No audit entries yet.')).toHaveLength(1);
    const before = h.calls.length;
    byTag(h.main, 'form')[0]?.dispatch('submit');
    await flush();
    expect(h.calls.length).toBe(before);
    const input = h.doc.getElementById('audit-target');
    expect(input?.getAttribute('aria-describedby')).toBe('audit-target-error');
    expect(h.doc.getElementById('audit-target-error')?.textContent).toBe('Required.');
    expect(h.doc.activeElement).toBe(input);
  });
  it('sends an encoded target, pages with cursor and renders detail markup as text', async () => {
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      'GET /api/admin/audit': () => json(200, { items: [entry], nextCursor: 7 }),
      "GET /api/admin/audit?target=a%20b%27c": () => json(200, { items: [], nextCursor: null }),
      'GET /api/admin/audit?cursor=7': () => json(200, { items: [{ ...entry, id: 6 }], nextCursor: null }),
    });
    await h.app.start('#/audit');
    expect(byTag(h.main, 'img')).toEqual([]);
    expect(byTag(h.main, 'pre')[0]?.textContent).toBe(JSON.stringify(entry.detail));
    oneByText(h.main, 'Load more', 'button').dispatch('click');
    await flush();
    expect(h.calls.at(-1)?.url).toBe('/api/admin/audit?cursor=7');
    expect(byTag(h.main, 'pre')).toHaveLength(2);
    expect(byText(h.main, 'Load more')).toEqual([]);
    const input = h.doc.getElementById('audit-target');
    if (input === null) throw new Error('no input');
    input.value = "a b'c";
    byTag(h.main, 'form')[0]?.dispatch('submit');
    await flush();
    expect(h.calls.at(-1)?.url).toBe('/api/admin/audit?target=a%20b%27c');
    expect(byText(h.main, 'No audit entries match this filter.')).toHaveLength(1);
  });
});

describe('Overview', () => {
  it('shows the route counts with zeros, the last runs and an external Publish now link', async () => {
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      'GET /api/admin/overview': () => json(200, { counts: { prompts: { published: 4 }, skills: {}, templates: { draft: 1 } }, lastRuns: { youtube: { status: 'ok', started_at: '2026-12-07T06:00:00Z', found: 2, added: 0, updated: 1 }, publish_check: null }, pendingProposals: 2, changedSinceApproval: 1 }),
    });
    await h.app.start('#/overview');
    expect(byTag(h.main, 'td').map((cell) => cell.textContent)).toEqual(['0', '0', '0', '4', '0', '0', '0', '0', '0', '0', '0', '0', '1', '0', '0', '0', '0', '0']);
    expect(byText(h.main, 'AI proposals waiting: 2')).toHaveLength(1);
    expect(byText(h.main, 'Last YouTube sync: ok at 2026-12-07 06:00 UTC, found 2, added 0, updated 1')).toHaveLength(1);
    expect(byText(h.main, 'Last publish check: no runs yet')).toHaveLength(1);
    const link = oneByText(h.main, 'Publish now', 'a');
    expect([link.getAttribute('href'), link.getAttribute('rel'), link.getAttribute('target')]).toEqual(['https://github.com/muataz94/cue-site/actions/workflows/ingest.yml', 'noopener noreferrer', '_blank']);
  });
});

describe('Shell and keyboard', () => {
  type Node = { tag: string; attrs: Record<string, unknown>; children: Array<Node | string> };
  const walk = (node: Node | string): Node[] => typeof node === 'string' ? [] : [node, ...node.children.flatMap(walk)];
  const noop = () => undefined;
  it('puts click handlers only on buttons and links, with no positive tabindex, in every screen', () => {
    const state = { ...parseReview(reviewBody()), details: {}, ticked: {}, notes: {}, fieldErrors: {}, rejectLabels: {}, now: 0 };
    const trees = [
      renderReview(state, { showDetails: noop, approve: noop, reject: noop, cancelReject: noop, tick: noop, note: noop }),
      renderSync({ runs: [], autoPublish: false, reapprove: false, running: false, armed: true }, { sync: noop, autoPublish: noop, confirmAutoPublish: noop, cancelAutoPublish: noop, reapprove: noop }),
      renderAudit({ items: [], nextCursor: 1, target: 'x', error: 'Required.' }, { filter: noop, clear: noop, more: noop }),
      renderOverview(parseOverview({})),
    ];
    for (const tree of trees) {
      for (const node of walk(tree)) {
        const on = node.attrs.on;
        if (typeof on === 'object' && on !== null && 'click' in on) expect(['button', 'a']).toContain(node.tag);
        expect(Number(node.attrs.tabindex ?? 0)).toBeLessThanOrEqual(0);
      }
    }
  });
  it('focuses the h1 on a route change, clears the banner and links Log out to the Access logout', async () => {
    const h = harness({
      'GET /api/admin/review': () => json(200, reviewBody()),
      'GET /api/admin/overview': () => json(500, { error: { code: 'internal', message: 'm' } }),
      'GET /api/admin/audit': () => json(200, { items: [], nextCursor: null }),
    });
    await h.app.start('#/nowhere');
    expect(h.banner.textContent).toContain('Something went wrong on the server. Try again.');
    await h.app.route('#/audit');
    expect(h.banner.textContent).toBe('');
    expect(h.doc.activeElement?.tagName).toBe('h1');
    expect(h.doc.activeElement?.textContent).toBe('Audit log');
    expect(oneByText(h.nav, 'Log out', 'a').getAttribute('href')).toBe('/cdn-cgi/access/logout');
    expect(elements(h.doc.body).filter((el) => Number(el.getAttribute('tabindex') ?? 0) > 0)).toEqual([]);
  });
});

describe('CP UI files', () => {
  it('script checks are case-insensitive', () => {
    for (const tag of ['<SCRIPT>', '<Script src="x">', '<script >', '<sCrIpT>']) {
      expect(tag.match(SCRIPT_TAG), tag).toEqual([tag]);
    }
  });
  const root = fileURLToPath(new URL('../worker/cp-ui/', import.meta.url));
  const list = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? list(join(dir, entry.name)) : [join(dir, entry.name)]);
  it('contains exactly the P6 files', () => {
    expect(list(root).map((path) => relative(root, path).replaceAll('\\', '/')).sort()).toEqual(
      ['ai-access.js', 'app.js', 'audit.js', 'cp.css', 'index.html', 'lib/api.js', 'lib/confirm.js', 'lib/diff.js', 'lib/dom.js', 'lib/editor.js', 'lib/errors.js', 'lib/fields.js', 'lib/format.js', 'lib/icons.js', 'lib/selects.js', 'lib/status.js', 'overview.js', 'prompts.js', 'review.js', 'settings.js', 'skills.js', 'sync.js', 'templates.js'],
    );
  });
  it('serves a shell with noindex, one module script, the skip link first and no inline script, style or handler', () => {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    expect(html).toContain('<meta name="robots" content="noindex,nofollow">');
    expect(html).toContain('<meta name="referrer" content="no-referrer">');
    expect(html.match(SCRIPT_TAG)).toEqual(['<script type="module" src="/app.js">']);
    expect(html).not.toMatch(/<script>|<style|style=|\son[a-z]+=/i);
    expect(html).toMatch(/<body>\s*<a class="skip" href="#main">Skip to content<\/a>/);
    for (const part of ['<link rel="stylesheet" href="/cp.css">', 'id="banner" role="alert"', 'id="status" role="status" aria-live="polite"', '<main id="main" tabindex="-1">', '<html lang="en">']) expect(html).toContain(part);
  });
  // CP-REDESIGN E2 (owner-approved palette): hex colours live only in the first :root block and equal the 17 token values.
  it('keeps every cp.css colour in the first :root token block', () => {
    const css = readFileSync(join(root, 'cp.css'), 'utf8');
    const start = css.indexOf(':root {');
    const end = css.indexOf('}', start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect((css.slice(0, start) + css.slice(end)).match(/#[0-9A-Fa-f]{3,8}\b/g)).toBeNull();
    expect([...new Set(css.slice(start, end).match(/#[0-9A-Fa-f]{3,8}\b/g))].sort()).toEqual(['#1B1D22', '#1F9D63', '#3F434C', '#5E636E', '#8C8576', '#A9AEB8', '#C93A18', '#E4E7EC', '#E6E1D6', '#E7E3D9', '#ECE7DB', '#EFEBE2', '#F1EEE8', '#F7F5F0', '#FF5A36', '#FFE3DB', '#FFFFFF']);
    expect(css).not.toMatch(/rgba?\(|hsla?\(|(?<![-\w])(white|black|red|blue|green|gray|grey)(?![-\w])/);
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain(':focus-visible { outline: 2px solid var(--c-ember-text); outline-offset: 2px; }');
  });
});


it('keeps a typed proposal note after another card re-renders and submits it unchanged (L-1)', async () => {
  const first = proposal();
  const second = proposal({ id: 'pr_00000000000000000000000004' });
  const noteText = 'Keep <b>this note</b>';
  const h = harness({
    'GET /api/admin/review': () => json(200, reviewBody({ entities: [], proposals: [first, second] })),
    ['POST /api/admin/proposals/' + second.id + '/approve']: () => json(200, { proposal: {} }),
    ['POST /api/admin/proposals/' + first.id + '/approve']: () => json(200, { proposal: {} }),
  });
  await h.app.start('#/review');
  const note = h.doc.getElementById('note-' + first.id);
  if (note === null) throw new Error('missing note');
  note.value = noteText;
  note.dispatch('change');
  const otherHeading = h.doc.getElementById('card-' + second.id);
  if (otherHeading === null || otherHeading.parent === null) throw new Error('missing second card');
  oneByText(otherHeading.parent, 'Approve', 'button').dispatch('click');
  await flush();
  expect(h.doc.getElementById('note-' + first.id)?.value).toBe(noteText);
  const firstHeading = h.doc.getElementById('card-' + first.id);
  if (firstHeading === null || firstHeading.parent === null) throw new Error('missing first card');
  oneByText(firstHeading.parent, 'Approve', 'button').dispatch('click');
  await flush();
  expect(h.calls.at(-1)).toEqual({ method: 'POST', url: '/api/admin/proposals/' + first.id + '/approve', body: { note: noteText } });
});



function reviewCard(doc: FakeDocument, id: string): FakeElement {
  const heading = doc.getElementById('card-' + id);
  if (heading === null || heading.parent === null) throw new Error('missing review card');
  return heading.parent;
}

it.each(['entity', 'proposal'].flatMap((kind) => ['approved', 'rejected'].map((decision) => ({ kind, decision }))))(
  'clears in-flight after a thrown $kind $decision decision and allows one retry (FU-a)', async ({ kind, decision }) => {
    const doc = new FakeDocument();
    const main = doc.createElement('main');
    const banner = doc.createElement('div');
    doc.body.append(main, banner);
    const id = kind === 'entity' ? skillA.id : proposal().id;
    let requests = 0;
    const ctx: Parameters<typeof showReview>[0] = {
      doc, main, now: () => Date.parse('2026-12-07T12:00:00Z'),
      timers: { set: () => 1, clear: () => undefined },
      api: {
        get: async () => ({ ok: true, status: 200, data: reviewBody({ entities: kind === 'entity' ? [skillA] : [], proposals: kind === 'proposal' ? [proposal()] : [] }) }),
        post: async () => { requests += 1; if (requests === 1) throw new Error('SENTINEL-THROWN'); return { ok: true, status: 200, data: {} }; },
        patch: async () => ({ ok: true, status: 200, data: {} }),
      },
      showError: (error) => mount(doc, banner, renderBanner(error, { onReload: () => undefined, onDismiss: () => undefined })),
      say: () => undefined, setBadge: () => undefined,
    };
    await showReview(ctx);
    if (decision === 'approved') oneByText(reviewCard(doc, id), 'Approve', 'button').dispatch('click');
    else {
      oneByText(reviewCard(doc, id), 'Reject', 'button').dispatch('click');
      doc.getElementById('reject-' + id)?.dispatch('click');
    }
    await flush();
    expect(requests).toBe(1);
    expect(banner.textContent).toContain('Something went wrong on the server. Try again.');
    expect(banner.textContent).not.toContain('SENTINEL-THROWN');
    expect(oneByText(reviewCard(doc, id), 'Approve', 'button').hasAttribute('disabled')).toBe(false);
    expect(doc.getElementById('reject-' + id)?.hasAttribute('disabled')).toBe(false);
    oneByText(reviewCard(doc, id), 'Approve', 'button').dispatch('click');
    await flush();
    expect(requests).toBe(2);
  },
);

it.each(['entity', 'proposal'])('keeps one decision in flight per card for %s (L-2)', async (kind) => {
  let release: (response: Response) => void = () => undefined;
  const pending = new Promise<Response>((resolve) => { release = resolve; });
  const id = kind === 'entity' ? skillA.id : proposal().id;
  const path = kind === 'entity' ? '/api/admin/skills/' + id + '/transition' : '/api/admin/proposals/' + id + '/approve';
  const h = harness({
    'GET /api/admin/review': () => json(200, reviewBody({ entities: kind === 'entity' ? [skillA, templateB] : [templateB], proposals: kind === 'proposal' ? [proposal()] : [] })),
    ['POST ' + path]: () => pending,
  });
  await h.app.start('#/review');
  const statusWrites = vi.spyOn(h.status, 'replaceChildren');
  const approve = oneByText(reviewCard(h.doc, id), 'Approve', 'button');
  approve.dispatch('click');
  approve.dispatch('click');
  await flush();
  expect(h.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  const current = reviewCard(h.doc, id);
  expect(oneByText(current, 'Approve', 'button').hasAttribute('disabled')).toBe(true);
  const reject = byTag(current, 'button').find((button) => button.getAttribute('id') === 'reject-' + id);
  if (reject === undefined) throw new Error('missing reject');
  expect(reject.hasAttribute('disabled')).toBe(true);
  reject.dispatch('click');
  reject.dispatch('click');
  await flush();
  expect(h.calls.filter((call) => call.method === 'POST')).toHaveLength(1);
  expect(oneByText(reviewCard(h.doc, templateB.id), 'Approve', 'button').hasAttribute('disabled')).toBe(false);
  release(json(200, {}));
  await flush();
  expect(h.doc.getElementById('card-' + id)).toBeNull();
  expect(badgeLink(h.nav)?.getAttribute('aria-label')).toBe('Review, 1 waiting');
  expect(h.status.textContent).toBe('Approved.');
  expect(statusWrites).toHaveBeenCalledTimes(1);
  expect(h.doc.activeElement?.getAttribute('id')).toBe('card-' + templateB.id);
});

it.each([
  { kind: 'entity', network: false }, { kind: 'entity', network: true },
  { kind: 'proposal', network: false }, { kind: 'proposal', network: true },
])('re-enables $kind after network=$network and permits one retry (L-2)', async ({ kind, network }) => {
  let release: (response: Response) => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const pending = new Promise<Response>((resolve, reject) => { release = resolve; fail = reject; });
  const id = kind === 'entity' ? skillA.id : proposal().id;
  const path = kind === 'entity' ? '/api/admin/skills/' + id + '/transition' : '/api/admin/proposals/' + id + '/approve';
  const h = harness({
    'GET /api/admin/review': () => json(200, reviewBody({ entities: kind === 'entity' ? [skillA, templateB] : [templateB], proposals: kind === 'proposal' ? [proposal()] : [] })),
    ['POST ' + path]: [() => pending, () => json(200, {})],
  });
  await h.app.start('#/review');
  oneByText(reviewCard(h.doc, id), 'Approve', 'button').dispatch('click');
  if (network) fail(new Error('offline'));
  else release(json(409, { error: { code: 'conflict', message: 'SENTINEL-MSG' } }));
  await flush();
  expect(h.banner.textContent).toContain(network ? 'Could not reach the control panel. Check your connection.' : 'This item changed elsewhere. Reload to see the latest version.');
  expect(h.banner.textContent).not.toContain('SENTINEL-MSG');
  const current = reviewCard(h.doc, id);
  expect(oneByText(current, 'Approve', 'button').hasAttribute('disabled')).toBe(false);
  expect(h.doc.getElementById('reject-' + id)?.hasAttribute('disabled')).toBe(false);
  oneByText(current, 'Approve', 'button').dispatch('click');
  await flush();
  expect(h.calls.filter((call) => call.method === 'POST')).toHaveLength(2);
  expect(h.doc.getElementById('card-' + id)).toBeNull();
});



it.each([false, true])('offers proposal approval only for active=%s and keeps Reject available (I-1)', async (active) => {
  const item = proposal({ tokenActive: active });
  const h = harness({
    'GET /api/admin/review': () => json(200, reviewBody({ entities: [], proposals: [item] })),
    ['POST /api/admin/proposals/' + item.id + '/approve']: () => json(200, {}),
    ['POST /api/admin/proposals/' + item.id + '/reject']: () => json(200, {}),
  });
  await h.app.start('#/review');
  const card = reviewCard(h.doc, item.id);
  expect(byTag(card, 'button').filter((button) => button.textContent === 'Approve')).toHaveLength(active ? 1 : 0);
  if (active) {
    oneByText(card, 'Approve', 'button').dispatch('click');
    await flush();
    expect(h.calls.filter((call) => call.method === 'POST')).toEqual([{ method: 'POST', url: '/api/admin/proposals/' + item.id + '/approve', body: {} }]);
  } else {
    expect(card.textContent).toContain('Token revoked or disabled');
    expect(card.textContent).toContain('Approve is off: the token that made this proposal is revoked or disabled. You can still reject it.');
    oneByText(card, 'Reject', 'button').dispatch('click');
    await flush();
    expect(h.calls.filter((call) => call.method === 'POST')).toEqual([]);
    expect(h.doc.getElementById('reject-' + item.id)?.textContent).toBe('Confirm reject');
    h.doc.getElementById('reject-' + item.id)?.dispatch('click');
    await flush();
    expect(h.calls.filter((call) => call.method === 'POST')).toEqual([{ method: 'POST', url: '/api/admin/proposals/' + item.id + '/reject', body: {} }]);
    expect(h.calls.some((call) => call.url.endsWith('/approve'))).toBe(false);
  }
});



const reapproveSettings = (on: boolean) => ({ settings: { youtubeAutoPublish: false, youtubeReapproveOnEdit: on } });

it('confirms reapprove OFF at +3999ms, keeps it ON while armed, and turns it ON at once (L-4)', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const h = harness({
    'GET /api/admin/review': () => json(200, reviewBody()),
    'GET /api/admin/sync/runs': () => json(200, { items: [] }),
    'GET /api/admin/settings': () => json(200, reapproveSettings(true)),
    'PATCH /api/admin/settings': [() => json(200, reapproveSettings(false)), () => json(200, reapproveSettings(true))],
  });
  await h.app.start('#/sync');
  const check = (value: boolean) => {
    const box = h.doc.getElementById('youtube-reapprove');
    if (box === null) throw new Error('missing reapprove checkbox');
    box.checked = value;
    box.dispatch('change');
  };
  const before = h.calls.length;
  check(false);
  await flush();
  expect(h.calls).toHaveLength(before);
  expect(h.doc.getElementById('youtube-reapprove')?.hasAttribute('checked')).toBe(true);
  expect(h.doc.getElementById('confirm-turn-off')?.textContent).toBe('Confirm turn off');
  expect(h.main.textContent).toContain('When off, edits to approved Shorts reach the site without a new review.');
  vi.advanceTimersByTime(3999);
  h.doc.getElementById('confirm-turn-off')?.dispatch('click');
  await flush();
  expect(h.calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([{ key: 'youtube.reapprove_on_edit', value: '0' }]);
  expect(h.doc.getElementById('youtube-reapprove')?.hasAttribute('checked')).toBe(false);
  check(true);
  await flush();
  expect(h.calls.filter((call) => call.method === 'PATCH').map((call) => call.body)).toEqual([
    { key: 'youtube.reapprove_on_edit', value: '0' }, { key: 'youtube.reapprove_on_edit', value: '1' },
  ]);
  expect(h.doc.getElementById('youtube-reapprove')?.hasAttribute('checked')).toBe(true);
});

it('expires reapprove OFF at +4001ms and disarms it with Escape without a request (L-4)', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const h = harness({
    'GET /api/admin/review': () => json(200, reviewBody()),
    'GET /api/admin/sync/runs': () => json(200, { items: [] }),
    'GET /api/admin/settings': () => json(200, reapproveSettings(true)),
    'PATCH /api/admin/settings': () => json(200, reapproveSettings(false)),
  });
  await h.app.start('#/sync');
  const arm = () => {
    const box = h.doc.getElementById('youtube-reapprove');
    if (box === null) throw new Error('missing reapprove checkbox');
    box.checked = false;
    box.dispatch('change');
  };
  arm();
  vi.advanceTimersByTime(4001);
  await flush();
  expect(h.calls.filter((call) => call.method === 'PATCH')).toEqual([]);
  expect(h.doc.getElementById('confirm-turn-off')).toBeNull();
  expect(h.doc.getElementById('youtube-reapprove')?.hasAttribute('checked')).toBe(true);
  arm();
  h.doc.getElementById('confirm-turn-off')?.dispatch('keydown', { key: 'Escape' });
  expect(h.doc.getElementById('confirm-turn-off')).toBeNull();
  expect(h.doc.getElementById('youtube-reapprove')?.hasAttribute('checked')).toBe(true);
  expect(h.calls.filter((call) => call.method === 'PATCH')).toEqual([]);
});

