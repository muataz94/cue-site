// @ts-check
// YouTube sync (13o): run a sync, see the last runs, and the two YouTube settings.
/** @import { ScreenCtx } from './lib/dom.js' */
import { createConfirm } from './lib/confirm.js';
import { focusById, h, mount, tableWrap } from './lib/dom.js';
import { formatUtc } from './lib/format.js';

/** @typedef {{ startedAt: string, status: string, source: string, found: number, added: number, updated: number, errorCode: string | null }} Run */
/** @typedef {{ runs: Run[], autoPublish: boolean, reapprove: boolean, running: boolean, armed: boolean, reapproveArmed?: boolean }} SyncState */

export const AUTO_PUBLISH_WARNING = 'Owner decision: keep this off. When on, new Shorts with a PROMPT: block are approved without review.';

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {unknown} data
 * @returns {Run[]}
 */
export function parseRuns(data) {
  const items = plain(data) && Array.isArray(data.items) ? data.items : [];
  return items.filter(plain).map((row) => ({
    startedAt: String(row.started_at ?? ''), status: String(row.status ?? ''), source: String(row.source ?? ''),
    found: Number(row.found ?? 0), added: Number(row.added ?? 0), updated: Number(row.updated ?? 0),
    errorCode: typeof row.error_code === 'string' ? row.error_code : null,
  }));
}

/**
 * @param {unknown} data
 * @returns {{ autoPublish: boolean, reapprove: boolean }}
 */
export function parseSettings(data) {
  const settings = plain(data) && plain(data.settings) ? data.settings : {};
  return { autoPublish: settings.youtubeAutoPublish === true, reapprove: settings.youtubeReapproveOnEdit === true };
}

/**
 * @param {string} name
 * @param {unknown} run
 */
function runLine(name, run) {
  if (!plain(run)) return `${name}: no result`;
  const error = typeof run.errorCode === 'string' ? `, error ${run.errorCode}` : '';
  return `${name}: ${String(run.status)}, found ${Number(run.found)}, added ${Number(run.added)}, updated ${Number(run.updated)}${error}`;
}

/**
 * @param {SyncState} state
 * @param {{ sync: () => void, autoPublish: (checked: boolean) => void, confirmAutoPublish: () => void, cancelAutoPublish: () => void, reapprove: (checked: boolean) => void, confirmReapprove?: () => void, cancelReapprove?: () => void }} actions
 */
export function renderSync(state, actions) {
  return h('div', {},
    h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, 'YouTube sync'),
      h('div', { class: 'page-actions' }, h('button', { type: 'button', id: 'sync-now', class: 'primary', disabled: state.running, on: { click: actions.sync } }, state.running ? 'Syncing...' : 'Sync now'))),
    h('h2', {}, 'Recent runs'),
    state.runs.length === 0 ? h('p', { class: 'empty' }, 'No sync runs yet.') : tableWrap('Last 50 runs', h('table', {},
      h('caption', {}, 'Last 50 runs'),
      h('thead', {}, h('tr', {}, ['Started', 'Source', 'Status', 'Found', 'Added', 'Updated', 'Error'].map((name) => h('th', {}, name)))),
      h('tbody', {}, state.runs.map((run) => h('tr', {}, h('td', {}, formatUtc(run.startedAt)), h('td', {}, run.source), h('td', {}, run.status),
        h('td', {}, run.found), h('td', {}, run.added), h('td', {}, run.updated), h('td', {}, run.errorCode ?? '')))))),
    h('h2', {}, 'Settings'),
    h('p', { class: 'warning' }, AUTO_PUBLISH_WARNING),
    h('div', { class: 'field' },
      h('input', { type: 'checkbox', id: 'youtube-auto-publish', checked: state.autoPublish, on: { change: (event) => actions.autoPublish(event.checked) } }),
      h('label', { for: 'youtube-auto-publish' }, 'Approve new Shorts automatically (youtube.auto_publish)'),
      state.armed ? h('button', { type: 'button', id: 'confirm-turn-on', on: { click: actions.confirmAutoPublish, keydown: (event) => { if (event.key === 'Escape') actions.cancelAutoPublish(); } } }, 'Confirm turn on') : null),
    h('div', { class: 'field' },
      h('p', { class: 'warning' }, 'When off, edits to approved Shorts reach the site without a new review.'),
      h('input', { type: 'checkbox', id: 'youtube-reapprove', checked: state.reapprove, on: { change: (event) => actions.reapprove(event.checked) } }),
      h('label', { for: 'youtube-reapprove' }, 'Ask again when an approved prompt changes (youtube.reapprove_on_edit)'),
      state.reapproveArmed ? h('button', { type: 'button', id: 'confirm-turn-off', on: { click: () => actions.confirmReapprove?.(), keydown: (event) => { if (event.key === 'Escape') actions.cancelReapprove?.(); } } }, 'Confirm turn off') : null));
}

/**
 * @param {ScreenCtx} ctx
 */
export async function showSync(ctx) {
  const [runs, settings] = [await ctx.api.get('/api/admin/sync/runs'), await ctx.api.get('/api/admin/settings')];
  if (!runs.ok) { ctx.showError(runs); return; }
  if (!settings.ok) { ctx.showError(settings); return; }
  /** @type {SyncState} */
  const state = { runs: parseRuns(runs.data), ...parseSettings(settings.data), running: false, armed: false, reapproveArmed: false };
  /** @param {string | null} focusId */
  const paint = (focusId) => {
    mount(ctx.doc, ctx.main, renderSync(state, actions));
    if (focusId !== null) focusById(ctx.doc, focusId);
  };
  /**
   * @param {string} key
   * @param {'0' | '1'} value
   * @param {string} focusId
   */
  const patch = async (key, value, focusId) => {
    const result = await ctx.api.patch('/api/admin/settings', { key, value });
    if (!result.ok) ctx.showError(result);
    else Object.assign(state, parseSettings(result.data));
    paint(focusId);
  };
  const turnOn = createConfirm({
    label: 'off', armedLabel: 'armed', timers: ctx.timers,
    onConfirm: () => { void patch('youtube.auto_publish', '1', 'youtube-auto-publish'); },
    onChange: (label) => { state.armed = label === 'armed'; paint(state.armed ? 'confirm-turn-on' : null); },
  });
  const turnOff = createConfirm({
    label: 'off', armedLabel: 'armed', timers: ctx.timers,
    onConfirm: () => { void patch('youtube.reapprove_on_edit', '0', 'youtube-reapprove'); },
    onChange: (label) => { state.reapproveArmed = label === 'armed'; paint(state.reapproveArmed ? 'confirm-turn-off' : null); },
  });
  const actions = {
    sync: async () => {
      state.running = true;
      paint('sync-now');
      const result = await ctx.api.post('/api/admin/sync/youtube', {});
      state.running = false;
      if (!result.ok) { ctx.showError(result); paint('sync-now'); return; }
      const body = plain(result.data) ? result.data : {};
      ctx.say(`${runLine('YouTube', body.youtube)}. ${runLine('Publish check', body.publishCheck)}.`);
      const fresh = await ctx.api.get('/api/admin/sync/runs');
      if (fresh.ok) state.runs = parseRuns(fresh.data);
      paint('sync-now');
    },
    /** @param {boolean} checked */
    autoPublish: (checked) => {
      if (checked) { if (!turnOn.armed()) turnOn.press(); else paint('confirm-turn-on'); return; }
      turnOn.cancel();
      void patch('youtube.auto_publish', '0', 'youtube-auto-publish');
    },
    confirmAutoPublish: () => { if (turnOn.armed()) turnOn.press(); },
    cancelAutoPublish: () => turnOn.cancel(),
    /** @param {boolean} checked */
    reapprove: (checked) => {
      if (!checked) { if (!turnOff.armed()) turnOff.press(); else paint('confirm-turn-off'); return; }
      turnOff.cancel();
      void patch('youtube.reapprove_on_edit', '1', 'youtube-reapprove');
    },
    confirmReapprove: () => { if (turnOff.armed()) turnOff.press(); },
    cancelReapprove: () => turnOff.cancel(),
  };
  paint('screen-title');
}
