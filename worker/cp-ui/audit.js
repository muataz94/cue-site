// @ts-check
// Audit log (13o): newest first, 50 per page, optional exact target filter.
/** @import { ScreenCtx } from './lib/dom.js' */
import { focusById, h, mount, tableWrap } from './lib/dom.js';
import { fieldText } from './lib/errors.js';
import { formatUtc } from './lib/format.js';

/** @typedef {{ id: number, at: string, actor: string, action: string, kind: string | null, targetId: string | null, detail: unknown }} Entry */
/** @typedef {{ items: Entry[], nextCursor: number | null, target: string, error: string | null }} AuditState */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {unknown} data
 * @returns {{ items: Entry[], nextCursor: number | null }}
 */
export function parseAudit(data) {
  const body = plain(data) ? data : {};
  const items = (Array.isArray(body.items) ? body.items : []).filter(plain).map((row) => ({
    id: Number(row.id), at: String(row.at ?? ''), actor: String(row.actor ?? ''), action: String(row.action ?? ''),
    kind: typeof row.kind === 'string' ? row.kind : null, targetId: typeof row.targetId === 'string' ? row.targetId : null, detail: row.detail,
  }));
  return { items, nextCursor: typeof body.nextCursor === 'number' ? body.nextCursor : null };
}

/**
 * The admin API client accepts only URL-safe characters; encode the ones encodeURIComponent leaves.
 * @param {string} value
 */
const encode = (value) => encodeURIComponent(value).replace(/[!'()*~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * @param {string} target
 * @param {number | null} cursor
 */
export const auditPath = (target, cursor) => {
  const query = [target === '' ? '' : `target=${encode(target)}`, cursor === null ? '' : `cursor=${cursor}`].filter((part) => part !== '').join('&');
  return query === '' ? '/api/admin/audit' : `/api/admin/audit?${query}`;
};

/**
 * @param {AuditState} state
 * @param {{ filter: (values: Record<string, string>) => void, clear: () => void, more: () => void }} actions
 */
export function renderAudit(state, actions) {
  return h('div', {},
    h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, 'Audit log')),
    h('form', { class: 'filter', on: { submit: (event) => actions.filter(event.values) } },
      h('label', { for: 'audit-target' }, 'Target id'),
      h('input', { id: 'audit-target', name: 'target', type: 'text', required: true, maxlength: 64, value: state.target, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': state.error === null ? undefined : 'audit-target-error', 'aria-invalid': state.error === null ? undefined : 'true' }),
      state.error === null ? null : h('p', { id: 'audit-target-error', class: 'field-error' }, state.error),
      h('button', { type: 'submit', class: 'primary' }, 'Filter'),
      h('button', { type: 'button', on: { click: actions.clear } }, 'Clear filter')),
    state.items.length === 0
      ? h('p', { class: 'empty' }, state.target === '' ? 'No audit entries yet.' : 'No audit entries match this filter.')
      : tableWrap('Audit entries, newest first', h('table', {},
        h('caption', {}, 'Audit entries, newest first'),
        h('thead', {}, h('tr', {}, ['Time', 'Actor', 'Action', 'Kind', 'Target', 'Detail'].map((name) => h('th', {}, name)))),
        h('tbody', {}, state.items.map((entry) => h('tr', {}, h('td', {}, formatUtc(entry.at)), h('td', {}, entry.actor), h('td', {}, entry.action),
          h('td', {}, entry.kind ?? ''), h('td', {}, entry.targetId ?? ''), h('td', {}, h('pre', {}, String(JSON.stringify(entry.detail))))))))),
    state.nextCursor === null ? null : h('button', { type: 'button', id: 'audit-more', on: { click: actions.more } }, 'Load more'));
}

/**
 * @param {ScreenCtx} ctx
 */
export async function showAudit(ctx) {
  /** @type {AuditState} */
  const state = { items: [], nextCursor: null, target: '', error: null };
  /** @param {string | null} focusId */
  const paint = (focusId) => {
    mount(ctx.doc, ctx.main, renderAudit(state, actions));
    if (focusId !== null) focusById(ctx.doc, focusId);
  };
  /**
   * @param {string} target
   * @param {number | null} cursor
   */
  const load = async (target, cursor) => {
    const result = await ctx.api.get(auditPath(target, cursor));
    if (!result.ok) { ctx.showError(result); return false; }
    const page = parseAudit(result.data);
    state.items = cursor === null ? page.items : [...state.items, ...page.items];
    state.nextCursor = page.nextCursor;
    state.target = target;
    return true;
  };
  const actions = {
    /** @param {Record<string, string>} values */
    filter: async (values) => {
      const target = (values.target ?? '').trim();
      if (target === '') { state.error = fieldText('required'); paint('audit-target'); return; }
      state.error = null;
      if (await load(target, null)) paint('screen-title');
    },
    clear: async () => { state.error = null; if (await load('', null)) paint('audit-target'); },
    more: async () => { if (state.nextCursor !== null && await load(state.target, state.nextCursor)) paint('audit-more'); },
  };
  if (!(await load('', null))) return;
  paint('screen-title');
}
