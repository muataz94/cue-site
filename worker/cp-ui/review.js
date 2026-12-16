// @ts-check
// Review queue (13o): pending entities and AI proposals, decided one card at a time.
/** @import { ScreenCtx } from './lib/dom.js' */
import { createConfirm } from './lib/confirm.js';
import { renderDiff } from './lib/diff.js';
import { focusById, h, mount, tableWrap } from './lib/dom.js';
import { fieldText } from './lib/errors.js';
import { formatUtc } from './lib/format.js';
import { statusInfo } from './lib/status.js';

/** @typedef {{ kind: string, id: string, status: string, rev: number, updatedAt: string, summary: string }} Entity */
/**
 * @typedef {{ id: string, kind: string, action: string, targetId: string | null, baseRev: number | null, createdAt: string,
 *   diff: Array<{ field: string, current: unknown, proposed: unknown }>, reason: string | null, tokenLabel: string,
 *   tokenTool: string, tokenActive: boolean, tokenExpiresAt: string | null }} Proposal
 */
/** @typedef {{ needsCheck: string[], writeIt: string[], arabic: Array<{ field: string, value: string }>, noLicence: boolean, noPrompt: boolean, descriptionEn?: string | null }} Detail */
/**
 * @typedef {{ entities: Entity[], changed: string[], proposals: Proposal[], truncated: boolean, details: Record<string, Detail>,
 *   ticked: Record<string, boolean>, notes: Record<string, string>, fieldErrors: Record<string, string>, rejectLabels: Record<string, string>, now: number, inFlight?: Record<string, boolean>, filter?: string }} ReviewState
 */

const DOT = ' \u00B7 ';
const FILTERS = [['all', 'All'], ['prompt', 'Prompts'], ['skill', 'Skills'], ['template', 'Templates']];
/** @param {string} kind */
const label = (kind) => kind.charAt(0).toUpperCase() + kind.slice(1);

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** @param {unknown} value */
const text = (value) => (typeof value === 'string' ? value : '');
/** @param {unknown} value */
const list = (value) => (Array.isArray(value) ? value : []);

/**
 * @param {unknown} data
 * @returns {{ entities: Entity[], changed: string[], proposals: Proposal[], truncated: boolean }}
 */
export function parseReview(data) {
  const body = plain(data) ? data : {};
  const entities = list(body.entities).filter(plain).map((row) => ({
    kind: text(row.kind), id: text(row.id), status: text(row.status), rev: Number(row.rev), updatedAt: text(row.updatedAt), summary: text(row.summary),
  }));
  const changed = list(body.changedSinceApproval).filter(plain).map((row) => text(row.id));
  const proposals = list(body.proposals).filter(plain).map((row) => ({
    id: text(row.id), kind: text(row.kind), action: text(row.action), targetId: typeof row.targetId === 'string' ? row.targetId : null,
    baseRev: typeof row.baseRev === 'number' ? row.baseRev : null, createdAt: text(row.createdAt),
    diff: list(row.diff).filter(plain).map((entry) => ({ field: text(entry.field), current: entry.current, proposed: entry.proposed })),
    reason: typeof row.reason === 'string' ? row.reason : null, tokenLabel: text(row.tokenLabel), tokenTool: text(row.tokenTool),
    tokenActive: row.tokenActive === true, tokenExpiresAt: typeof row.tokenExpiresAt === 'string' ? row.tokenExpiresAt : null,
  }));
  return { entities, changed, proposals, truncated: body.proposalsTruncated === true };
}

/** @type {Readonly<Record<string, string[]>>} */
const AI_FIELDS = Object.freeze({ skill: ['descriptionEn', 'descriptionAr'], template: ['nameEn', 'nameAr', 'descEn', 'descAr'] });

/**
 * @param {string} kind
 * @param {unknown} data
 * @returns {Detail}
 */
export function parseDetail(kind, data) {
  const item = plain(data) && plain(data.item) ? data.item : {};
  const fields = AI_FIELDS[kind] ?? [];
  return {
    needsCheck: list(item.needsCheck).filter((value) => typeof value === 'string'),
    writeIt: fields.filter((field) => item[field] === null || item[field] === ''),
    arabic: Object.entries(item).filter(([field, value]) => /Ar$/.test(field) && typeof value === 'string' && value !== '').map(([field, value]) => ({ field, value: text(value) })),
    noLicence: kind === 'skill' && item.licenseSpdx === null,
    noPrompt: kind === 'prompt' && item.hasPrompt === false,
    descriptionEn: typeof item.descriptionEn === 'string' ? item.descriptionEn : typeof item.descEn === 'string' ? item.descEn : null,
  };
}

/** @param {string} id */
const cardId = (id) => `card-${id}`;

/**
 * @param {ReviewState} state
 * @param {{ showDetails: (id: string) => void, approve: (id: string) => void, reject: (id: string) => void, cancelReject: (id: string) => void,
 *   tick: (id: string, checked: boolean) => void, note: (id: string, value: string) => void, setFilter?: (kind: string) => void, focusCard?: (id: string) => void }} actions
 */
export function renderReview(state, actions) {
  const filter = state.filter ?? 'all';
  /** @param {string} kind */
  const match = (kind) => filter === 'all' || kind === filter;
  const entities = state.entities.filter((row) => match(row.kind));
  const proposals = state.proposals.filter((row) => match(row.kind));
  /** @param {string} kind */
  const count = (kind) => [...state.entities, ...state.proposals].filter((row) => kind === 'all' || row.kind === kind).length;
  /** @param {string} kind @param {boolean} review */
  const chips = (kind, review) => h('div', { class: 'chips' }, h('span', { class: 'chip' }, kind), review ? h('span', { class: 'chip chip-review' }, 'In review') : null);
  /** @param {Entity} entity */
  const preview = (entity) => {
    const description = state.details[entity.id]?.descriptionEn;
    return h('div', { class: 'preview-card', role: 'group', 'aria-label': 'Preview' },
      h('p', { class: 'caption' }, 'How it will look on the site'),
      h('div', { class: 'tile tile--prompts' },
        h('p', { class: 'tile-kind' }, label(entity.kind)),
        h('p', { class: 'preview-name', dir: 'auto' }, entity.summary),
        description === undefined ? null : h('p', { class: description === null || description === '' ? 'preview-desc meta' : 'preview-desc', dir: 'auto' },description === null || description === '' ? 'No description yet.' : description),
        entity.kind === 'skill' ? h('span', { class: 'pill', 'aria-hidden': 'true' }, 'View on GitHub') : null));
  };
  /** @param {string} id @param {string} name @param {string} meta */
  const queueItem = (id, name, meta) => h('li', {}, h('button', { type: 'button', class: 'queue-item', on: { click: () => actions.focusCard?.(id) } },
    h('span', { class: 'queue-name' }, name), h('span', { class: 'meta' }, meta)));
  /** @type {(kind: string, id: string) => boolean} */
  const busy = (kind, id) => state.inFlight?.[`${kind}:${id}`] === true;
  /**
   * @param {string} kind
   * @param {string} id
   * @param {string} text
   */
  const rejectButton = (kind, id, text) => h('button', {
    type: 'button', id: `reject-${id}`, class: 'push-end', disabled: busy(kind, id),
    on: { click: () => actions.reject(id), keydown: (info) => { if (info.key === 'Escape') actions.cancelReject(id); } },
  }, text);
  /** @param {Entity} entity */
  const entityCard = (entity) => {
    const detail = state.details[entity.id];
    const info = statusInfo({ kind: entity.kind, status: entity.status, rev: entity.rev, hasPrompt: detail?.noPrompt === true ? false : undefined }, state.now);
    const error = state.fieldErrors[entity.id];
    const showLicence = entity.kind === 'skill' && (detail?.noLicence === true || error !== undefined);
    return h('section', { class: 'card card-edit' },
      chips(entity.kind, entity.status === 'pending_review'),
      h('h3', { id: cardId(entity.id), tabindex: -1 }, `${entity.kind}: ${entity.summary}`),
      h('p', {}, `Id ${entity.id}, revision ${entity.rev}, updated ${formatUtc(entity.updatedAt)}`),
      h('p', { class: 'status' }, info.labels.join('. ')),
      detail === undefined
        ? h('button', { type: 'button', on: { click: () => actions.showDetails(entity.id) } }, 'Show details')
        : h('div', { class: 'details' },
          detail.needsCheck.length > 0 ? h('ul', {}, detail.needsCheck.map((field) => h('li', {}, `${field} `, h('strong', { class: 'badge' }, 'Check it')))) : null,
          detail.writeIt.length > 0 ? h('ul', {}, detail.writeIt.map((field) => h('li', {}, `${field} `, h('strong', { class: 'badge' }, 'Write it')))) : null,
          detail.arabic.length > 0 ? h('div', { class: 'preview', dir: 'rtl', lang: 'ar' }, detail.arabic.map((entry) => h('p', {}, entry.value))) : null),
      showLicence ? h('div', { class: 'field' },
        h('input', { type: 'checkbox', id: `licence-${entity.id}`, checked: state.ticked[entity.id] === true, 'aria-describedby': error === undefined ? undefined : `licence-error-${entity.id}`, on: { change: (event) => actions.tick(entity.id, event.checked) } }),
        h('label', { for: `licence-${entity.id}` }, 'Approve without a licence'),
        error === undefined ? null : h('p', { id: `licence-error-${entity.id}`, class: 'field-error' }, error)) : null,
      preview(entity),
      h('div', { class: 'actions' },
        info.canApprove ? h('button', { type: 'button', class: 'primary', disabled: busy(entity.kind, entity.id), on: { click: () => actions.approve(entity.id) } }, 'Approve') : null,
        rejectButton(entity.kind, entity.id, state.rejectLabels[entity.id] ?? 'Reject')));
  };
  /** @param {Proposal} proposal */
  const proposalCard = (proposal) => h('section', { class: 'card card-edit' },
    chips(proposal.kind, true),
    h('h3', { id: cardId(proposal.id), tabindex: -1 }, `AI proposal: ${proposal.action} ${proposal.kind}`),
    h('p', {}, `Target ${proposal.targetId ?? '(new item)'}, base revision ${proposal.baseRev === null ? '(none)' : proposal.baseRev}, created ${formatUtc(proposal.createdAt)}`),
    proposal.reason === null ? null : h('p', {}, `Reason: ${proposal.reason}`),
    h('p', {}, `Token: ${proposal.tokenLabel} (${proposal.tokenTool}), expires ${formatUtc(proposal.tokenExpiresAt)}`),
    proposal.tokenActive ? null : h('p', { class: 'warning' }, 'Token revoked or disabled'),
    proposal.tokenActive ? null : h('p', { class: 'warning' }, 'Approve is off: the token that made this proposal is revoked or disabled. You can still reject it.'),
    tableWrap('Proposed changes', renderDiff(proposal.diff)),
    h('div', { class: 'field' },
      h('label', { for: `note-${proposal.id}` }, 'Note (optional)'),
      h('textarea', { id: `note-${proposal.id}`, maxlength: 500, rows: 2, value: state.notes[proposal.id] ?? '', on: { change: (event) => actions.note(proposal.id, event.value) } })),
    h('div', { class: 'actions' },
      proposal.tokenActive === true ? h('button', { type: 'button', class: 'primary', disabled: busy('proposal', proposal.id), on: { click: () => actions.approve(proposal.id) } }, 'Approve') : null,
      rejectButton('proposal', proposal.id, state.rejectLabels[proposal.id] ?? 'Reject')));
  const empty = state.entities.length === 0 && state.proposals.length === 0;
  const all = filter === 'all';
  // A kind filter that matches nothing while other kinds still wait (the all-empty case has its own state above).
  const none = entities.length === 0 && proposals.length === 0;
  const filterName = (FILTERS.find(([kind]) => kind === filter)?.[1] ?? '').toLowerCase();
  return h('div', {},
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', { id: 'screen-title', tabindex: -1 }, 'Review'), h('p', { class: 'subline' }, 'Nothing goes live until you approve it.')),
      empty ? null : h('div', { class: 'seg', role: 'group', 'aria-label': 'Filter by kind' }, FILTERS.map(([kind, name]) => h('button', {
        type: 'button', id: `filter-${kind}`, 'aria-pressed': kind === filter ? 'true' : 'false', on: { click: () => actions.setFilter?.(kind ?? 'all') },
      }, `${name} ${count(kind ?? 'all')}`)))),
    empty ? h('div', { class: 'empty' }, h('h2', { id: 'review-empty', tabindex: -1 }, 'Nothing waiting for review.'), h('a', { href: '#/sync' }, 'Run YouTube sync')) : h('div', { class: 'cols' },
      h('div', { class: 'col-side' },
        h('ul', { class: 'queue' },
          entities.map((row) => queueItem(row.id, row.summary, [label(row.kind), `rev ${row.rev}`, formatUtc(row.updatedAt)].join(DOT))),
          proposals.map((row) => queueItem(row.id, `AI proposal: ${row.action} ${row.kind}`, [label(row.kind), `rev ${row.baseRev ?? '(none)'}`, formatUtc(row.createdAt)].join(DOT)))),
        none ? null : h('p', { class: 'meta' }, 'That is the whole queue.')),
      h('div', { class: 'col-main' },
        none ? h('p', { class: 'empty' }, `No ${filterName} waiting.`) : null,
        entities.length > 0 ? h('section', {}, h('h2', {}, 'Waiting for review'), entities.map(entityCard)) : null,
        all && state.changed.length > 0 ? h('section', {}, h('h2', {}, 'Changed since approval'), h('ul', {}, state.changed.map((id) => h('li', {}, id)))) : null,
        !all && proposals.length === 0 ? null : h('section', {}, h('h2', {}, 'AI proposals'),
          state.truncated ? h('p', { class: 'notice' }, 'Showing the oldest 200 AI proposals. Decide these to see the rest.') : null,
          proposals.length === 0 ? h('p', {}, 'No AI proposals waiting.') : proposals.map(proposalCard)))));
}

/**
 * Loads the queue, renders it into ctx.main and wires the decisions.
 * @param {ScreenCtx} ctx
 */
export async function showReview(ctx) {
  const loaded = await ctx.api.get('/api/admin/review');
  if (!loaded.ok) { ctx.showError(loaded); return; }
  /** @type {Record<string, boolean>} */
  const inFlight = {};
  /** @type {ReviewState} */
  const state = { ...parseReview(loaded.data), details: {}, ticked: {}, notes: {}, fieldErrors: {}, rejectLabels: {}, inFlight, now: ctx.now(), filter: 'all' };
  /** @type {Record<string, ReturnType<typeof createConfirm<unknown>>>} */
  const confirms = {};
  /** @param {string} id */
  const keyFor = (id) => `${state.entities.find((row) => row.id === id)?.kind ?? 'proposal'}:${id}`;
  const badge = () => ctx.setBadge(state.entities.length + state.proposals.length, state.truncated);
  /** Card ids in screen order under the current kind filter. */
  const visible = () => [...state.entities, ...state.proposals].filter((row) => state.filter === 'all' || row.kind === state.filter).map((row) => row.id);
  /** @param {string | null} focusId */
  const paint = (focusId) => {
    mount(ctx.doc, ctx.main, renderReview(state, actions));
    if (focusId !== null) focusById(ctx.doc, focusId);
  };
  /**
   * @param {string} id
   * @param {'approved' | 'rejected'} to
   */
  const decide = async (id, to) => {
    const entity = state.entities.find((row) => row.id === id);
    const key = keyFor(id);
    if (inFlight[key]) return;
    inFlight[key] = true;
    /** @type {string | null} */
    let focusId = null;
    try {
      paint(null);
      const order = visible();
      const result = entity !== undefined
        ? await ctx.api.post(`/api/admin/${entity.kind}s/${encodeURIComponent(entity.id)}/transition`, {
          to, rev: entity.rev, ...(to === 'approved' && entity.kind === 'skill' && state.ticked[id] === true ? { approveAnyway: true } : {}),
        })
        : await ctx.api.post(`/api/admin/proposals/${encodeURIComponent(id)}/${to === 'approved' ? 'approve' : 'reject'}`, (state.notes[id] ?? '') === '' ? {} : { note: state.notes[id] });
      if (!result.ok) {
        if (result.code === 'validation_failed' && result.fields.approveAnyway !== undefined) state.fieldErrors[id] = fieldText(result.fields.approveAnyway);
        ctx.showError(result);
        return;
      }
      state.entities = state.entities.filter((row) => row.id !== id);
      state.proposals = state.proposals.filter((row) => row.id !== id);
      delete state.fieldErrors[id];
      badge();
      ctx.say(to === 'approved' ? 'Approved.' : 'Rejected.');
      const remaining = visible();
      const next = remaining[Math.min(order.indexOf(id), remaining.length - 1)];
      focusId = next !== undefined ? cardId(next) : state.entities.length + state.proposals.length === 0 ? 'review-empty' : 'screen-title';
    } catch {
      ctx.showError({ code: 'internal', retryAfter: null });
    } finally {
      delete inFlight[key];
      paint(focusId);
    }
  };
  /** @param {string} id */
  const confirmFor = (id) => {
    const existing = confirms[id];
    if (existing !== undefined) return existing;
    const created = createConfirm({
      label: 'Reject', armedLabel: 'Confirm reject', timers: ctx.timers,
      onConfirm: () => { void decide(id, 'rejected'); },
      onChange: (label) => { state.rejectLabels[id] = label; paint(`reject-${id}`); },
    });
    confirms[id] = created;
    return created;
  };
  const actions = {
    /** @param {string} id */
    showDetails: async (id) => {
      const entity = state.entities.find((row) => row.id === id);
      if (entity === undefined) return;
      const result = await ctx.api.get(`/api/admin/${entity.kind}s/${encodeURIComponent(entity.id)}`);
      if (!result.ok) { ctx.showError(result); return; }
      state.details[id] = parseDetail(entity.kind, result.data);
      paint(cardId(id));
    },
    /** @param {string} id */
    approve: (id) => { void decide(id, 'approved'); },
    /** @param {string} id */
    reject: (id) => { if (!inFlight[keyFor(id)]) confirmFor(id).press(); },
    /** @param {string} id */
    cancelReject: (id) => confirmFor(id).cancel(),
    /** @param {string} id @param {boolean} checked */
    tick: (id, checked) => { state.ticked[id] = checked; },
    /** @param {string} id @param {string} value */
    note: (id, value) => { state.notes[id] = value; },
    /** @param {string} kind */
    setFilter: (kind) => { state.filter = kind; paint(`filter-${kind}`); },
    /** @param {string} id */
    focusCard: (id) => focusById(ctx.doc, cardId(id)),
  };
  badge();
  paint('screen-title');
}
