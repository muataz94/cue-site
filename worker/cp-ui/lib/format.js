// @ts-check
// Pure text formatting for the CP UI (13o): every API value becomes plain text.

/**
 * @param {unknown} value
 * @returns {string}
 */
export function formatValue(value) {
  if (value === null || value === undefined) return '(empty)';
  if (typeof value === 'string') return value;
  return String(JSON.stringify(value));
}

/**
 * An ISO time as "YYYY-MM-DD HH:MM UTC"; anything else as "(none)".
 * @param {unknown} iso
 * @returns {string}
 */
export function formatUtc(iso) {
  if (typeof iso !== 'string') return '(none)';
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  return match === null ? '(none)' : `${match[1]} ${match[2]} UTC`;
}

/**
 * Arabic content fields (nameAr, descAr, descriptionAr) are shown right to left.
 * @param {string} field
 */
export const isArField = (field) => /Ar$/.test(field);
