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
 * An ISO time as "HH:MM UTC"; anything else as "(none)".
 * @param {unknown} iso
 * @returns {string}
 */
export function formatUtcTime(iso) {
  const full = formatUtc(iso);
  return full === '(none)' ? full : full.slice(11);
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A UTC day as "Tuesday, 15 December", from a clock value in ms.
 * @param {number} now
 * @returns {string}
 */
export function formatDay(now) {
  const date = new Date(now);
  return `${DAYS[date.getUTCDay()]}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/**
 * Arabic content fields (nameAr, descAr, descriptionAr) are shown right to left.
 * @param {string} field
 */
export const isArField = (field) => /Ar$/.test(field);

/** @param {string} value */
export function formatBaghdad(value) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value)) return '';
  const time = Date.parse(value);
  if (!Number.isFinite(time) || new Date(time).toISOString().replace('.000Z', 'Z') !== value) return '';
  return `${new Date(time + 3 * 3600000).toISOString().slice(0, 16).replace('T', ' ')} (UTC+3)`;
}
