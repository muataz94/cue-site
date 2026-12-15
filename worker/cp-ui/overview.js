// @ts-check
// Overview (13o): what GET /api/admin/overview returns, as text (B104: nothing else).
/** @import { ScreenCtx } from './lib/dom.js' */
import { parseAudit } from './audit.js';
import { extLink, focusById, h, mount } from './lib/dom.js';
import { formatDay, formatUtc, formatUtcTime } from './lib/format.js';
import { PUBLISH_NOW_URL } from './lib/status.js';
import { parseReview } from './review.js';

/** @typedef {{ counts: Record<string, Record<string, number>>, lastRuns: Record<string, Record<string, unknown> | null>, pendingProposals: number, changedSinceApproval: number }} Overview */

const KINDS = ['prompts', 'skills', 'templates'];
const STATUSES = ['draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden'];

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {unknown} data
 * @returns {Overview}
 */
export function parseOverview(data) {
  const body = plain(data) ? data : {};
  const counts = plain(body.counts) ? body.counts : {};
  const runs = plain(body.lastRuns) ? body.lastRuns : {};
  /** @type {Record<string, Record<string, number>>} */
  const table = {};
  for (const kind of KINDS) {
    const row = counts[kind];
    table[kind] = {};
    for (const status of STATUSES) table[kind][status] = plain(row) && typeof row[status] === 'number' ? row[status] : 0;
  }
  /** @type {Record<string, Record<string, unknown> | null>} */
  const lastRuns = {};
  for (const source of ['youtube', 'publish_check']) {
    const run = runs[source];
    lastRuns[source] = plain(run) ? run : null;
  }
  return { counts: table, lastRuns, pendingProposals: Number(body.pendingProposals ?? 0), changedSinceApproval: Number(body.changedSinceApproval ?? 0) };
}

/**
 * @param {string} name
 * @param {Record<string, unknown> | null} run
 */
const runText = (name, run) => (run === null ? `${name}: no runs yet` : `${name}: ${String(run.status ?? '')} at ${formatUtc(run.started_at)}, found ${Number(run.found ?? 0)}, added ${Number(run.added ?? 0)}, updated ${Number(run.updated ?? 0)}`);

const DOT = '\u00B7';
const LABELS = /** @type {Record<string, string>} */ ({ prompts: 'Prompts', skills: 'Skills', templates: 'Templates' });

/** @typedef {{ title: string, meta: string[] }} FirstItem */
/** @typedef {{ now?: number, first?: FirstItem | null, activity?: Array<{ action: string, at: string }> | null }} OverviewView */

/**
 * The first waiting item from GET /api/admin/review (entities, then AI proposals), or null.
 * @param {unknown} data
 * @returns {FirstItem | null}
 */
export function firstItem(data) {
  const queue = parseReview(data);
  const entity = queue.entities[0];
  /** @param {string} kind @param {number | null} rev */
  const meta = (kind, rev) => [kind, rev === null || !Number.isFinite(rev) ? '' : `revision ${rev}`].filter((part) => part !== '');
  if (entity !== undefined) return { title: entity.summary, meta: meta(entity.kind, entity.rev) };
  const proposal = queue.proposals[0];
  return proposal === undefined ? null : { title: `AI proposal: ${proposal.action} ${proposal.kind}`, meta: meta(proposal.kind, proposal.baseRev) };
}

/** @param {Overview} state */
const health = (state) => {
  const runs = [state.lastRuns.youtube ?? null, state.lastRuns.publish_check ?? null];
  if (runs.some((run) => run?.status === 'error')) return 'last run had an error, see YouTube sync';
  return runs.every((run) => run?.status === 'ok' || run?.status === 'no_change') ? 'everything is running' : 'no runs yet';
};

/** @param {Record<string, unknown> | null} run */
const syncPill = (run) => {
  const ran = `Sync ran ${formatUtcTime(run?.started_at)}`;
  const [dot, text] = run === null ? ['dot', 'no runs yet'] : run.status === 'error' ? ['dot dot-error', `Error ${DOT} ${ran}`] : ['dot dot-ok', ran];
  return h('span', { class: 'pill-status' }, h('span', { class: dot, 'aria-hidden': 'true' }), text);
};

/** @param {number} count @param {FirstItem | null} first */
const hero = (count, first) => {
  if (count === 0) return h('section', { class: 'card card-hero' }, h('p', { class: 'caption' }, 'Review queue'), h('p', { class: 'hero-title' }, 'Nothing is waiting for you.'));
  return h('section', { class: 'card card-hero' },
    h('p', { class: 'caption' }, `Needs your review ${DOT} ${count} ${count === 1 ? 'item' : 'items'}`),
    first === null ? null : h('p', { class: 'hero-title' }, first.title),
    first === null || first.meta.length === 0 ? null : h('p', { class: 'meta' }, first.meta.join(` ${DOT} `)),
    h('div', { class: 'actions' },
      h('a', { class: 'btn btn-primary', href: '#/review' }, 'Review now'),
      first !== null && count > 1 ? h('a', { class: 'btn btn-on-hero', href: '#/review' }, 'See the queue') : null));
};

/** @param {OverviewView['activity']} activity */
const recent = (activity) => h('section', { class: 'card' }, h('h2', {}, 'Recent activity'),
  activity === null || activity === undefined ? h('p', { class: 'empty' }, 'Could not load recent activity.')
    : activity.length === 0 ? h('p', { class: 'empty' }, 'No audit entries yet.')
      : h('ul', {}, activity.map((entry) => h('li', {}, entry.action, ' ', h('span', { class: 'meta' }, formatUtcTime(entry.at))))));

/**
 * @param {Overview} state
 * @param {OverviewView} [view]
 */
export function renderOverview(state, view = {}) {
  const count = KINDS.reduce((sum, kind) => sum + (state.counts[kind]?.pending_review ?? 0), 0) + state.pendingProposals;
  const publish = extLink(PUBLISH_NOW_URL, 'Publish now');
  publish.attrs.class = 'btn btn-primary';
  return h('div', {},
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', { id: 'screen-title', tabindex: -1 }, 'Overview'), h('p', { class: 'subline' }, `${formatDay(view.now ?? 0)} ${DOT} ${health(state)}`)),
      h('div', { class: 'page-actions' }, syncPill(state.lastRuns.youtube ?? null), h('a', { class: 'btn', href: '#/sync' }, 'Sync now'), publish)),
    h('div', { class: 'cols' },
      h('div', { class: 'col-main' },
        hero(count, view.first ?? null),
        h('div', { class: 'tiles-wrap' }, h('div', { class: 'tiles' }, KINDS.map((kind) => h('div', { class: `tile tile--${kind}` },
          h('p', { class: 'tile-kind' }, LABELS[kind]),
          h('p', { class: 'tile-number' }, state.counts[kind]?.published ?? 0),
          h('p', { class: 'tile-caption' }, `live ${DOT} ${state.counts[kind]?.pending_review ?? 0} in review`))))),
        h('section', { class: 'card' }, h('h2', {}, 'All items by status'),
          h('div', { class: 'table-wrap', role: 'region', tabindex: 0, 'aria-label': 'Items by status' }, h('table', {},
            h('caption', {}, 'Items by status'),
            h('thead', {}, h('tr', {}, h('th', {}, 'Kind'), STATUSES.map((status) => h('th', {}, status)))),
            h('tbody', {}, KINDS.map((kind) => h('tr', {}, h('th', {}, kind), STATUSES.map((status) => h('td', {}, state.counts[kind]?.[status] ?? 0))))))),
          h('ul', {},
            h('li', {}, `AI proposals waiting: ${state.pendingProposals}`),
            h('li', {}, `Prompts changed since approval: ${state.changedSinceApproval}`)))),
      h('div', { class: 'col-side' },
        h('section', { class: 'card' }, h('h2', {}, 'Runs by itself'),
          h('ul', {},
            h('li', {}, runText('Last YouTube sync', state.lastRuns.youtube ?? null)),
            h('li', {}, runText('Last publish check', state.lastRuns.publish_check ?? null))),
          h('p', { class: 'meta' }, 'Approved items reach the site after the next ingest run.')),
        recent(view.activity))));
}

/**
 * Overview loads its counts, the review queue (hero item, owner decision) and the first audit page (Recent activity).
 * Only the overview GET is required; the other two degrade inside their cards without a banner.
 * @param {ScreenCtx} ctx
 */
export async function showOverview(ctx) {
  const [result, queue, log] = await Promise.all([ctx.api.get('/api/admin/overview'), ctx.api.get('/api/admin/review'), ctx.api.get('/api/admin/audit')]);
  if (!result.ok) { ctx.showError(result); return; }
  mount(ctx.doc, ctx.main, renderOverview(parseOverview(result.data), {
    now: ctx.now(),
    first: queue.ok ? firstItem(queue.data) : null,
    activity: log.ok ? parseAudit(log.data).items.slice(0, 5) : null,
  }));
  focusById(ctx.doc, 'screen-title');
}
