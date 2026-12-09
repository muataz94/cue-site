// @ts-check
// The only code in the CP UI that creates DOM (13o P6): text through createTextNode, attributes
// through an allowlist, events through addEventListener. No HTML string is ever parsed.
/** @import { createApi } from './api.js' */

/** @typedef {{ key: string, value: string, checked: boolean, values: Record<string, string> }} EventInfo */
/** @typedef {(info: EventInfo) => void} Handler */
/** @typedef {{ click?: Handler, keydown?: Handler, submit?: Handler, change?: Handler }} Handlers */
/** @typedef {{ tag: string, attrs: Record<string, unknown>, children: Array<VNode | string> }} VNode */
/** @typedef {VNode | string | number | null | undefined | false} Leaf */
/** @typedef {Leaf | Leaf[]} Child */
/** @typedef {{ key?: string, preventDefault(): void }} EventLike */
/**
 * @typedef {{
 *   setAttribute(name: string, value: string): void,
 *   addEventListener(type: string, listener: (event: EventLike) => void): void,
 *   replaceChildren(...nodes: unknown[]): void,
 *   append(...nodes: unknown[]): void,
 *   focus(): void,
 *   value?: string,
 *   checked?: boolean,
 * }} El
 */
/** @typedef {{ createElement(tag: string): El, createTextNode(text: string): unknown, getElementById(id: string): El | null }} Doc */
/**
 * What every screen gets from app.js (tests build it on a fake DOM).
 * @typedef {{
 *   doc: Doc,
 *   main: El,
 *   api: ReturnType<typeof createApi>,
 *   now: () => number,
 *   timers: { set(fn: () => void, ms: number): unknown, clear(handle: unknown): void },
 *   showError: (error: { code: string, retryAfter: number | null }) => void,
 *   say: (text: string) => void,
 *   setBadge: (count: number, truncated: boolean) => void,
 * }} ScreenCtx
 */

const TAGS = new Set(['a', 'button', 'div', 'span', 'p', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'form', 'label', 'input', 'select', 'option', 'textarea', 'pre', 'code', 'nav', 'section', 'header', 'footer', 'strong', 'em', 'small', 'details', 'summary', 'caption']);
const ATTRS = new Set(['id', 'class', 'type', 'name', 'value', 'checked', 'disabled', 'readonly', 'required', 'placeholder', 'for', 'role', 'tabindex', 'dir', 'lang', 'title', 'colspan', 'min', 'max', 'maxlength', 'rows', 'autocomplete', 'spellcheck', 'rel', 'target', 'href']);
const EVENTS = new Set(['click', 'keydown', 'submit', 'change']);
const FIELDS = new Set(['input', 'select', 'textarea']);
// Same rule as validateHttpsUrl in src/lib/cp/validate.ts (parity is pinned by a test).
const FORBIDDEN_URL_CHARS = /[\s\u0000-\u001F\u007F-\u009F\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/u;

/**
 * @param {unknown} url
 * @returns {string | null}
 */
export function safeHref(url) {
  if (typeof url !== 'string') return null;
  if (/^#\/[a-z0-9/-]*$/.test(url) || url === '/cdn-cgi/access/logout') return url;
  if (url.trim().length === 0 || [...url].length > 300 || FORBIDDEN_URL_CHARS.test(url)) return null;
  /** @type {URL} */
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '' || parsed.hostname === '') return null;
  const host = parsed.hostname.toLowerCase();
  const bare = host.endsWith('.') ? host.slice(0, -1) : host;
  if (bare === 'localhost' || bare.endsWith('.localhost')) return null;
  if (host.startsWith('[') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return null;
  return parsed.href.length > 300 ? null : parsed.href;
}

/**
 * @param {Child[]} children
 * @returns {Array<VNode | string>}
 */
function flatten(children) {
  /** @type {Array<VNode | string>} */
  const out = [];
  for (const child of children) {
    if (Array.isArray(child)) out.push(...flatten(child));
    else if (typeof child === 'string') out.push(child);
    else if (typeof child === 'number') out.push(String(child));
    else if (child !== null && child !== undefined && child !== false) out.push(child);
  }
  return out;
}

/**
 * @param {string} tag
 * @param {Record<string, unknown> & { on?: Handlers & Record<string, unknown> }} attrs
 * @param {...Child} children
 * @returns {VNode}
 */
export function h(tag, attrs, ...children) {
  return { tag, attrs, children: flatten(children) };
}

/**
 * @param {string} href
 * @param {string} text
 * @returns {VNode}
 */
export function extLink(href, text) {
  return h('a', { href, rel: 'noopener noreferrer', target: '_blank' }, text);
}

/**
 * @param {unknown} value
 * @returns {value is Handler}
 */
const isHandler = (value) => typeof value === 'function';

/**
 * @param {El} el
 * @param {string} name
 * @param {unknown} value
 */
function setAttr(el, name, value) {
  if (/^on/i.test(name)) throw new Error('event attributes are not allowed');
  if (!ATTRS.has(name) && !/^aria-[a-z-]+$/.test(name) && !/^data-[a-z-]+$/.test(name)) throw new Error('attribute not allowed');
  if (value === undefined || value === null || value === false) return;
  if (name === 'tabindex' && Number(value) > 0) throw new Error('positive tabindex');
  if (name === 'href') {
    const href = safeHref(value);
    if (href !== null) el.setAttribute('href', href);
    return;
  }
  if (value === true) { el.setAttribute(name, ''); return; }
  if (typeof value !== 'string' && typeof value !== 'number') throw new Error('attribute value must be text');
  el.setAttribute(name, String(value));
}

/**
 * @param {Doc} doc
 * @param {VNode | string} node
 * @param {Array<{ name: string, el: El }> | null} fields
 * @returns {unknown}
 */
function build(doc, node, fields) {
  if (typeof node === 'string') return doc.createTextNode(node);
  if (!TAGS.has(node.tag)) throw new Error('tag not allowed');
  if (node.tag === 'textarea' && Object.hasOwn(node.attrs, 'value') && node.children.length > 0) throw new Error('textarea value cannot have children');
  const el = doc.createElement(node.tag);
  /** @type {Array<{ name: string, el: El }> | null} */
  const own = node.tag === 'form' ? [] : fields;
  for (const [name, value] of Object.entries(node.attrs)) {
    if (name === 'value' && node.tag === 'textarea') {
      if (value === undefined || value === null || value === false) continue;
      if (typeof value !== 'string' && typeof value !== 'number') throw new Error('attribute value must be text');
      el.append(doc.createTextNode(String(value)));
      continue;
    }
    if (name !== 'on') { setAttr(el, name, value); continue; }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('on must be an object');
    for (const [type, handler] of Object.entries(value)) {
      if (!EVENTS.has(type) || !isHandler(handler)) throw new Error('event not allowed');
      el.addEventListener(type, (event) => {
        if (type === 'submit') event.preventDefault();
        /** @type {Record<string, string>} */
        const values = {};
        for (const field of own ?? []) values[field.name] = String(field.el.value ?? '');
        handler({ key: typeof event.key === 'string' ? event.key : '', value: String(el.value ?? ''), checked: el.checked === true, values });
      });
    }
  }
  const name = node.attrs.name;
  if (own !== null && FIELDS.has(node.tag) && typeof name === 'string') own.push({ name, el });
  el.append(...node.children.map((child) => build(doc, child, own)));
  return el;
}

/**
 * Replaces the children of parent with the built node (or nodes).
 * @param {Doc} doc
 * @param {El} parent
 * @param {Child} node
 */
export function mount(doc, parent, node) {
  parent.replaceChildren(...flatten([node]).map((child) => build(doc, child, null)));
}

/**
 * @param {Doc} doc
 * @param {string} id
 */
export function focusById(doc, id) {
  const el = doc.getElementById(id);
  if (el !== null) el.focus();
}
