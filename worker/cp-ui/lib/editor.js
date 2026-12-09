// @ts-check
// Pure descriptor-based editor tree; the screen owns requests and state.
/** @import { Doc } from './dom.js' */
import { h, mount } from './dom.js';
import { OPTION_LABELS, descriptors, tagsFromText, tagsToText } from './fields.js';
import { formatBaghdad, formatValue } from './format.js';
import { statusInfo } from './status.js';

/**
 * @param {{ kind: string, item: Record<string, unknown>, draft: Record<string, unknown>, errors: Record<string, string>, busy: boolean, now?: number }} state
 * @param {{ change: (key: string, value: unknown) => void, save: () => void, transition: (to: string) => void, delete: () => void }} actions
 */
export function renderEditor(state, actions) {
  const fields = descriptors(state.kind);
  const status = String(state.item.status ?? '');
  const transitions = status === 'draft' ? [['Send to review', 'pending_review']]
    : status === 'pending_review' ? [['Approve', 'approved'], ['Reject', 'rejected'], ['Back to draft', 'draft']]
      : status === 'approved' || status === 'published' ? [['Hide', 'hidden']]
        : status === 'hidden' ? [['Unhide', 'approved']]
          : status === 'rejected' ? [['Back to draft', 'draft']] : [];
  const facts = ['id', 'repoOwner', 'repoName', 'repoId', 'stars', 'forks', 'pushedAt', 'archived', 'isFork', 'factsStatus', 'factsFetchedAt'];
  return h('section', {},
    h('p', {}, statusInfo({ kind: state.kind, status, rev: Number(state.item.rev ?? 0), factsStatus: typeof state.item.factsStatus === 'string' ? state.item.factsStatus : undefined, showFrom: typeof state.item.showFrom === 'string' ? state.item.showFrom : null, hideAfter: typeof state.item.hideAfter === 'string' ? state.item.hideAfter : null }, state.now ?? 0).labels.join(', ')),
    h('form', { on: { submit: actions.save } }, fields.map((field) => {
      const value = state.draft[field.key];
      const attrs = { id: `f-${field.key}`, name: field.key, ...(field.ar ? { dir: 'rtl', lang: 'ar' } : {}), ...(field.maxlength ? { maxlength: field.maxlength } : {}), ...(field.rows ? { rows: field.rows } : {}), ...(state.errors[field.key] ? { 'aria-describedby': `e-${field.key}` } : {}) };
      const input = field.type === 'textarea' ? h('textarea', { ...attrs, value: value ?? '', on: { change: (info) => actions.change(field.key, info.value) } })
        : field.type === 'select' ? h('select', { ...attrs, value: value ?? '', on: { change: (info) => actions.change(field.key, info.value) } }, (field.options ?? []).map((option) => h('option', { value: option }, OPTION_LABELS[option] ?? option)))
          : h('input', { ...attrs, type: field.type === 'checkbox' ? 'checkbox' : field.type === 'number' ? 'number' : field.type === 'url' ? 'url' : 'text', placeholder: field.type === 'datetime' ? '2026-12-31T09:00:00Z' : undefined, value: field.type === 'tags' && Array.isArray(value) ? tagsToText(value) : value ?? '', checked: field.type === 'checkbox' ? value === true : undefined, on: { change: (info) => actions.change(field.key, field.type === 'checkbox' ? info.checked : field.type === 'tags' ? tagsFromText(info.value) : field.type === 'number' ? info.value.trim() === '' ? null : Number(info.value) : info.value) } });
      const sourceKey = field.key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
      const needsCheck = Array.isArray(state.item.needsCheck) && state.item.needsCheck.includes(sourceKey);
      return h('div', {}, h('label', { for: `f-${field.key}` }, field.label), needsCheck ? h('small', {}, 'Check it') : null, input,
        h('div', { id: `x-${field.key}` }, fieldExtras(state, field)));
    }), h('button', { type: 'button', disabled: state.busy, on: { click: actions.save } }, 'Save')),
    h('div', {}, transitions.map(([label, to]) => h('button', { type: 'button', disabled: state.busy, on: { click: () => actions.transition(to) } }, label)),
      state.kind === 'prompt' ? null : h('button', { id: 'editor-delete', type: 'button', disabled: state.busy, on: { click: actions.delete } }, 'Delete')),
    h('section', {}, h('h2', {}, 'Read only'), h('ul', {}, facts.filter((key) => Object.hasOwn(state.item, key)).map((key) => h('li', {}, `${key}: ${formatValue(state.item[key])}`)))),
    h('section', { id: 'arabic-preview', dir: 'rtl', lang: 'ar' }, arabicPreview(state)),
  );
}

/** @param {string} kind @param {Record<string, unknown>} draft */
export function editorSelects(kind, draft) {
  return Object.fromEntries(descriptors(kind).filter((field) => field.type === 'select').map((field) => [`f-${field.key}`, draft[field.key] ?? '']));
}

/** @typedef {Parameters<typeof renderEditor>[0]} EditorState */
/** @param {EditorState} state @param {ReturnType<typeof descriptors>[number]} field */
export function fieldExtras(state, field) {
  const value = state.draft[field.key];
  const date = field.type === 'datetime' && typeof value === 'string' ? formatBaghdad(value) : '';
  return [
    state.kind === 'skill' && (field.key === 'descriptionEn' || field.key === 'descriptionAr') && (value === null || value === '') ? h('small', {}, 'Write it') : null,
    date ? h('small', {}, `Baghdad time: ${date}`) : null,
    field.key === 'hideAfter' && typeof value === 'string' && typeof state.draft.showFrom === 'string' && value !== '' && state.draft.showFrom !== '' && value <= state.draft.showFrom ? h('small', {}, 'Hide after must be later than Show from.') : null,
    state.errors[field.key] ? h('small', { id: `e-${field.key}` }, state.errors[field.key]) : null,
  ];
}
/** @param {EditorState} state */
export function arabicPreview(state) {
  return [h('h2', {}, 'Arabic preview'), ...(state.kind === 'skill' ? [h('p', {}, formatValue(state.draft.descriptionAr))] : [h('p', {}, formatValue(state.draft.nameAr)), h('p', {}, formatValue(state.draft.descAr))])];
}
/** @param {Doc} doc @param {EditorState} state @param {string} key */
export function refreshEditor(doc, state, key) {
  const keys = key === 'showFrom' || key === 'hideAfter' ? ['showFrom', 'hideAfter'] : [key];
  for (const field of descriptors(state.kind).filter((field) => keys.includes(field.key))) {
    const target = doc.getElementById(`x-${field.key}`);
    if (target !== null) mount(doc, target, fieldExtras(state, field));
    doc.getElementById(`f-${field.key}`)?.setAttribute('aria-describedby', state.errors[field.key] ? `e-${field.key}` : '');
  }
  const preview = doc.getElementById('arabic-preview');
  if (preview !== null) mount(doc, preview, arabicPreview(state));
}
