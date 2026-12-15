// @ts-check
// Skills are imported from GitHub, then edited through the owner field allowlist.
/** @import { ApiError } from './lib/api.js' */
/** @import { ScreenCtx } from './lib/dom.js' */
import { setSelects } from './lib/selects.js';
import { createConfirm } from './lib/confirm.js';
import { focusById, h, mount } from './lib/dom.js';
import { fieldText } from './lib/errors.js';
import { editorSelects, refreshEditor, renderEditor } from './lib/editor.js';
import { changedFields, descriptors, prepareSave, validGithubRepoUrl } from './lib/fields.js';
import { formatUtc } from './lib/format.js';
import { statusInfo } from './lib/status.js';

const STATUSES = ['draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden'];
/** @param {unknown} value @returns {value is Record<string, unknown>} */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * A row's Open control: a button, because safeHref in dom.js refuses hash links with ids (owner decision).
 * @param {string} label
 * @param {() => void} go
 */
export const openButton = (label, go) => h('button', { type: 'button', on: { click: go } }, label);

/**
 * @param {ScreenCtx} ctx
 * @param {string | null} id
 * @param {(hash: string, message?: string) => Promise<void>} navigate
 */
export async function showSkills(ctx, id, navigate) {
  if (id !== null) { await showSkillEditor(ctx, id, navigate); return; }
  /** @type {{ items: Record<string, unknown>[], status: string, selected: string, cursor: string | null, url: string, urlError: string, importing: boolean }} */
  const state = { items: [], status: '', selected: '', cursor: null, url: '', urlError: '', importing: false };
  const paint = () => {
    mount(ctx.doc, ctx.main, h('section', {},
    h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, 'Skills')),
    h('form', { on: { submit: () => { void importSkill(); } } },
      h('label', { for: 'skill-url' }, 'GitHub repository URL'),
      h('input', { id: 'skill-url', name: 'url', type: 'url', required: true, maxlength: 300, value: state.url, 'aria-describedby': state.urlError ? 'skill-url-error' : undefined, on: { change: (info) => { state.url = info.value; state.urlError = ''; } } }),
      state.urlError ? h('small', { id: 'skill-url-error' }, state.urlError) : null,
      h('button', { type: 'button', disabled: state.importing, on: { click: () => { void importSkill(); } } }, 'Import')),
    h('label', { for: 'skill-status' }, 'Status'),
    h('select', { id: 'skill-status', name: 'status', value: state.selected, on: { change: (info) => { state.selected = info.value; } } }, h('option', { value: '' }, 'All'), STATUSES.map((status) => h('option', { value: status }, status))),
    h('button', { type: 'button', on: { click: () => { state.status = state.selected; void load(); } } }, 'Apply'),
    state.items.length === 0 ? h('p', {}, state.status === '' ? 'No skills yet. Import one from a GitHub link above.' : 'No skills match this filter.') :
      h('ul', {}, state.items.map((item) => h('li', {}, h('h2', {}, String(item.displayName ?? '')),
        h('p', {}, `${String(item.repoOwner ?? '')}/${String(item.repoName ?? '')}`),
        h('p', {}, statusInfo({ kind: 'skill', status: String(item.status ?? ''), rev: Number(item.rev ?? 0), factsStatus: typeof item.factsStatus === 'string' ? item.factsStatus : undefined }, ctx.now()).labels.join(', ')),
        h('p', {}, `Updated: ${formatUtc(item.updatedAt)}`), openButton(`Open ${String(item.displayName ?? '')}`, () => { void navigate(`#/skills/${String(item.id ?? '')}`); })))),
    state.cursor === null ? null : h('button', { type: 'button', on: { click: () => { void load(state.cursor); } } }, 'Load more')));
    setSelects(ctx.doc, { 'skill-status': state.selected });
  };
  /** @param {string | null} cursor */
  async function load(cursor = null) {
    const query = new URLSearchParams();
    if (state.status !== '') query.set('status', state.status);
    if (cursor !== null) query.set('cursor', cursor);
    const result = await ctx.api.get(`/api/admin/skills${query.size ? `?${query}` : ''}`);
    if (!result.ok) { ctx.showError(result); return; }
    const data = plain(result.data) ? result.data : {};
    const items = Array.isArray(data.items) ? data.items.filter(plain) : [];
    state.items = cursor === null ? items : [...state.items, ...items];
    state.cursor = typeof data.nextCursor === 'string' ? data.nextCursor : null;
    paint();
  }
  async function importSkill() {
    if (state.importing) return;
    if (!validGithubRepoUrl(state.url)) { state.urlError = 'Not a GitHub repository link.'; paint(); focusById(ctx.doc, 'skill-url'); return; }
    state.importing = true; paint();
    try {
      const result = await ctx.api.post('/api/admin/skills/import', { url: state.url });
      if (!result.ok) {
        if (result.fields.url !== undefined) { state.urlError = fieldText(result.fields.url); paint(); focusById(ctx.doc, 'skill-url'); }
        else ctx.showError(result);
        return;
      }
      const data = plain(result.data) ? result.data : {};
      const skill = plain(data.skill) ? data.skill : null;
      if (skill === null || typeof skill.id !== 'string') return;
      await navigate(`#/skills/${skill.id}`, 'Imported. Check the fields marked Check it.');
    } finally {
      state.importing = false; paint();
    }
  }
  await load();
}

/** @param {ScreenCtx} ctx @param {string} id @param {(hash: string, message?: string) => Promise<void>} navigate */
async function showSkillEditor(ctx, id, navigate) {
  const loaded = await ctx.api.get(`/api/admin/skills/${id}`);
  if (!loaded.ok) { ctx.showError(loaded); return; }
  const data = plain(loaded.data) ? loaded.data : {};
  if (!plain(data.item)) return;
  /** @type {{ item: Record<string, unknown>, draft: Record<string, unknown>, errors: Record<string, string>, otherErrors: Record<string, string>, busy: boolean, approveAnyway: boolean }} */
  const state = { item: data.item, draft: { ...data.item }, errors: {}, otherErrors: {}, busy: false, approveAnyway: false };
  const confirm = createConfirm({ label: 'Delete', armedLabel: 'Confirm delete', timers: ctx.timers, onConfirm: () => { void remove(); }, onChange: (label) => { paint(); if (label === 'Confirm delete') focusById(ctx.doc, 'confirm-delete'); } });
  const paint = () => {
    mount(ctx.doc, ctx.main, h('section', {},
    h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, String(state.item.displayName ?? 'Skill'))),
    Object.keys(state.otherErrors).length === 0 ? null : h('ul', { id: 'other-errors', tabindex: -1 }, Object.entries(state.otherErrors).map(([key, rule]) => h('li', {}, `${key}: ${fieldText(rule)}`))),
    renderEditor({ kind: 'skill', item: state.item, draft: state.draft, errors: state.errors, busy: state.busy, now: ctx.now() }, {
      change: (key, value) => { state.draft[key] = value; delete state.errors[key]; refreshEditor(ctx.doc, { kind: 'skill', ...state, now: ctx.now() }, key); },
      save: () => { void save(); }, transition: (to) => { void transition(to); }, delete: () => confirm.press(),
    }),
    state.item.licenseSpdx === null ? h('div', {}, h('label', { for: 'approve-anyway' }, 'Approve without a licence'),
      h('input', { id: 'approve-anyway', name: 'approveAnyway', type: 'checkbox', checked: state.approveAnyway, on: { change: (info) => { state.approveAnyway = info.checked; } } }),
      state.errors.approveAnyway ? h('small', { id: 'e-approveAnyway' }, state.errors.approveAnyway) : null) : null,
    confirm.armed() ? h('button', { id: 'confirm-delete', type: 'button', on: { click: () => confirm.press(), keydown: (info) => { if (info.key === 'Escape') { confirm.cancel(); focusById(ctx.doc, 'editor-delete'); } } } }, confirm.label()) : null));
    setSelects(ctx.doc, editorSelects('skill', state.draft));
  };
  /** @param {Record<string, string>} fields @param {ApiError} [result] */
  function showFields(fields, result) {
    const placed = (/** @type {string} */ key) => descriptors('skill').some((field) => field.key === key) || key === 'approveAnyway';
    state.errors = Object.fromEntries(Object.entries(fields).filter(([key]) => placed(key)).map(([key, rule]) => [key, fieldText(rule)]));
    state.otherErrors = Object.fromEntries(Object.entries(fields).filter(([key]) => !placed(key)));
    if (Object.keys(state.otherErrors).length > 0 && result !== undefined) ctx.showError(result);
    paint();
    const first = Object.keys(fields).find(placed);
    focusById(ctx.doc, first === undefined ? 'other-errors' : first === 'approveAnyway' ? 'approve-anyway' : `f-${first}`);
  }

  /** @param {unknown} next */
  function keep(next) {
    state.otherErrors = {};
    if (!plain(next)) { paint(); return; }
    const edits = changedFields(state.item, state.draft, descriptors('skill').map((field) => field.key));
    state.item = next; state.draft = { ...next, ...edits }; paint();
  }
  /** @param {unknown} response */
  function accept(response) {
    state.otherErrors = {};
    const body = plain(response) ? response : {};
    if (plain(body.item)) { state.item = body.item; state.draft = { ...body.item }; state.errors = {}; paint(); }
  }
  async function save() {
    if (state.busy) return;
    state.otherErrors = {};
    const { fields, errors } = prepareSave('skill', state.item, state.draft);
    if (Object.keys(errors).length > 0) { showFields(errors); return; }
    if (Object.keys(fields).length === 0) { ctx.say('No changes to save.'); return; }
    state.busy = true; paint();
    try {
      const result = await ctx.api.patch(`/api/admin/skills/${id}`, { rev: state.item.rev, fields });
      if (!result.ok) { if (Object.keys(result.fields).length > 0) showFields(result.fields, result); else ctx.showError(result); return; }
      accept(result.data); ctx.say('Saved.');
    } finally {
      state.busy = false; paint();
      const first = Object.keys(state.errors)[0];
      if (first !== undefined) focusById(ctx.doc, first === 'approveAnyway' ? 'approve-anyway' : `f-${first}`);
      else if (Object.keys(state.otherErrors).length > 0) focusById(ctx.doc, 'other-errors');
    }
  }
  /** @param {string} to */
  async function transition(to) {
    if (state.busy) return;
    state.otherErrors = {};
    const body = { to, rev: state.item.rev, ...(to === 'approved' && state.approveAnyway ? { approveAnyway: true } : {}) };
    state.busy = true; paint();
    try {
      const result = await ctx.api.post(`/api/admin/skills/${id}/transition`, body);
      if (!result.ok) { if (Object.keys(result.fields).length > 0) showFields(result.fields, result); else ctx.showError(result); return; }
      const data = plain(result.data) ? result.data : {};
      keep(data.item); ctx.say(to === 'hidden' ? 'Hidden.' : to === 'approved' ? 'Approved.' : 'Updated.');
    } finally {
      state.busy = false; paint();
      const first = Object.keys(state.errors)[0];
      if (first !== undefined) focusById(ctx.doc, first === 'approveAnyway' ? 'approve-anyway' : `f-${first}`);
      else if (Object.keys(state.otherErrors).length > 0) focusById(ctx.doc, 'other-errors');
    }
  }
  async function remove() {
    if (state.busy) return;
    if (ctx.api.delete === undefined) return;
    state.busy = true; paint();
    try {
      const result = await ctx.api.delete(`/api/admin/skills/${id}`, { rev: state.item.rev });
      if (!result.ok) { ctx.showError(result); return; }
      await navigate('#/skills', 'Deleted.');
    } finally {
      state.busy = false; paint();
      const first = Object.keys(state.errors)[0];
      if (first !== undefined) focusById(ctx.doc, first === 'approveAnyway' ? 'approve-anyway' : `f-${first}`);
      else if (Object.keys(state.otherErrors).length > 0) focusById(ctx.doc, 'other-errors');
    }
  }
  paint();
}
