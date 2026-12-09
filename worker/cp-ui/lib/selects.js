// @ts-check
/** @import { Doc } from './dom.js' */
/** @param {Doc} doc @param {Record<string, unknown>} values */
export function setSelects(doc, values) {
  for (const [id, value] of Object.entries(values)) {
    const el = doc.getElementById(id);
    if (el !== null) el.value = value === null || value === undefined ? '' : String(value);
  }
}
