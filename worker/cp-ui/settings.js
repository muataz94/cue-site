// @ts-check
// Settings (13p 6.5, P21): only the keys that are not on the YouTube sync screen.
/** @import { ScreenCtx } from './lib/dom.js' */
import { createConfirm } from './lib/confirm.js';
import { focusById, h, mount } from './lib/dom.js';

// Nothing in worker/src reads skills/templates auto_publish yet (S-5), so the warning is the owner decision only.
const WARNING = 'Owner decision: keep this off.';
const AUTO = [
  { key: 'skills.auto_publish', field: 'skillsAutoPublish', id: 'setting-skills-auto-publish', label: 'Auto-publish new skills', help: 'When on, new skills skip your review.' },
  { key: 'templates.auto_publish', field: 'templatesAutoPublish', id: 'setting-templates-auto-publish', label: 'Auto-publish new templates', help: 'When on, new templates skip your review.' },
];
/** @param {unknown} value @returns {value is Record<string, unknown>} */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** @param {ScreenCtx} ctx */
export async function showSettings(ctx) {
  /** @type {{ settings: Record<string, unknown> }} */
  const state = { settings: {} };
  const confirms = new Map(AUTO.map((item) => [item.key, createConfirm({
    label: 'idle', armedLabel: 'armed', timers: ctx.timers,
    onConfirm: () => { void save(item.key, '1'); },
    onChange: (label) => { paint(); if (label === 'armed') focusById(ctx.doc, `confirm-${item.id}`); },
  })]));
  const paint = () => mount(ctx.doc, ctx.main, h('section', {},
    h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, 'Settings')),
    AUTO.map((item) => {
      const confirm = confirms.get(item.key);
      const armed = confirm?.armed() === true;
      return h('div', {},
        h('input', { id: item.id, name: item.key, type: 'checkbox', checked: state.settings[item.field] === true, on: { change: (info) => {
          if (!info.checked) { confirm?.cancel(); void save(item.key, '0'); return; }
          if (!armed) confirm?.press();
        } } }),
        h('label', { for: item.id }, item.label),
        h('p', {}, item.help),
        armed ? h('p', { role: 'alert' }, WARNING) : null,
        armed ? h('button', { type: 'button', id: `confirm-${item.id}`, on: { click: () => confirm?.press(), keydown: (info) => { if (info.key === 'Escape') confirm?.cancel(); } } }, 'Confirm turn on') : null);
    }),
    h('div', {},
      h('input', { id: 'setting-ai-drafting', name: 'ai.drafting', type: 'checkbox', checked: state.settings.aiDrafting === 'workers_ai', on: { change: (info) => { void save('ai.drafting', info.checked ? 'workers_ai' : 'off'); } } }),
      h('label', { for: 'setting-ai-drafting' }, 'AI drafting'),
      h('p', {}, 'When on, Workers AI drafts skill text; drafts are marked Check it and still need your review.')),
    h('p', {}, 'YouTube settings are on the YouTube sync screen. ', h('a', { href: '#/sync' }, 'Open YouTube sync'))));
  /** @param {unknown} data */
  function accept(data) { if (plain(data) && plain(data.settings)) state.settings = data.settings; paint(); }
  /** @param {string} key @param {string} value */
  async function save(key, value) {
    const result = await ctx.api.patch('/api/admin/settings', { key, value });
    if (!result.ok) { paint(); ctx.showError(result); return; }
    accept(result.data); ctx.say('Saved.');
  }
  const loaded = await ctx.api.get('/api/admin/settings');
  if (!loaded.ok) { ctx.showError(loaded); return () => undefined; }
  accept(loaded.data);
  return () => { for (const confirm of confirms.values()) confirm.cancel(); };
}
