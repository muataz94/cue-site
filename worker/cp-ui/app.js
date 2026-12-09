// @ts-check
// CP UI shell (13o P6): the only module that touches document, window, location, timers or fetch.
/** @import { FetchFn } from './lib/api.js' */
/** @import { Doc, El, ScreenCtx } from './lib/dom.js' */
import { createApi } from './lib/api.js';
import { h, mount } from './lib/dom.js';
import { renderBanner } from './lib/errors.js';
import { showAiAccess } from './ai-access.js';
import { showAudit } from './audit.js';
import { showOverview } from './overview.js';
import { showReview } from './review.js';
import { showPrompts } from './prompts.js';
import { showSkills } from './skills.js';
import { showSync } from './sync.js';
import { showTemplates } from './templates.js';


/** @param {string} title @returns {(ctx: ScreenCtx) => void} */
const pendingScreen = (title) => (ctx) => { mount(ctx.doc, ctx.main, h('h1', { id: 'screen-title', tabindex: -1 }, title)); };
const ROUTES = Object.freeze({ '#/overview': showOverview, '#/review': showReview, '#/prompts': showPrompts, '#/skills': pendingScreen('Skills'), '#/templates': pendingScreen('Templates'), '#/sync': showSync, '#/ai-access': pendingScreen('AI access'), '#/settings': pendingScreen('Settings'), '#/audit': showAudit });

/**
 * @param {string} hash
 * @returns {keyof typeof ROUTES}
 */
const routeOf = (hash) => {
  if (hash === '#/overview' || hash === '#/review' || hash === '#/prompts' || hash === '#/skills' || hash === '#/templates' || hash === '#/sync' || hash === '#/ai-access' || hash === '#/settings' || hash === '#/audit') return hash;
  if (/^#\/skills\/sk_[0-9A-HJKMNP-TV-Z]{26}$/.test(hash)) return '#/skills';
  if (/^#\/templates\/tp_[0-9A-HJKMNP-TV-Z]{26}$/.test(hash)) return '#/templates';
  if (hash.startsWith('#/skills/')) return '#/skills';
  if (hash.startsWith('#/templates/')) return '#/templates';
  return '#/overview';
};

/**
 * @param {Doc} doc
 * @param {string} id
 * @returns {El}
 */
function region(doc, id) {
  const el = doc.getElementById(id);
  if (el === null) throw new Error('missing shell region');
  return el;
}

/**
 * @param {{ doc: Doc, fetchFn: FetchFn, timers: ScreenCtx['timers'], now: () => number, copyText?: (text: string) => Promise<boolean>, setHash?: (hash: string) => void }} deps
 */
export function createApp(deps) {
  const nav = region(deps.doc, 'nav');
  const banner = region(deps.doc, 'banner');
  const status = region(deps.doc, 'status');
  const main = region(deps.doc, 'main');
  /** @type {{ count: number | null, truncated: boolean }} */
  const badge = { count: null, truncated: false };
  let current = '#/overview';
  let shown = '';
  /** @type {(() => void) | null} */
  let leave = null;

  const paintNav = () => {
    const label = badge.count === null ? null : `${badge.count}${badge.truncated ? '+' : ''}`;
    mount(deps.doc, nav, h('ul', {},
      h('li', {}, h('a', { href: '#/overview' }, 'Overview')),
      h('li', {}, h('a', { href: '#/review', 'aria-label': label === null ? 'Review' : `Review, ${label} waiting` }, 'Review',
        label === null ? null : h('span', { class: 'badge' }, ` ${label}`))),
      h('li', {}, h('a', { href: '#/prompts' }, 'Prompts')),
      h('li', {}, h('a', { href: '#/skills' }, 'Skills')),
      h('li', {}, h('a', { href: '#/templates' }, 'Templates')),
      h('li', {}, h('a', { href: '#/sync' }, 'YouTube sync')),
      h('li', {}, h('a', { href: '#/ai-access' }, 'AI access')),
      h('li', {}, h('a', { href: '#/settings' }, 'Settings')),
      h('li', {}, h('a', { href: '#/audit' }, 'Audit')),
      h('li', {}, h('a', { href: '/cdn-cgi/access/logout' }, 'Log out'))));
  };
  const clearBanner = () => mount(deps.doc, banner, null);
  /** @type {ScreenCtx} */
  const ctx = {
    doc: deps.doc, main, api: createApi(deps.fetchFn), now: deps.now, timers: deps.timers,
    showError: (error) => mount(deps.doc, banner, renderBanner(error, { onReload: () => { void route(current); }, onDismiss: clearBanner })),
    say: (text) => mount(deps.doc, status, text),
    setBadge: (count, truncated) => { badge.count = count; badge.truncated = truncated; paintNav(); },
  };
  /** @param {string} hash */
  async function route(hash) {
    // P25: the leaving screen drops its secrets before anything else renders.
    leave?.();
    leave = null;
    shown = hash;
    current = routeOf(hash);
    clearBanner();
    mount(deps.doc, status, null);
    mount(deps.doc, main, h('h1', { id: 'screen-title', tabindex: -1 }, 'Loading...'));
    if (current === '#/skills') await showSkills(ctx, /^#\/skills\/(sk_[0-9A-HJKMNP-TV-Z]{26})$/.exec(hash)?.[1] ?? null, navigate);
    else if (current === '#/templates') await showTemplates(ctx, /^#\/templates\/(tp_[0-9A-HJKMNP-TV-Z]{26})$/.exec(hash)?.[1] ?? null, navigate);
    else if (current === '#/ai-access') leave = await showAiAccess(ctx, deps.copyText ?? (async () => false));
    else await ROUTES[routeOf(hash)](ctx);
    deps.doc.getElementById('screen-title')?.focus();
  }
  /**
   * Screens open items here: the hash changes (Back and the address bar keep working) and the route renders once.
   * @param {string} hash
   */
  async function navigate(hash) {
    deps.setHash?.(hash);
    await route(hash);
  }
  /** @param {string} hash */
  async function start(hash) {
    paintNav();
    if (routeOf(hash) !== '#/review') {
      const review = await ctx.api.get('/api/admin/review');
      if (review.ok && typeof review.data === 'object' && review.data !== null && 'entities' in review.data && 'proposals' in review.data) {
        const { entities, proposals } = review.data;
        if (Array.isArray(entities) && Array.isArray(proposals)) ctx.setBadge(entities.length + proposals.length, 'proposalsTruncated' in review.data && review.data.proposalsTruncated === true);
      }
    }
    await route(hash);
  }
  return { start, route, shown: () => shown };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  const app = createApp({
    doc: document,
    fetchFn: (url, init) => fetch(url, init),
    timers: { set: (fn, ms) => setTimeout(fn, ms), clear: (handle) => { if (typeof handle === 'number') clearTimeout(handle); } },
    now: () => Date.now(),
    setHash: (hash) => { location.hash = hash; },
    copyText: async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } },
  });
  window.addEventListener('hashchange', () => { if (location.hash !== app.shown()) void app.route(location.hash); });
  void app.start(location.hash);
}
