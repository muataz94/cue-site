// @ts-check
// Overview (13o): what GET /api/admin/overview returns, as text (B104: nothing else).
/** @import { ScreenCtx } from './lib/dom.js' */
import { extLink, focusById, h, mount } from './lib/dom.js';
import { formatUtc } from './lib/format.js';
import { PUBLISH_NOW_URL } from './lib/status.js';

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

/**
 * @param {Overview} state
 */
export function renderOverview(state) {
  return h('div', {},
    h('h1', { id: 'screen-title', tabindex: -1 }, 'Overview'),
    h('table', {},
      h('caption', {}, 'Items by status'),
      h('thead', {}, h('tr', {}, h('th', {}, 'Kind'), STATUSES.map((status) => h('th', {}, status)))),
      h('tbody', {}, KINDS.map((kind) => h('tr', {}, h('th', {}, kind), STATUSES.map((status) => h('td', {}, state.counts[kind]?.[status] ?? 0)))))),
    h('ul', {},
      h('li', {}, `AI proposals waiting: ${state.pendingProposals}`),
      h('li', {}, `Prompts changed since approval: ${state.changedSinceApproval}`),
      h('li', {}, runText('Last YouTube sync', state.lastRuns.youtube ?? null)),
      h('li', {}, runText('Last publish check', state.lastRuns.publish_check ?? null))),
    h('p', {}, 'Approved items reach the site after the next ingest run. ', extLink(PUBLISH_NOW_URL, 'Publish now')));
}

/**
 * @param {ScreenCtx} ctx
 */
export async function showOverview(ctx) {
  const result = await ctx.api.get('/api/admin/overview');
  if (!result.ok) { ctx.showError(result); return; }
  mount(ctx.doc, ctx.main, renderOverview(parseOverview(result.data)));
  focusById(ctx.doc, 'screen-title');
}
