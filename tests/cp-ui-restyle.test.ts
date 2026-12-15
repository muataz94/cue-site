// CP-REDESIGN P4: every screen uses the shared page head, wrapped tables and at most one primary action.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { FakeDocument, byTag, elements, type FakeElement } from './helpers/fake-dom';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const SK = 'sk_00000000000000000000000001';
const TP = 'tp_00000000000000000000000002';
const RESPONSES: Record<string, unknown> = {
  '/api/admin/review': {
    entities: [{ kind: 'skill', id: SK, status: 'pending_review', rev: 1, updatedAt: '2026-12-07T10:00:00Z', summary: 'Skill A' }], changedSinceApproval: [], proposalsTruncated: false,
    proposals: [{ id: 'pr_00000000000000000000000003', kind: 'template', action: 'update', targetId: TP, baseRev: 3, createdAt: '2026-12-07T09:00:00Z', diff: [{ field: 'nameEn', current: 'Old', proposed: 'New' }], reason: null, tokenLabel: 'Laptop', tokenTool: 'codex', tokenActive: true, tokenExpiresAt: null }],
  },
  '/api/admin/audit': { items: [{ id: 1, at: '2026-12-07T10:00:00Z', actor: 'owner', action: 'transition', kind: null, targetId: null, detail: null }], nextCursor: null },
  '/api/admin/sync/runs': { items: [{ started_at: '2026-12-07T06:00:00Z', status: 'ok', source: 'youtube', found: 1, added: 0, updated: 0 }] },
  [`/api/admin/skills/${SK}`]: { item: { id: SK, displayName: 'Skill A', status: 'draft', rev: 1 } },
  [`/api/admin/templates/${TP}`]: { item: { id: TP, nameEn: 'Template B', status: 'draft', rev: 1 } },
};

async function render(hash: string) {
  const doc = new FakeDocument();
  for (const [tag, id] of [['nav', 'nav'], ['div', 'banner'], ['div', 'status'], ['main', 'main']] as const) {
    const el = doc.createElement(tag);
    el.setAttribute('id', id);
    doc.body.append(el);
  }
  const fetchFn = async (url: string) => new Response(JSON.stringify(RESPONSES[url] ?? {}), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const app = createApp({ doc, fetchFn, timers: { set: () => 0, clear: () => undefined }, now: () => Date.parse('2026-12-07T12:00:00Z') });
  await app.start(hash);
  const main = doc.getElementById('main');
  if (main === null) throw new Error('no main');
  return { doc, main };
}
const classes = (el: FakeElement) => (el.getAttribute('class') ?? '').split(' ');

const SCREENS: Array<[string, string]> = [
  ['#/prompts', 'Prompts'], ['#/skills', 'Skills'], [`#/skills/${SK}`, 'Skill A'], ['#/templates', 'Templates'], [`#/templates/${TP}`, 'Template B'],
  ['#/sync', 'YouTube sync'], ['#/ai-access', 'AI access'], ['#/settings', 'Settings'], ['#/audit', 'Audit log'],
];

describe('restyled screens', () => {
  it.each(SCREENS)('%s has one page head with the existing h1, at most one primary action and no style attribute', async (hash, title) => {
    const { doc, main } = await render(hash);
    const heads = elements(main).filter((el) => classes(el).includes('page-head'));
    expect(heads).toHaveLength(1);
    expect(byTag(heads[0] as FakeElement, 'h1').map((el) => [el.getAttribute('id'), el.textContent])).toEqual([['screen-title', title]]);
    expect(elements(main).filter((el) => classes(el).some((name) => name === 'primary' || name === 'btn-primary')).length).toBeLessThanOrEqual(1);
    expect(elements(doc.body).filter((el) => el.hasAttribute('style'))).toEqual([]);
  });

  it.each([...SCREENS, ['#/overview', 'Overview'], ['#/review', 'Review']])('%s keeps every table in a labelled, focusable scroll region', async (hash) => {
    const { main } = await render(hash);
    for (const table of byTag(main, 'table')) {
      const wrap = table.parent;
      const caption = byTag(table, 'caption')[0]?.textContent;
      expect(caption).toBeTruthy();
      expect([wrap?.getAttribute('class'), wrap?.getAttribute('role'), wrap?.getAttribute('tabindex'), wrap?.getAttribute('aria-label')]).toEqual(['table-wrap', 'region', '0', caption]);
    }
  });

  it('renders the sync, audit and review tables the fixtures produce', async () => {
    for (const [hash, count] of [['#/sync', 1], ['#/audit', 1], ['#/review', 1], ['#/overview', 1]] as const) {
      expect(byTag((await render(hash)).main, 'table'), hash).toHaveLength(count);
    }
  });
});
