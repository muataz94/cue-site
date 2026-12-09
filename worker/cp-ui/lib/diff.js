// @ts-check
// The proposal diff table (13o): field, current and proposed values, all as text.
import { h } from './dom.js';
import { formatValue, isArField } from './format.js';

/** @typedef {{ field: string, current: unknown, proposed: unknown }} DiffRow */

/**
 * @param {unknown} field
 * @param {unknown} value
 */
const cell = (field, value) => h('td', typeof field === 'string' && isArField(field) ? { dir: 'rtl', lang: 'ar' } : {}, formatValue(value));

/**
 * @param {DiffRow[]} rows
 */
export function renderDiff(rows) {
  return h('table', { class: 'diff' },
    h('caption', {}, 'Proposed changes'),
    h('thead', {}, h('tr', {}, h('th', {}, 'Field'), h('th', {}, 'Current'), h('th', {}, 'Proposed'))),
    h('tbody', {}, rows.map((row) => h('tr', {}, h('th', {}, String(row.field)), cell(row.field, row.current), cell(row.field, row.proposed)))));
}
