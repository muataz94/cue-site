// CP-REDESIGN P3: Review page head, kind filter, queue summary (stacked layout) and preview card.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { FakeDocument, byAttr, byTag, byText, elements, oneByText, type FakeElement } from './helpers/fake-dom';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

type Call = { method: string; url: string; body: unknown };
type Handler = () => Response;
const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const flush = async () => { for (let index = 0; index < 8; index += 1) await new Promise((resolve) => setImmediate(resolve)); };
const HOSTILE = '<img src=x onerror=alert(1)>';
const DOT = '\u00B7';

const promptA = { kind: 'prompt', id: 'yt_aaaaaaaaaaa', status: 'pending_review', rev: 1, updatedAt: '2026-12-07T10:00:00Z', summary: 'Prompt A' };
const skillB = { kind: 'skill', id: 'sk_00000000000000000000000002', status: 'pending_review', rev: 2, updatedAt: '2026-12-07T11:00:00Z', summary: HOSTILE };
const skillC = { kind: 'skill', id: 'sk_00000000000000000000000003', status: 'pending_review', rev: 4, updatedAt: '2026-12-07T12:00:00Z', summary: 'Skill C' };
const proposal = {
  id: 'pr_00000000000000000000000009', kind: 'template', action: 'update', targetId: 'tp_00000000000000000000000001', baseRev: 3, createdAt: '2026-12-07T09:00:00Z',
  diff: [{ field: 'nameEn', current: 'Old', proposed: 'New' }], reason: null, tokenLabel: 'Laptop', tokenTool: 'codex', tokenActive: true, tokenExpiresAt: '2027-03-01T00:00:00Z',
};
const queue = (entities: unknown[] = [promptA, skillB, skillC], proposals: unknown[] = [proposal]) => ({ entities, changedSinceApproval: [], proposals, proposalsTruncated: false });

async function load(routes: Record<string, Handler>) {
  const doc = new FakeDocument();
  for (const [tag, id] of [['nav', 'nav'], ['div', 'banner'], ['div', 'status'], ['main', 'main']] as const) {
    const el = doc.createElement(tag);
    el.setAttribute('id', id);
    doc.body.append(el);
  }
  const calls: Call[] = [];
  const fetchFn = async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    calls.push({ method, url, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
    const handler = routes[`${method} ${url}`];
    return handler === undefined ? json(404, { error: { code: 'not_found', message: 'x' } }) : handler();
  };
  const app = createApp({ doc, fetchFn, timers: { set: () => 0, clear: () => undefined }, now: () => Date.parse('2026-12-07T12:00:00Z') });
  await app.start('#/review');
  const main = doc.getElementById('main');
  if (main === null) throw new Error('no main');
  return { doc, main, calls };
}
const standard = (routes: Record<string, Handler> = {}) => load({ 'GET /api/admin/review': () => json(200, queue()), ...routes });
const byClass = (root: FakeElement, name: string) => elements(root).filter((el) => (el.getAttribute('class') ?? '').split(' ').includes(name));
const segButtons = (main: FakeElement) => byClass(main, 'seg').flatMap((seg) => byTag(seg, 'button'));
const shownCards = (main: FakeElement) => elements(main).filter((el) => /^card-/.test(el.getAttribute('id') ?? '')).map((el) => el.getAttribute('id'));
const queueButtons = (main: FakeElement) => byClass(main, 'queue-item');

describe('Review page head and filter', () => {
  it('shows the h1, the subline and All/Prompts/Skills/Templates counts with All pressed', async () => {
    const h = await standard();
    const head = byClass(h.main, 'page-head')[0];
    if (head === undefined) throw new Error('no page-head');
    expect(byTag(head, 'h1').map((el) => el.textContent)).toEqual(['Review']);
    expect(byClass(head, 'subline').map((el) => el.textContent)).toEqual(['Nothing goes live until you approve it.']);
    expect(segButtons(h.main).map((el) => [el.textContent, el.getAttribute('aria-pressed'), el.getAttribute('type')])).toEqual([
      ['All 4', 'true', 'button'], ['Prompts 1', 'false', 'button'], ['Skills 2', 'false', 'button'], ['Templates 1', 'false', 'button'],
    ]);
  });
  it('filters cards and the queue on the client, with no request, and moves aria-pressed', async () => {
    const h = await standard();
    expect(shownCards(h.main)).toEqual([`card-${promptA.id}`, `card-${skillB.id}`, `card-${skillC.id}`, `card-${proposal.id}`]);
    const before = h.calls.length;
    oneByText(h.main, 'Skills 2', 'button').dispatch('click');
    await flush();
    expect(h.calls.length).toBe(before);
    expect(shownCards(h.main)).toEqual([`card-${skillB.id}`, `card-${skillC.id}`]);
    expect(queueButtons(h.main)).toHaveLength(2);
    expect(segButtons(h.main).map((el) => el.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false']);
    oneByText(h.main, 'Templates 1', 'button').dispatch('click');
    await flush();
    expect(shownCards(h.main)).toEqual([`card-${proposal.id}`]);
    oneByText(h.main, 'All 4', 'button').dispatch('click');
    await flush();
    expect(shownCards(h.main)).toHaveLength(4);
    expect(h.calls.length).toBe(before);
  });
  it('still sends exactly today\'s approve request from a filtered view', async () => {
    const h = await standard({ [`POST /api/admin/skills/${skillC.id}/transition`]: () => json(200, { item: {} }) });
    oneByText(h.main, 'Skills 2', 'button').dispatch('click');
    await flush();
    const card = h.doc.getElementById(`card-${skillC.id}`)?.parent;
    if (card === undefined || card === null) throw new Error('no card');
    oneByText(card, 'Approve', 'button').dispatch('click');
    await flush();
    expect(h.calls.at(-1)).toEqual({ method: 'POST', url: `/api/admin/skills/${skillC.id}/transition`, body: { to: 'approved', rev: 4 } });
    expect(shownCards(h.main)).toEqual([`card-${skillB.id}`]);
    expect(segButtons(h.main).map((el) => el.textContent)).toEqual(['All 3', 'Prompts 1', 'Skills 1', 'Templates 1']);
  });
  it('says No <kind> waiting. and drops the whole-queue note when the filter matches nothing but other items wait', async () => {
    const h = await load({ 'GET /api/admin/review': () => json(200, queue([promptA, skillC], [])) });
    oneByText(h.main, 'Templates 0', 'button').dispatch('click');
    await flush();
    expect(shownCards(h.main)).toEqual([]);
    expect(queueButtons(h.main)).toEqual([]);
    expect(byText(h.main, 'No templates waiting.').filter((el) => el.tagName === 'p').map((el) => el.getAttribute('class'))).toEqual(['empty']);
    expect(byText(h.main, 'That is the whole queue.')).toEqual([]);
    expect(byText(h.main, 'Nothing waiting for review.')).toEqual([]);
    oneByText(h.main, 'All 2', 'button').dispatch('click');
    await flush();
    expect(byText(h.main, 'No templates waiting.')).toEqual([]);
    expect(byText(h.main, 'That is the whole queue.')).toHaveLength(1);
  });
});

describe('Review queue summary', () => {
  it('lists each item as a button with name and kind, rev and date, then the whole-queue note', async () => {
    const h = await standard();
    expect(queueButtons(h.main).map((el) => [el.tagName, el.getAttribute('type'), byClass(el, 'queue-name')[0]?.textContent, byClass(el, 'meta')[0]?.textContent])).toEqual([
      ['button', 'button', 'Prompt A', `Prompt ${DOT} rev 1 ${DOT} 2026-12-07 10:00 UTC`],
      ['button', 'button', HOSTILE, `Skill ${DOT} rev 2 ${DOT} 2026-12-07 11:00 UTC`],
      ['button', 'button', 'Skill C', `Skill ${DOT} rev 4 ${DOT} 2026-12-07 12:00 UTC`],
      ['button', 'button', 'AI proposal: update template', `Template ${DOT} rev 3 ${DOT} 2026-12-07 09:00 UTC`],
    ]);
    expect(byTag(h.main, 'img')).toEqual([]);
    expect(byText(h.main, 'That is the whole queue.')).toHaveLength(1);
  });
  it('moves focus to the card heading on a queue click, with no request', async () => {
    const h = await standard();
    const before = h.calls.length;
    queueButtons(h.main)[2]?.dispatch('click');
    await flush();
    expect(h.doc.activeElement?.getAttribute('id')).toBe(`card-${skillC.id}`);
    queueButtons(h.main)[3]?.dispatch('click');
    expect(h.doc.activeElement?.getAttribute('id')).toBe(`card-${proposal.id}`);
    expect(h.calls.length).toBe(before);
  });
  it('shows the existing empty state with no filter and no queue list', async () => {
    const h = await load({ 'GET /api/admin/review': () => json(200, queue([], [])) });
    expect(byText(h.main, 'Nothing waiting for review.')).toHaveLength(1);
    expect(byAttr(h.main, 'href', '#/sync')[0]?.textContent).toBe('Run YouTube sync');
    expect(segButtons(h.main)).toEqual([]);
    expect(queueButtons(h.main)).toEqual([]);
  });
});

describe('Review cards and preview', () => {
  const card = (doc: FakeDocument, id: string): FakeElement => {
    const parent = doc.getElementById(`card-${id}`)?.parent;
    if (parent === undefined || parent === null) throw new Error('no card');
    return parent;
  };
  const preview = (root: FakeElement) => {
    const found = byAttr(root, 'aria-label', 'Preview');
    expect(found).toHaveLength(1);
    return found[0] as FakeElement;
  };
  it('puts kind and In review chips on each card and keeps the existing heading text', async () => {
    const h = await standard();
    const skill = card(h.doc, skillB.id);
    expect(byClass(skill, 'chip').map((el) => [el.textContent, el.getAttribute('class')])).toEqual([['skill', 'chip'], ['In review', 'chip chip-review']]);
    expect(h.doc.getElementById(`card-${skillB.id}`)?.textContent).toBe(`skill: ${HOSTILE}`);
    expect(byClass(card(h.doc, proposal.id), 'chip').map((el) => el.textContent)).toEqual(['template', 'In review']);
  });
  it('shows a text-only preview with kind, name and View on GitHub for skills, and no link or button', async () => {
    const h = await standard();
    const skill = preview(card(h.doc, skillB.id));
    expect(byText(skill, 'How it will look on the site')).toHaveLength(1);
    expect(byClass(skill, 'tile-kind').map((el) => el.textContent)).toEqual(['Skill']);
    expect(byClass(skill, 'preview-name').map((el) => el.textContent)).toEqual([HOSTILE]);
    expect(byTag(skill, 'img')).toEqual([]);
    expect([...byTag(skill, 'a'), ...byTag(skill, 'button')]).toEqual([]);
    const pill = oneByText(skill, 'View on GitHub', 'span');
    expect(pill.getAttribute('aria-hidden')).toBe('true');
    expect(byText(preview(card(h.doc, promptA.id)), 'View on GitHub')).toEqual([]);
    expect(byAttr(card(h.doc, proposal.id), 'aria-label', 'Preview')).toEqual([]);
  });
  it('shows the English description after Show details, or No description yet., and keeps Arabic right to left', async () => {
    const h = await standard({
      [`GET /api/admin/skills/${skillB.id}`]: () => json(200, { item: { descriptionEn: HOSTILE, descriptionAr: '\u0648\u0635\u0641', needsCheck: [] } }),
      [`GET /api/admin/skills/${skillC.id}`]: () => json(200, { item: { descriptionEn: '', descriptionAr: null, needsCheck: [] } }),
    });
    expect(byClass(preview(card(h.doc, skillB.id)), 'preview-desc')).toEqual([]);
    oneByText(card(h.doc, skillB.id), 'Show details', 'button').dispatch('click');
    await flush();
    expect(byClass(preview(card(h.doc, skillB.id)), 'preview-desc').map((el) => el.textContent)).toEqual([HOSTILE]);
    expect([...byClass(preview(card(h.doc, skillB.id)), 'preview-name'), ...byClass(preview(card(h.doc, skillB.id)), 'preview-desc')].map((el) => el.getAttribute('dir'))).toEqual(['auto', 'auto']);
    expect(byTag(h.main, 'img')).toEqual([]);
    expect(byAttr(card(h.doc, skillB.id), 'dir', 'rtl').map((el) => el.textContent)).toEqual(['\u0648\u0635\u0641']);
    oneByText(card(h.doc, skillC.id), 'Show details', 'button').dispatch('click');
    await flush();
    expect(byClass(preview(card(h.doc, skillC.id)), 'preview-desc').map((el) => el.textContent)).toEqual(['No description yet.']);
  });
});
