// @ts-check
// Templates: a small create form, the list, and the shared editor with template-only hints.
/** @import { ApiError } from './lib/api.js' */
/** @import { ScreenCtx } from './lib/dom.js' */
import { setSelects } from './lib/selects.js';
import { createConfirm } from './lib/confirm.js';
import { extLink, focusById, h, mount, safeHref } from './lib/dom.js';
import { fieldText } from './lib/errors.js';
import { editorSelects, refreshEditor, renderEditor } from './lib/editor.js';
import { TEMPLATE_CATEGORIES, TEMPLATE_SLUG, changedFields, descriptors, prepareSave } from './lib/fields.js';
import { formatValue } from './lib/format.js';
import { statusInfo } from './lib/status.js';
import { openButton } from './skills.js';

const STATUSES = ['draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden'];
const PLACEMENTS = ['placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch'];
const SLOTS = [['desktop', 'Desktop (required for Live)'], ['phone', 'Phone (optional)']];
const MIMES = ['image/webp', 'image/png', 'image/jpeg'];
/** @param {unknown} meta */
const mediaFacts = (meta) => plain(meta) && typeof meta.sha256 === 'string'
  ? `${String(meta.mime)}, ${String(meta.bytes)} bytes, ${String(meta.width)} x ${String(meta.height)}, sha256 ${meta.sha256.slice(0, 12)}` : 'No image yet.';
/** @param {unknown} value @returns {value is Record<string, unknown>} */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** @param {Record<string, unknown>} item @param {number} now */
const labelsOf = (item, now) => statusInfo({ kind: 'template', status: String(item.status ?? ''), rev: Number(item.rev ?? 0), showFrom: typeof item.showFrom === 'string' ? item.showFrom : null, hideAfter: typeof item.hideAfter === 'string' ? item.hideAfter : null }, now).labels.join(', ');
/** @param {string} key */
const missingLabel = (key) => key === 'media.desktop' ? 'Desktop screenshot' : key === 'placements' ? 'Placements'
  : descriptors('template').find((field) => field.key === key)?.label ?? key;

/**
 * @param {ScreenCtx} ctx
 * @param {string | null} id
 * @param {(hash: string, message?: string) => Promise<void>} navigate
 */
export async function showTemplates(ctx, id, navigate) {
  if (id !== null) { await showTemplateEditor(ctx, id, navigate); return; }
  /** @type {{ items: Record<string, unknown>[], status: string, selected: string, cursor: string | null, slug: string, kind: string, category: string, slugError: string, creating: boolean }} */
  const state = { items: [], status: '', selected: '', cursor: null, slug: '', kind: 'own', category: TEMPLATE_CATEGORIES[0] ?? 'other', slugError: '', creating: false };
  const paint = () => {
    mount(ctx.doc, ctx.main, h('section', {},
    h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, 'Templates')),
    h('form', { on: { submit: () => { void create(); } } }, h('h2', {}, 'New template'),
      h('label', { for: 'new-slug' }, 'Slug'),
      h('input', { id: 'new-slug', name: 'slug', type: 'text', required: true, maxlength: 64, value: state.slug, 'aria-describedby': state.slugError ? 'new-slug-error' : undefined, on: { change: (info) => { state.slug = info.value; state.slugError = ''; } } }),
      state.slugError ? h('small', { id: 'new-slug-error' }, state.slugError) : null,
      h('label', { for: 'new-kind' }, 'Kind'),
      h('select', { id: 'new-kind', name: 'kind', value: state.kind, on: { change: (info) => { state.kind = info.value; } } }, ['own', 'curated'].map((kind) => h('option', { value: kind }, kind))),
      h('label', { for: 'new-category' }, 'Category'),
      h('select', { id: 'new-category', name: 'category', value: state.category, on: { change: (info) => { state.category = info.value; } } }, TEMPLATE_CATEGORIES.map((category) => h('option', { value: category }, category))),
      h('button', { type: 'button', disabled: state.creating, on: { click: () => { void create(); } } }, 'Create template')),
    h('label', { for: 'template-status' }, 'Status'),
    h('select', { id: 'template-status', name: 'status', value: state.selected, on: { change: (info) => { state.selected = info.value; } } }, h('option', { value: '' }, 'All'), STATUSES.map((status) => h('option', { value: status }, status))),
    h('button', { type: 'button', on: { click: () => { state.status = state.selected; void load(); } } }, 'Apply'),
    state.items.length === 0 ? state.status === '' ? h('p', {}, 'No templates yet. Create one above.')
      : h('p', {}, 'No templates match this filter. ', h('button', { type: 'button', on: { click: () => { state.status = ''; state.selected = ''; void load(); } } }, 'Clear filter'))
      : h('ul', {}, state.items.map((item) => h('li', {}, h('h2', {}, String(item.nameEn ?? item.slug ?? '')),
        h('p', {}, `Kind: ${String(item.kind ?? '')}; category: ${String(item.category ?? '')}`),
        h('p', {}, labelsOf(item, ctx.now())), openButton(`Open ${String(item.nameEn ?? item.slug ?? '')}`, () => { void navigate(`#/templates/${String(item.id ?? '')}`); })))),
    state.cursor === null ? null : h('button', { type: 'button', on: { click: () => { void load(state.cursor); } } }, 'Load more')));
    setSelects(ctx.doc, { 'new-kind': state.kind, 'new-category': state.category, 'template-status': state.selected });
  };
  /** @param {string | null} cursor */
  async function load(cursor = null) {
    const query = new URLSearchParams();
    if (state.status !== '') query.set('status', state.status);
    if (cursor !== null) query.set('cursor', cursor);
    const result = await ctx.api.get(`/api/admin/templates${query.size ? `?${query}` : ''}`);
    if (!result.ok) { ctx.showError(result); return; }
    const data = plain(result.data) ? result.data : {};
    const items = Array.isArray(data.items) ? data.items.filter(plain) : [];
    state.items = cursor === null ? items : [...state.items, ...items];
    state.cursor = typeof data.nextCursor === 'string' ? data.nextCursor : null;
    paint();
  }
  async function create() {
    if (state.creating) return;
    if (!TEMPLATE_SLUG.test(state.slug)) { state.slugError = 'Use lowercase letters, digits and hyphens.'; paint(); focusById(ctx.doc, 'new-slug'); return; }
    state.creating = true; paint();
    try {
      const result = await ctx.api.post('/api/admin/templates', { slug: state.slug, kind: state.kind, category: state.category });
      if (!result.ok) {
        if (result.fields.slug !== undefined) { state.slugError = fieldText(result.fields.slug); paint(); focusById(ctx.doc, 'new-slug'); }
        else ctx.showError(result);
        return;
      }
      const data = plain(result.data) ? result.data : {};
      if (!plain(data.item) || typeof data.item.id !== 'string') return;
      await navigate(`#/templates/${data.item.id}`, 'Created.');
    } finally {
      state.creating = false; paint();
    }
  }
  await load();
}

/** @param {ScreenCtx} ctx @param {string} id @param {(hash: string, message?: string) => Promise<void>} navigate */
async function showTemplateEditor(ctx, id, navigate) {
  const loaded = await ctx.api.get(`/api/admin/templates/${id}`);
  if (!loaded.ok) { ctx.showError(loaded); return; }
  const data = plain(loaded.data) ? loaded.data : {};
  if (!plain(data.item)) return;
  const live = plain(data.live) && Array.isArray(data.live.missing) ? data.live.missing.filter((key) => typeof key === 'string') : [];
  /** @type {{ item: Record<string, unknown>, draft: Record<string, unknown>, errors: Record<string, string>, otherErrors: Record<string, string>, busy: boolean, missing: string[], media: Record<string, unknown>, uploadErrors: Record<string, string>, files: Record<string, Blob> }} */
  const state = { item: data.item, draft: { ...data.item }, errors: {}, otherErrors: {}, busy: false, missing: live, media: plain(data.media) ? data.media : {}, uploadErrors: {}, files: {} };
  const placementsHint = () => PLACEMENTS.some((key) => state.draft[key] === true) ? null : h('p', {}, 'Choose at least one.');
  const previewLink = () => safeHref(state.draft.previewUrl) === null ? h('p', {}, 'No preview link yet.') : extLink(formatValue(state.draft.previewUrl), 'Open preview');
  const confirm = createConfirm({ label: 'Delete', armedLabel: 'Confirm delete', timers: ctx.timers, onConfirm: () => { void remove(); }, onChange: (label) => { paint(); if (label === 'Confirm delete') focusById(ctx.doc, 'confirm-delete'); } });
  const paint = () => {
    mount(ctx.doc, ctx.main, h('section', {},
    h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, String(state.item.nameEn ?? state.item.slug ?? 'Template'))),
    Object.keys(state.otherErrors).length === 0 ? null : h('ul', { id: 'other-errors', tabindex: -1 }, Object.entries(state.otherErrors).map(([key, rule]) => h('li', {}, `${missingLabel(key)}: ${fieldText(rule)}`))),
    state.missing.length === 0 ? null : h('div', { role: 'note' }, h('p', {}, 'Missing for Live:'), h('ul', {}, state.missing.map((key) => h('li', {}, missingLabel(key))))),
    renderEditor({ kind: 'template', item: state.item, draft: state.draft, errors: state.errors, busy: state.busy, now: ctx.now() }, {
      change: (key, value) => { state.draft[key] = value; delete state.errors[key]; refreshEditor(ctx.doc, { kind: 'template', ...state, now: ctx.now() }, key);
        if (PLACEMENTS.includes(key)) { const target = ctx.doc.getElementById('placements-hint'); if (target !== null) mount(ctx.doc, target, placementsHint()); }
        if (key === 'previewUrl') { const target = ctx.doc.getElementById('preview-link'); if (target !== null) mount(ctx.doc, target, previewLink()); } },
      save: () => { void save(); }, transition: (to) => { void transition(to); }, delete: () => confirm.press(),
    }),
    h('p', {}, 'Up to 8 tags: lowercase letters, digits and hyphens.'),
    h('div', { id: 'placements-hint' }, placementsHint()),
    h('div', { id: 'preview-link' }, previewLink()),
    h('p', {}, h('button', { type: 'button', disabled: state.busy, on: { click: () => { void refreshSize(); } } }, 'Refresh size')),
    h('section', {}, h('h2', {}, 'Screenshots'), SLOTS.map(([slot, title]) => h('div', {}, h('h3', {}, title),
      h('p', {}, mediaFacts(state.media[slot])),
      h('label', { for: `file-${slot}` }, `Choose an image for ${slot}`),
      h('input', { id: `file-${slot}`, type: 'file', on: { change: () => { chosen(slot); } }, 'aria-describedby': state.uploadErrors[slot] ? `e-file-${slot}` : undefined }),
      h('button', { type: 'button', disabled: state.busy, on: { click: () => { void upload(slot); } } }, `Upload ${slot}`),
      state.uploadErrors[slot] ? h('small', { id: `e-file-${slot}` }, state.uploadErrors[slot]) : null))),
    confirm.armed() ? h('button', { id: 'confirm-delete', type: 'button', on: { click: () => confirm.press(), keydown: (info) => { if (info.key === 'Escape') { confirm.cancel(); focusById(ctx.doc, 'editor-delete'); } } } }, confirm.label()) : null));
    setSelects(ctx.doc, editorSelects('template', state.draft));
  };
  /** @param {Record<string, string>} fields @param {ApiError} [result] */
  function showFields(fields, result) {
    const placed = (/** @type {string} */ key) => descriptors('template').some((field) => field.key === key) || state.missing.includes(key);
    state.errors = Object.fromEntries(Object.entries(fields).filter(([key]) => placed(key)).map(([key, rule]) => [key, fieldText(rule)]));
    state.otherErrors = Object.fromEntries(Object.entries(fields).filter(([key]) => !placed(key)));
    if (Object.keys(state.otherErrors).length > 0 && result !== undefined) ctx.showError(result);
    paint();
    const first = Object.keys(fields).find(placed);
    focusById(ctx.doc, first === undefined ? 'other-errors' : `f-${first}`);
  }

  /**
   * The file the owner picked for a slot; a repaint empties the input, so the last pick is kept in state.
   * @param {string} slot
   * @returns {Blob | null}
   */
  function chosen(slot) {
    const el = ctx.doc.getElementById(`file-${slot}`);
    const files = el !== null && 'files' in el ? el.files : null;
    const file = typeof files === 'object' && files !== null && 0 in files ? files[0] : null;
    if (file instanceof Blob) state.files[slot] = file;
    return state.files[slot] ?? null;
  }
  /** @param {string} slot @param {string} text */
  function uploadError(slot, text) { state.uploadErrors[slot] = text; paint(); focusById(ctx.doc, `file-${slot}`); }
  /** @param {string} slot */
  async function upload(slot) {
    if (state.busy) return;
    const file = chosen(slot);
    if (file === null) { uploadError(slot, 'Choose a file first.'); return; }
    if (!MIMES.includes(file.type)) { uploadError(slot, 'Use a WebP, PNG or JPEG image.'); return; }
    if (file.size > 409600) { uploadError(slot, 'Too large. Images must be 400 KB or less.'); return; }
    if (ctx.api.putImage === undefined) return;
    state.busy = true; paint();
    try {
      const result = await ctx.api.putImage(`/api/admin/templates/${id}/media/${slot}?rev=${Number(state.item.rev)}`, file, file.type);
      if (!result.ok) {
        const rule = Object.values(result.fields)[0];
        if (result.code === 'conflict') uploadError(slot, 'This template changed. Reload and try again.');
        else if (result.code === 'too_large') uploadError(slot, 'Too large. Images must be 400 KB or less.');
        else if (rule !== undefined) uploadError(slot, fieldText(rule));
        else ctx.showError(result);
        return;
      }
      const body = plain(result.data) ? result.data : {};
      if (plain(body.media)) state.media = body.media;
      delete state.files[slot]; delete state.uploadErrors[slot];
      keep(body.item); ctx.say('Screenshot saved.');
    } finally {
      state.busy = false; paint();
      const first = Object.keys(state.errors)[0];
      if (first !== undefined) focusById(ctx.doc, first === 'approveAnyway' ? 'approve-anyway' : `f-${first}`);
      else if (Object.keys(state.otherErrors).length > 0) focusById(ctx.doc, 'other-errors');
    }
  }
  async function refreshSize() {
    if (state.busy) return;
    state.busy = true; paint();
    try {
      const result = await ctx.api.post(`/api/admin/templates/${id}/download/refresh`, { rev: state.item.rev });
      if (!result.ok) { if (Object.keys(result.fields).length > 0) showFields(result.fields, result); else ctx.showError(result); return; }
      const body = plain(result.data) ? result.data : {};
      keep(plain(body.item) ? { ...body.item } : null, ['downloadBytes']); ctx.say('Download size updated.');
    } finally {
      state.busy = false; paint();
      const first = Object.keys(state.errors)[0];
      if (first !== undefined) focusById(ctx.doc, first === 'approveAnyway' ? 'approve-anyway' : `f-${first}`);
      else if (Object.keys(state.otherErrors).length > 0) focusById(ctx.doc, 'other-errors');
    }
  }
  /**
   * Takes a new item from the server but keeps the owner's unsaved edits (except the keys the server just set).
   * @param {unknown} next
   * @param {string[]} [fresh]
   */
  function keep(next, fresh = []) {
    state.otherErrors = {};
    if (!plain(next)) { paint(); return; }
    const edits = changedFields(state.item, state.draft, descriptors('template').map((field) => field.key).filter((key) => !fresh.includes(key)));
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
    const { fields, errors } = prepareSave('template', state.item, state.draft);
    if (Object.keys(errors).length > 0) { showFields(errors); return; }
    if (Object.keys(fields).length === 0) { ctx.say('No changes to save.'); return; }
    state.busy = true; paint();
    try {
      const result = await ctx.api.patch(`/api/admin/templates/${id}`, { rev: state.item.rev, fields });
      if (!result.ok) { if (Object.keys(result.fields).length > 0) showFields(result.fields, result); else { paint(); ctx.showError(result); } return; }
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
    state.busy = true; paint();
    try {
      const result = await ctx.api.post(`/api/admin/templates/${id}/transition`, { to, rev: state.item.rev });
      if (!result.ok) {
        const required = Object.keys(result.fields).filter((key) => result.fields[key] === 'required');
        if (to === 'approved' && required.length > 0) state.missing = required;
        if (Object.keys(result.fields).length > 0) showFields(result.fields, result); else ctx.showError(result);
        return;
      }
      if (to === 'approved') state.missing = [];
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
      const result = await ctx.api.delete(`/api/admin/templates/${id}`, { rev: state.item.rev });
      if (!result.ok) { ctx.showError(result); return; }
      await navigate('#/templates', 'Deleted.');
    } finally {
      state.busy = false; paint();
      const first = Object.keys(state.errors)[0];
      if (first !== undefined) focusById(ctx.doc, first === 'approveAnyway' ? 'approve-anyway' : `f-${first}`);
      else if (Object.keys(state.otherErrors).length > 0) focusById(ctx.doc, 'other-errors');
    }
  }
  paint();
}
