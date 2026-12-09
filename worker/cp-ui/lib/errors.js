// @ts-check
// Fixed banner texts by error code (13o P7). The server message is never shown.
import { h } from './dom.js';

/** @typedef {{ code: string, retryAfter: number | null }} ErrorLike */

/** @type {Readonly<Record<string, string>>} */
const TEXT = Object.freeze({
  unauthorized: 'Your session has ended. Reload the page to sign in again.',
  access_denied: 'Access denied. Check you are signed in with the owner account.',
  forbidden: 'This account cannot use the control panel.',
  not_found: 'This item no longer exists. Reload the list.',
  conflict: 'This item changed elsewhere. Reload to see the latest version.',
  validation_failed: 'Check the fields marked below.',
  too_large: 'Too large. Images must be 400 KB or less.',
  upstream_unavailable: 'GitHub or YouTube did not answer. Try again later.',
  internal: 'Something went wrong on the server. Try again.',
  network: 'Could not reach the control panel. Check your connection.',
});

/** @type {Readonly<Record<string, string>>} */
const FIELD_TEXT = Object.freeze({
  required: 'Required.', too_long: 'Too long.', invalid: 'Not a valid value.', taken: 'Already used by another item.',
  unknown_key: 'This field cannot be changed here.', not_allowed: 'This change is not allowed from the current status.',
  not_found: 'Not found on GitHub, or private.',
});

const RELOAD = new Set(['unauthorized', 'access_denied', 'not_found', 'conflict']);

/**
 * @param {ErrorLike} error
 * @returns {{ text: string, reload: boolean }}
 */
export function bannerFor(error) {
  if (error.code === 'rate_limited') {
    const seconds = error.retryAfter;
    return { text: seconds === null ? 'Too many requests. Try again in a few minutes.' : `Too many requests. Try again in ${seconds} seconds.`, reload: false };
  }
  return { text: Object.hasOwn(TEXT, error.code) ? TEXT[error.code] ?? TEXT.internal ?? '' : TEXT.internal ?? '', reload: RELOAD.has(error.code) };
}

/**
 * @param {string} rule
 * @returns {string}
 */
export const fieldText = (rule) => (Object.hasOwn(FIELD_TEXT, rule) ? FIELD_TEXT[rule] : undefined) ?? 'Not a valid value.';

/**
 * @param {ErrorLike} error
 * @param {{ onReload: () => void, onDismiss: () => void }} actions
 */
export function renderBanner(error, actions) {
  const banner = bannerFor(error);
  return h('div', { class: 'banner' },
    h('p', {}, h('strong', {}, 'Error: '), banner.text),
    banner.reload ? h('button', { type: 'button', on: { click: actions.onReload } }, 'Reload') : null,
    h('button', { type: 'button', on: { click: actions.onDismiss } }, 'Dismiss'));
}
