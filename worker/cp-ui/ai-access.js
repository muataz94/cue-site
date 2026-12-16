// @ts-check
// AI access (13p 6.4): per-tool tokens. P25: the one-time secret lives only in this screen's state.
/** @import { ScreenCtx, VNode } from './lib/dom.js' */
import { setSelects } from './lib/selects.js';
import { createConfirm } from './lib/confirm.js';
import { extLink, focusById, h, mount } from './lib/dom.js';
import { fieldText } from './lib/errors.js';
import { formatUtc } from './lib/format.js';

const TOOLS = [['claude_code', 'Claude Code'], ['codex', 'Codex CLI'], ['opencode', 'OpenCode'], ['gemini_cli', 'Gemini CLI']];
const SCOPES = [['read', 'Read only'], ['draft', 'Read and propose']];
const GUIDE = 'https://github.com/muataz94/cue-site/blob/main/docs/ai-access.md';
/** @param {unknown} value @returns {value is Record<string, unknown>} */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** @param {Record<string, unknown>} token @param {number} now */
const stateOf = (token, now) => token.revokedAt !== null && token.revokedAt !== undefined ? 'Revoked'
  : Date.parse(String(token.expiresAt)) <= now ? 'Expired' : token.enabled === true ? 'Active' : 'Disabled';

/**
 * @param {ScreenCtx} ctx
 * @param {(text: string) => Promise<boolean>} copyText
 * @param {() => boolean} [alive]
 * @returns {Promise<() => void>} cleanup that app.js calls before the next screen renders
 */
export async function showAiAccess(ctx, copyText, alive = () => true) {
  /** @type {{ tokens: Record<string, unknown>[], tool: string, label: string, scope: string, errors: Record<string, string>, creating: boolean, secret: string | null }} */
  const state = { tokens: [], tool: 'claude_code', label: '', scope: 'read', errors: {}, creating: false, secret: null };
  /** @type {Map<string, ReturnType<typeof createConfirm>>} */
  const revokes = new Map();
  /** @param {string} id */
  const revokeFor = (id) => {
    const existing = revokes.get(id);
    if (existing !== undefined) return existing;
    const confirm = createConfirm({ label: 'Revoke', armedLabel: 'Confirm revoke', timers: ctx.timers, onConfirm: () => { void revoke(id); }, onChange: () => paint() });
    revokes.set(id, confirm);
    return confirm;
  };
  /** @param {string} key @param {string} text @param {VNode} control */
  const labelled = (key, text, control) => [h('label', { for: `token-${key}` }, text), control, state.errors[key] ? h('small', { id: `e-token-${key}` }, state.errors[key]) : null];
  /** @param {string} key */
  const described = (key) => (state.errors[key] ? `e-token-${key}` : undefined);
  const paint = () => {
    if (!alive()) return;
    const now = ctx.now();
    mount(ctx.doc, ctx.main, h('section', {},
      h('div', { class: 'page-head' }, h('h1', { id: 'screen-title', tabindex: -1 }, 'AI access')),
      h('p', {}, 'Tokens let AI tools read Cue and propose drafts. Nothing an AI tool sends goes live without your approval.'),
      h('p', {}, extLink(GUIDE, 'Setup guide for AI clients')),
      h('form', { on: { submit: () => { void create(); } } }, h('h2', {}, 'Create a token'),
        labelled('tool', 'Tool', h('select', { id: 'token-tool', name: 'tool', value: state.tool, 'aria-describedby': described('tool'), on: { change: (info) => { state.tool = info.value; } } }, TOOLS.map(([value, text]) => h('option', { value }, text)))),
        labelled('label', 'Label', h('input', { id: 'token-label', name: 'label', type: 'text', required: true, maxlength: 40, value: state.label, 'aria-describedby': described('label'), on: { change: (info) => { state.label = info.value; } } })),
        labelled('scope', 'Access', h('select', { id: 'token-scope', name: 'scope', value: state.scope, 'aria-describedby': described('scope'), on: { change: (info) => { state.scope = info.value; } } }, SCOPES.map(([value, text]) => h('option', { value }, text)))),
        h('button', { type: 'button', disabled: state.creating, on: { click: () => { void create(); } } }, 'Create token')),
      state.secret === null ? null : h('section', { role: 'region', 'aria-labelledby': 'new-token-title' },
        h('h2', { id: 'new-token-title' }, 'New token'),
        h('label', { for: 'new-token' }, 'Token (shown once)'),
        h('input', { id: 'new-token', type: 'text', readonly: true, autocomplete: 'off', spellcheck: 'false', value: state.secret }),
        h('p', {}, 'Shown once. Copy it now and store it in your client config; it cannot be shown again.'),
        h('button', { type: 'button', on: { click: () => { void copy(); } } }, 'Copy'),
        h('button', { type: 'button', on: { click: forget } }, 'I stored it')),
      state.tokens.length === 0 ? h('p', {}, 'No tokens yet. Create one above to connect an AI client.')
        : TOOLS.filter(([tool]) => state.tokens.some((token) => token.tool === tool)).map(([tool, name]) => h('section', {}, h('h2', {}, name),
          h('ul', {}, state.tokens.filter((token) => token.tool === tool).map((token) => {
            const id = String(token.id ?? '');
            const status = stateOf(token, now);
            const revoke = revokeFor(id);
            return h('li', { 'data-id': id },
              h('p', {}, String(token.label ?? '')),
              h('p', {}, `${token.scope === 'draft' ? 'Read and propose' : 'Read only'}; prefix ${String(token.prefix ?? '')}; ${status}`),
              h('p', {}, `Created ${formatUtc(token.createdAt)}; expires ${formatUtc(token.expiresAt)}; last used ${token.lastUsedAt === null || token.lastUsedAt === undefined ? 'Never' : formatUtc(token.lastUsedAt)}`),
              status === 'Active' || status === 'Disabled' ? h('button', { type: 'button', on: { click: () => { void setEnabled(id, status !== 'Active'); } } }, status === 'Active' ? 'Disable' : 'Enable') : null,
              status === 'Revoked' ? null : h('button', { type: 'button', on: { click: () => revoke.press(), keydown: (info) => { if (info.key === 'Escape') revoke.cancel(); } } }, revoke.label()));
          }))))));
    setSelects(ctx.doc, { 'token-tool': state.tool, 'token-scope': state.scope });
  };
  function forget() {
    state.secret = null;
    // P25: also empty the rendered input, in case the old element is still referenced anywhere.
    const input = ctx.doc.getElementById('new-token');
    if (input !== null) input.value = '';
    paint();
  }
  async function copy() {
    if (state.secret === null) return;
    ctx.say(await copyText(state.secret) ? 'Copied.' : 'Copy failed. Select the text and copy it by hand.');
  }
  async function load() {
    const result = await ctx.api.get('/api/admin/tokens');
    if (!alive()) return;
    if (!result.ok) { ctx.showError(result); return; }
    const data = plain(result.data) ? result.data : {};
    state.tokens = Array.isArray(data.tokens) ? data.tokens.filter(plain) : [];
    paint();
  }
  async function create() {
    if (state.creating) return;
    state.errors = {};
    state.creating = true; paint();
    try {
      const result = await ctx.api.post('/api/admin/tokens', { tool: state.tool, label: state.label, scope: state.scope });
      if (!alive()) return;
      if (!result.ok) {
        const keys = Object.keys(result.fields).filter((key) => key === 'tool' || key === 'label' || key === 'scope');
        if (keys.length === 0) { paint(); ctx.showError(result); return; }
        state.errors = Object.fromEntries(keys.map((key) => [key, key === 'tool' && result.fields.tool === 'limit' ? 'This tool already has 3 active tokens. Revoke one first.' : fieldText(result.fields[key] ?? 'invalid')]));
        paint(); focusById(ctx.doc, `token-${keys[0]}`);
        return;
      }
      const data = plain(result.data) ? result.data : {};
      state.secret = typeof data.secret === 'string' ? data.secret : null;
      state.label = '';
      ctx.say('Token created.');
      await load();
    } finally {
      state.creating = false; paint();
    }
  }
  /** @param {string} id @param {boolean} enabled */
  async function setEnabled(id, enabled) {
    const result = await ctx.api.patch(`/api/admin/tokens/${id}`, { enabled });
    if (!result.ok) { ctx.showError(result); return; }
    replace(id, result.data); ctx.say(enabled ? 'Enabled.' : 'Disabled.');
  }
  /** @param {string} id */
  async function revoke(id) {
    const result = await ctx.api.post(`/api/admin/tokens/${id}/revoke`, {});
    if (!result.ok) { ctx.showError(result); return; }
    replace(id, result.data); ctx.say('Revoked.');
  }
  /** @param {string} id @param {unknown} data */
  function replace(id, data) {
    const next = plain(data) && plain(data.token) ? data.token : null;
    if (next !== null) state.tokens = state.tokens.map((token) => token.id === id ? next : token);
    paint();
  }
  await load();
  return () => { forget(); for (const confirm of revokes.values()) confirm.cancel(); };
}
