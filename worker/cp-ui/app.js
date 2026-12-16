// @ts-check
// CP UI shell (13o P6): the only module that touches document, window, location, timers or fetch.
/** @import { FetchFn } from './lib/api.js' */
/** @import { Doc, El, ScreenCtx } from './lib/dom.js' */
import { createApi } from './lib/api.js';
import { h, mount } from './lib/dom.js';
import { renderBanner } from './lib/errors.js';
import { icon } from './lib/icons.js';
import { showAiAccess } from './ai-access.js';
import { showAudit } from './audit.js';
import { showOverview } from './overview.js';
import { showReview } from './review.js';
import { showPrompts } from './prompts.js';
import { showSettings } from './settings.js';
import { showSkills } from './skills.js';
import { showSync } from './sync.js';
import { showTemplates } from './templates.js';


// Skills, Templates, AI access and Settings take extra arguments, so route() calls them directly.
const inRoute = () => undefined;
const RAIL = [['#/overview', 'Overview'], ['#/review', 'Review'], ['#/prompts', 'Prompts'], ['#/skills', 'Skills'], ['#/templates', 'Templates'], ['#/sync', 'YouTube sync'], ['#/ai-access', 'AI access'], ['#/settings', 'Settings'], ['#/audit', 'Audit']];
const ROUTES = Object.freeze({ '#/overview': showOverview, '#/review': showReview, '#/prompts': showPrompts, '#/skills': inRoute, '#/templates': inRoute, '#/sync': showSync, '#/ai-access': inRoute, '#/settings': inRoute, '#/audit': showAudit });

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
  let routeId = 0;
  /** @type {string | null} */
  let pendingMessage = null;
  let current = '#/overview';
  let shown = '';
  /** @type {(() => void) | null} */
  let leave = null;

  const paintNav = () => {
    const label = badge.count === null ? null : `${badge.count}${badge.truncated ? '+' : ''}`;
    mount(deps.doc, nav, [
      h('span', { class: 'brand-tile', 'aria-hidden': 'true' }, 'C'),
      h('ul', { class: 'rail-items' }, RAIL.map(([href, text]) => h('li', {}, h('a', {
        href, class: href === current ? 'rail-item active' : 'rail-item', 'aria-current': href === current ? 'page' : undefined,
        'aria-label': href !== '#/review' ? undefined : label === null ? 'Review' : `Review, ${label} waiting`,
      }, icon(href), h('span', { class: 'rail-label' }, text),
      href === '#/review' && label !== null ? h('span', { class: 'badge' }, ` ${label}`) : null)))),
      h('a', { class: 'logout', href: '/cdn-cgi/access/logout' }, 'Log out'),
    ]);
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
    const token = ++routeId;
    // P25: the leaving screen drops its secrets before anything else renders.
    leave?.();
    leave = null;
    shown = hash;
    current = routeOf(hash);
    paintNav();
    clearBanner();
    mount(deps.doc, status, null);
    if (pendingMessage !== null) { ctx.say(pendingMessage); pendingMessage = null; }
    mount(deps.doc, main, h('h1', { id: 'screen-title', tabindex: -1 }, 'Loading...'));
    const alive = () => token === routeId;
    /** @type {El} */
    const guarded = {
      setAttribute: (name, value) => { if (alive()) main.setAttribute(name, value); },
      addEventListener: (type, listener) => { if (alive()) main.addEventListener(type, listener); },
      replaceChildren: (...nodes) => { if (alive()) main.replaceChildren(...nodes); },
      append: (...nodes) => { if (alive()) main.append(...nodes); },
      focus: () => { if (alive()) main.focus(); },
    };
    /** @type {ScreenCtx} */
    const screen = { ...ctx, main: guarded, showError: (error) => { if (alive()) ctx.showError(error); }, say: (text) => { if (alive()) ctx.say(text); } };
    /** @param {string} next @param {string} [message] */
    const go = async (next, message) => {
      if (!alive()) return;
      pendingMessage = message ?? null;
      await navigate(next);
    };
    if (current === '#/skills') await showSkills(screen, /^#\/skills\/(sk_[0-9A-HJKMNP-TV-Z]{26})$/.exec(hash)?.[1] ?? null, go);
    else if (current === '#/templates') await showTemplates(screen, /^#\/templates\/(tp_[0-9A-HJKMNP-TV-Z]{26})$/.exec(hash)?.[1] ?? null, go);
    else if (current === '#/settings' || current === '#/ai-access') {
      const cleanup = current === '#/settings' ? await showSettings(screen) : await showAiAccess(screen, deps.copyText ?? (async () => false), alive);
      if (alive()) leave = cleanup; else cleanup();
    } else await ROUTES[routeOf(hash)](screen);
    if (alive()) deps.doc.getElementById('screen-title')?.focus();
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
