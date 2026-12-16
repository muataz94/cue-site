// CP-REDESIGN P2: Overview hero, tiles, status subline, runs card and recent activity.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { formatDay, formatUtcTime } from '../worker/cp-ui/lib/format.js';
import { FakeDocument, byAttr, byTag, byText, elements, type FakeElement } from './helpers/fake-dom';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

type Handler = () => Response;
const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const NOW = Date.parse('2026-12-15T09:00:00Z');
const HOSTILE = '<img src=x onerror=alert(1)>';
const DOT = '\u00B7';

const ok = { status: 'ok', started_at: '2026-12-15T06:00:00Z', found: 2, added: 0, updated: 1 };
const overview = (patch: Record<string, unknown> = {}) => ({
  counts: { prompts: { published: 4, pending_review: 1 }, skills: { published: 2, pending_review: 1 }, templates: { published: 1, draft: 3 } },
  lastRuns: { youtube: ok, publish_check: { ...ok, status: 'no_change', started_at: '2026-12-15T07:30:00Z' } },
  pendingProposals: 1, changedSinceApproval: 0, ...patch,
});
const entity = { kind: 'skill', id: 'sk_1', status: 'pending_review', rev: 2, updatedAt: '2026-12-14T10:00:00Z', summary: HOSTILE };
const review = (entities: unknown[] = [entity], proposals: unknown[] = []) => ({ entities, changedSinceApproval: [], proposals, proposalsTruncated: false });
const audit = (count: number) => ({ items: Array.from({ length: count }, (_, index) => ({ id: 100 - index, at: `2026-12-15T0${index}:1${index}:00Z`, actor: 'owner', action: `action-${index}`, kind: null, targetId: null, detail: null })), nextCursor: null });

async function load(routes: Record<string, Handler>) {
  const doc = new FakeDocument();
  for (const [tag, id] of [['nav', 'nav'], ['div', 'banner'], ['div', 'status'], ['main', 'main']] as const) {
    const el = doc.createElement(tag);
    el.setAttribute('id', id);
    doc.body.append(el);
  }
  const calls: string[] = [];
  const fetchFn = async (url: string, init: RequestInit) => {
    calls.push(`${init.method ?? 'GET'} ${url}`);
    const handler = routes[`${init.method ?? 'GET'} ${url}`];
    return handler === undefined ? json(404, { error: { code: 'not_found', message: 'x' } }) : handler();
  };
  const app = createApp({ doc, fetchFn, timers: { set: () => 0, clear: () => undefined }, now: () => NOW });
  await app.start('#/overview');
  const main = doc.getElementById('main');
  const banner = doc.getElementById('banner');
  if (main === null || banner === null) throw new Error('no main');
  return { main, banner, calls };
}
const standard = (patch: Record<string, Handler> = {}) => load({
  'GET /api/admin/overview': () => json(200, overview()),
  'GET /api/admin/review': () => json(200, review()),
  'GET /api/admin/audit': () => json(200, audit(7)),
  ...patch,
});
const byClass = (root: FakeElement, name: string) => elements(root).filter((el) => (el.getAttribute('class') ?? '').split(' ').includes(name));
const one = (root: FakeElement, name: string): FakeElement => {
  const found = byClass(root, name);
  expect(found, name).toHaveLength(1);
  return found[0] as FakeElement;
};
const linkTexts = (root: FakeElement) => byTag(root, 'a').map((a) => [a.textContent, a.getAttribute('href')]);

describe('date formatting', () => {
  it('formats a UTC day with fixed English names, including the year end', () => {
    expect(formatDay(Date.parse('2026-12-15T09:00:00Z'))).toBe('Tuesday, 15 December');
    expect(formatDay(Date.parse('2026-12-31T23:59:59Z'))).toBe('Thursday, 31 December');
    expect(formatDay(Date.parse('2027-01-01T00:00:00Z'))).toBe('Friday, 1 January');
    expect(formatDay(Date.parse('2026-03-01T00:30:00+03:00'))).toBe('Saturday, 28 February');
  });
  it('formats an ISO time as HH:MM UTC and anything else as (none)', () => {
    expect(formatUtcTime('2026-12-15T06:05:00Z')).toBe('06:05 UTC');
    expect(formatUtcTime('nope')).toBe('(none)');
    expect(formatUtcTime(null)).toBe('(none)');
  });
});

describe('Overview page head', () => {
  it('makes exactly the badge, overview, review and audit GETs on load, in that order', async () => {
    const h = await standard();
    expect(h.calls).toEqual(['GET /api/admin/review', 'GET /api/admin/overview', 'GET /api/admin/review', 'GET /api/admin/audit']);
  });
  it('shows the h1, the dated subline, the sync pill, Sync now to #/sync and the unchanged Publish now link', async () => {
    const h = await standard();
    const head = one(h.main, 'page-head');
    expect(byTag(head, 'h1').map((el) => el.textContent)).toEqual(['Overview']);
    expect(one(head, 'subline').textContent).toBe(`Tuesday, 15 December ${DOT} everything is running`);
    const pill = one(head, 'pill-status');
    expect(pill.textContent).toBe('Sync ran 06:00 UTC');
    expect(byClass(pill, 'dot-ok')).toHaveLength(1);
    expect(linkTexts(head)).toEqual([['Sync now', '#/sync'], ['Publish now', 'https://github.com/muataz94/cue-site/actions/workflows/ingest.yml']]);
    const publish = byText(head, 'Publish now')[0];
    expect([publish?.getAttribute('rel'), publish?.getAttribute('target')]).toEqual(['noopener noreferrer', '_blank']);
    expect(publish?.getAttribute('class')).toContain('btn-primary');
    expect(byText(head, 'Sync now')[0]?.getAttribute('class')).not.toContain('btn-primary');
  });
  it('says the last run had an error, with the Error word on the pill', async () => {
    const h = await standard({ 'GET /api/admin/overview': () => json(200, overview({ lastRuns: { youtube: { ...ok, status: 'error' }, publish_check: ok } })) });
    expect(one(h.main, 'subline').textContent).toBe(`Tuesday, 15 December ${DOT} last run had an error, see YouTube sync`);
    const pill = one(h.main, 'pill-status');
    expect(pill.textContent).toBe(`Error ${DOT} Sync ran 06:00 UTC`);
    expect(byClass(pill, 'dot-error')).toHaveLength(1);
  });
  it('says no runs yet when a run is missing', async () => {
    const h = await standard({ 'GET /api/admin/overview': () => json(200, overview({ lastRuns: { youtube: null, publish_check: null } })) });
    expect(one(h.main, 'subline').textContent).toBe(`Tuesday, 15 December ${DOT} no runs yet`);
    const pill = one(h.main, 'pill-status');
    expect(pill.textContent).toBe('no runs yet');
    expect([byClass(pill, 'dot-ok').length, byClass(pill, 'dot-error').length, byClass(pill, 'dot').length]).toEqual([0, 0, 1]);
  });
});

describe('Overview hero', () => {
  it('names the first waiting item as text, with kind and revision, and both buttons when N > 1', async () => {
    const h = await standard();
    const hero = one(h.main, 'card-hero');
    expect(one(hero, 'caption').textContent).toBe(`Needs your review ${DOT} 3 items`);
    expect(one(hero, 'hero-title').textContent).toBe(HOSTILE);
    expect(one(hero, 'hero-title').getAttribute('dir')).toBe('auto');
    expect(byTag(h.main, 'img')).toEqual([]);
    expect(one(hero, 'meta').textContent).toBe(`skill ${DOT} revision 2`);
    expect(linkTexts(hero)).toEqual([['Review now', '#/review'], ['See the queue', '#/review']]);
  });
  it('shows no See the queue at N = 1, and an AI proposal by its existing heading', async () => {
    const proposal = { id: 'pr_1', kind: 'skill', action: 'update', targetId: 'sk_1', baseRev: 3, createdAt: '2026-12-14T10:00:00Z', diff: [], reason: null, tokenLabel: 't', tokenTool: 'x', tokenActive: true, tokenExpiresAt: null };
    const h = await standard({
      'GET /api/admin/overview': () => json(200, overview({ counts: {}, pendingProposals: 1 })),
      'GET /api/admin/review': () => json(200, review([], [proposal])),
    });
    const hero = one(h.main, 'card-hero');
    expect(one(hero, 'caption').textContent).toBe(`Needs your review ${DOT} 1 item`);
    expect(one(hero, 'hero-title').textContent).toBe('AI proposal: update skill');
    expect(one(hero, 'meta').textContent).toBe(`skill ${DOT} revision 3`);
    expect(linkTexts(hero)).toEqual([['Review now', '#/review']]);
  });
  it('shows the count only with Review now when the review GET fails, and no banner', async () => {
    const h = await standard({ 'GET /api/admin/review': () => json(500, { error: { code: 'internal', message: 'm' } }) });
    const hero = one(h.main, 'card-hero');
    expect(one(hero, 'caption').textContent).toBe(`Needs your review ${DOT} 3 items`);
    expect(byClass(hero, 'hero-title')).toEqual([]);
    expect(byClass(hero, 'meta')).toEqual([]);
    expect(linkTexts(hero)).toEqual([['Review now', '#/review']]);
    expect(h.banner.textContent).toBe('');
  });
  it('shows the empty state with no buttons when nothing waits', async () => {
    const h = await standard({
      'GET /api/admin/overview': () => json(200, overview({ counts: { prompts: { published: 4 } }, pendingProposals: 0 })),
      'GET /api/admin/review': () => json(200, review([], [])),
    });
    const hero = one(h.main, 'card-hero');
    expect(one(hero, 'caption').textContent).toBe('Review queue');
    expect(one(hero, 'hero-title').textContent).toBe('Nothing is waiting for you.');
    expect(byTag(hero, 'a')).toEqual([]);
    expect(byText(h.main, 'Review now')).toEqual([]);
  });
});

describe('Overview tiles and cards', () => {
  it('reads published and pending_review per kind into three tiles', async () => {
    const h = await standard();
    const tiles = byClass(h.main, 'tile');
    expect(tiles.map((tile) => [one(tile, 'tile-kind').textContent, one(tile, 'tile-number').textContent, one(tile, 'tile-caption').textContent])).toEqual([
      ['Prompts', '4', `live ${DOT} 1 in review`], ['Skills', '2', `live ${DOT} 1 in review`], ['Templates', '1', `live ${DOT} 0 in review`],
    ]);
    expect(tiles.map((tile) => tile.getAttribute('class'))).toEqual(['tile tile--prompts', 'tile tile--skills', 'tile tile--templates']);
  });
  it('keeps the full status table, proposals and changed counts in All items by status, and the run lines in Runs by itself', async () => {
    const h = await standard();
    const cards = byTag(h.main, 'section').filter((el) => byTag(el, 'h2').length === 1);
    const card = (title: string) => {
      const found = cards.filter((el) => byTag(el, 'h2')[0]?.textContent === title);
      expect(found, title).toHaveLength(1);
      return found[0] as FakeElement;
    };
    const all = card('All items by status');
    expect(byTag(all, 'caption').map((el) => el.textContent)).toEqual(['Items by status']);
    expect(byTag(all, 'td')).toHaveLength(18);
    expect(byTag(all, 'li').map((el) => el.textContent)).toEqual(['AI proposals waiting: 1', 'Prompts changed since approval: 0']);
    expect(byAttr(all, 'role', 'region').map((el) => [el.getAttribute('class'), el.getAttribute('tabindex'), el.getAttribute('aria-label')])).toEqual([['table-wrap', '0', 'Items by status']]);
    const runs = card('Runs by itself');
    expect(byTag(runs, 'li').map((el) => el.textContent)).toEqual([
      'Last YouTube sync: ok at 2026-12-15 06:00 UTC, found 2, added 0, updated 1',
      'Last publish check: no_change at 2026-12-15 07:30 UTC, found 2, added 0, updated 1',
    ]);
    expect(byText(runs, 'Approved items reach the site after the next ingest run.')).toHaveLength(1);
  });
  it('lists the first 5 audit rows as action and HH:MM UTC, text only', async () => {
    const h = await standard({ 'GET /api/admin/audit': () => json(200, { ...audit(7), items: audit(7).items.map((row, index) => index === 0 ? { ...row, action: HOSTILE } : row) }) });
    const card = byTag(h.main, 'section').find((el) => byTag(el, 'h2')[0]?.textContent === 'Recent activity');
    if (card === undefined) throw new Error('no Recent activity card');
    expect(byTag(card, 'li').map((el) => el.textContent)).toEqual([`${HOSTILE} 00:10 UTC`, 'action-1 01:11 UTC', 'action-2 02:12 UTC', 'action-3 03:13 UTC', 'action-4 04:14 UTC']);
    expect(byTag(card, 'img')).toEqual([]);
    expect(byTag(card, 'a')).toEqual([]);
  });
  it('shows only the failure text in Recent activity when the audit GET fails, and the rest of the page still renders', async () => {
    const h = await standard({ 'GET /api/admin/audit': () => json(500, { error: { code: 'internal', message: 'm' } }) });
    const card = byTag(h.main, 'section').find((el) => byTag(el, 'h2')[0]?.textContent === 'Recent activity');
    if (card === undefined) throw new Error('no Recent activity card');
    expect(card.textContent).toBe('Recent activityCould not load recent activity.');
    expect(byClass(h.main, 'card-hero')).toHaveLength(1);
    expect(h.banner.textContent).toBe('');
  });
  it('never says most used or most copied', async () => {
    const h = await standard();
    expect(h.main.textContent).not.toMatch(/most (used|copied)/i);
  });
});
