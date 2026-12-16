// @ts-check
// Prompt list controls use only the owner-editable category override and transitions.
/** @import { ScreenCtx } from './lib/dom.js' */
import { setSelects } from './lib/selects.js';
import { h, mount } from './lib/dom.js';
import { PROMPT_CATEGORIES } from './lib/fields.js';
import { statusInfo } from './lib/status.js';

const STATUSES = ['draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden'];
/** @param {unknown} value @returns {value is Record<string, unknown>} */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {{ items: Record<string, unknown>[], status: string, nextCursor: string | null, selected?: string, overrides?: Record<string, string>, now?: number }} state
 * @param {{ status: (value: string) => void, apply: () => void, more: () => void, category: (id: string, value: string) => void, save: (id: string) => void, transition: (id: string, to: string) => void, clear: () => void }} actions
 */
export function renderPrompts(state, actions) {
  return h('section', {}, h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, 'Prompts')),
    h('label', { for: 'prompt-status' }, 'Status'),
    h('select', { id: 'prompt-status', name: 'status', value: state.selected ?? state.status, on: { change: (info) => actions.status(info.value) } },
      h('option', { value: '' }, 'All'), STATUSES.map((status) => h('option', { value: status }, status))),
    h('button', { type: 'button', on: { click: actions.apply } }, 'Apply'),
    state.items.length === 0 ? state.status === ''
      ? h('p', {}, 'No prompts yet. They appear after the next YouTube sync. ', h('a', { href: '#/sync' }, 'Run YouTube sync'))
      : h('p', {}, 'No prompts match this filter. ', h('button', { type: 'button', on: { click: actions.clear } }, 'Clear filter'))
      : h('ul', {}, state.items.map((item) => {
        const id = String(item.videoId ?? item.id ?? '');
        const status = String(item.status ?? '');
        const labels = statusInfo({ kind: 'prompt', status, rev: Number(item.rev ?? 0), hasPrompt: item.hasPrompt === true, changedSinceApproval: item.changedSinceApproval === true || (item.hasPrompt === true && item.approvedSha256 !== null && item.approvedSha256 !== undefined && item.approvedSha256 !== item.promptSha256) }, state.now ?? 0).labels;
        return h('li', {}, h('h2', {}, String(item.title ?? id)), h('p', {}, `Video ID: ${id}`), h('p', {}, labels.join(', ')), h('p', {}, `Category: ${String(item.category ?? '')}; override: ${String(item.categoryOverride ?? '(none)')}`),
          h('label', { for: `category-${id}` }, 'Category override'),
          h('select', { id: `category-${id}`, name: 'categoryOverride', value: state.overrides?.[id] ?? item.categoryOverride ?? '', on: { change: (info) => actions.category(id, info.value) } },
            h('option', { value: '' }, '(none)'), PROMPT_CATEGORIES.map((category) => h('option', { value: category }, category))),
          h('button', { type: 'button', on: { click: () => actions.save(id) } }, 'Save category'),
          status === 'approved' || status === 'published' ? h('button', { type: 'button', on: { click: () => actions.transition(id, 'hidden') } }, 'Hide') : null,
          status === 'hidden' ? h('button', { type: 'button', on: { click: () => actions.transition(id, 'approved') } }, 'Unhide') : null);
      })),
    state.nextCursor === null ? null : h('button', { type: 'button', on: { click: actions.more } }, 'Load more'));
}

/** @param {ScreenCtx} ctx */
export async function showPrompts(ctx) {
  /** @type {{ items: Record<string, unknown>[], status: string, nextCursor: string | null, selected: string, overrides: Record<string, string>, now: number }} */
  const state = { items: [], status: '', nextCursor: null, selected: '', overrides: {}, now: ctx.now() };
  const paint = () => {
    mount(ctx.doc, ctx.main, renderPrompts(state, actions));
    setSelects(ctx.doc, promptSelects(state));
  };
  /** @param {string | null} cursor */
  async function load(cursor = null) {
    const query = new URLSearchParams();
    if (state.status !== '') query.set('status', state.status);
    if (cursor !== null) query.set('cursor', cursor);
    const result = await ctx.api.get(`/api/admin/prompts${query.size ? `?${query}` : ''}`);
    if (!result.ok) { ctx.showError(result); return; }
    const data = plain(result.data) ? result.data : {};
    const items = Array.isArray(data.items) ? data.items.filter(plain) : [];
    state.items = cursor === null ? items : [...state.items, ...items];
    state.nextCursor = typeof data.nextCursor === 'string' ? data.nextCursor : null;
    paint();
  }
  /** @param {string} id @param {Record<string, unknown>} next */
  function replace(id, next) { state.items = state.items.map((item) => String(item.videoId ?? item.id) === id ? next : item); paint(); }
  /** @param {string} id */
  function row(id) { return state.items.find((item) => String(item.videoId ?? item.id) === id); }
  const actions = {
    /** @param {string} value */ status: (value) => { state.selected = value; },
    apply: () => { state.status = state.selected; void load(); },
    more: () => { if (state.nextCursor !== null) void load(state.nextCursor); },
    /** @param {string} id @param {string} value */ category: (id, value) => { state.overrides[id] = value; },
    /** @param {string} id */ save: async (id) => {
      const item = row(id); if (item === undefined) return;
      const value = state.overrides[id] ?? item.categoryOverride ?? '';
      const result = await ctx.api.patch(`/api/admin/prompts/${id}`, { rev: item.rev, fields: { categoryOverride: value === '' ? null : value } });
      if (!result.ok) { ctx.showError(result); return; }
      if (plain(result.data) && plain(result.data.item)) replace(id, result.data.item);
      delete state.overrides[id]; ctx.say('Saved.');
    },
    /** @param {string} id @param {string} to */ transition: async (id, to) => {
      const item = row(id); if (item === undefined) return;
      const result = await ctx.api.post(`/api/admin/prompts/${id}/transition`, { to, rev: item.rev });
      if (!result.ok) { ctx.showError(result); return; }
      if (plain(result.data) && plain(result.data.item)) replace(id, result.data.item);
      ctx.say(to === 'hidden' ? 'Hidden.' : 'Unhidden.');
    },
    clear: () => { state.status = ''; state.selected = ''; void load(); },
  };
  await load();
}

/** @param {{ selected: string, items: Record<string, unknown>[], overrides: Record<string, string> }} state */
export function promptSelects(state) {
  return Object.fromEntries([['prompt-status', state.selected], ...state.items.map((item) => {
    const id = String(item.videoId ?? item.id ?? '');
    return [`category-${id}`, state.overrides[id] ?? item.categoryOverride ?? ''];
  })]);
}
