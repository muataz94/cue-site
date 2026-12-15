import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { validateHttpsUrl } from '../src/lib/cp/validate';
import { createApi } from '../worker/cp-ui/lib/api.js';
import { createConfirm } from '../worker/cp-ui/lib/confirm.js';
import { renderDiff } from '../worker/cp-ui/lib/diff.js';
import { extLink, h, mount, safeHref } from '../worker/cp-ui/lib/dom.js';
import { bannerFor, fieldText, renderBanner } from '../worker/cp-ui/lib/errors.js';
import { formatUtc, formatValue } from '../worker/cp-ui/lib/format.js';
import { PUBLISH_NOW_URL, statusInfo } from '../worker/cp-ui/lib/status.js';
import { FakeDocument, byTag, countElements, oneByText } from './helpers/fake-dom';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const HOSTILE = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '\u202Eevil\u202C'];
const root = fileURLToPath(new URL('../worker/cp-ui/', import.meta.url));
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
  .flatMap((entry) => entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)]);
const uiFiles = () => files(root).map((path) => ({ path: relative(root, path).replaceAll('\\', '/'), source: readFileSync(path, 'utf8') }));
const P6 = ['index.html', 'app.js', 'cp.css', 'lib/dom.js', 'lib/api.js', 'lib/errors.js', 'lib/confirm.js', 'lib/status.js', 'lib/format.js', 'lib/diff.js', 'lib/editor.js', 'lib/fields.js', 'lib/selects.js', 'lib/icons.js', 'ai-access.js', 'overview.js', 'prompts.js', 'review.js', 'settings.js', 'skills.js', 'sync.js', 'templates.js', 'audit.js'];

describe('mount (text only)', () => {
  it('renders hostile summary, diff value and audit detail as literal text and adds no element', () => {
    const doc = new FakeDocument();
    for (const text of HOSTILE) {
      const tree = h('section', {}, h('h2', {}, text), renderDiff([{ field: 'nameEn', current: text, proposed: { x: text } }]), h('pre', {}, JSON.stringify({ detail: text })));
      mount(doc, doc.body, tree);
      expect(byTag(doc.body, 'img')).toEqual([]);
      expect(byTag(doc.body, 'script')).toEqual([]);
      expect(oneByText(doc.body, text, 'h2').textContent).toBe(text);
      expect(doc.body.textContent).toContain(text);
      mount(doc, doc.body, h('section', {}, h('h2', {}, 'plain'), renderDiff([{ field: 'nameEn', current: 'a', proposed: { x: 'b' } }]), h('pre', {}, '{}')));
      const plainCount = countElements(doc.body);
      mount(doc, doc.body, tree);
      expect(countElements(doc.body)).toBe(plainCount);
    }
  });

  it.each([
    ['attribute onclick', () => h('button', { onclick: 'x' }, 'x')],
    ['attribute onerror', () => h('div', { onerror: 'x' }, 'x')],
    ['attribute style', () => h('div', { style: 'color:red' }, 'x')],
    ['attribute srcdoc', () => h('div', { srcdoc: 'x' }, 'x')],
    ['attribute formaction', () => h('button', { formaction: '/x' }, 'x')],
    ['attribute src', () => h('div', { src: '/x' }, 'x')],
    ['tabindex 1', () => h('div', { tabindex: 1 }, 'x')],
    ['tag script', () => h('script', {}, 'x')],
    ['tag iframe', () => h('iframe', {}, 'x')],
    ['tag img', () => h('img', {}, 'x')],
    ['tag style', () => h('style', {}, 'x')],
    ['unknown event', () => h('button', { on: { mouseover: () => undefined } }, 'x')],
  ])('throws on %s', (_name, make) => {
    const doc = new FakeDocument();
    expect(() => mount(doc, doc.body, make())).toThrow();
  });

  it.each(['onclick', 'onerror', 'ONLOAD', 'onFocus'])('refuses event attribute %s by its own check, before the allowlist', (name) => {
    const doc = new FakeDocument();
    expect(() => mount(doc, doc.body, h('div', { [name]: 'x' }, 'x'))).toThrow('event attributes are not allowed');
  });

  it('sets allowlisted attributes, drops an unsafe href and wires allowed events with field values', () => {
    const doc = new FakeDocument();
    const seen: unknown[] = [];
    mount(doc, doc.body, h('form', { on: { submit: (info: { values: Record<string, string> }) => seen.push(info.values) } },
      h('label', { for: 'f' }, 'Target id'), h('input', { id: 'f', name: 'target', required: true, maxlength: 64, 'aria-describedby': 'e' }),
      h('a', { href: 'javascript:alert(1)' }, 'bad'), h('a', { href: '#/review' }, 'good'), h('div', { tabindex: -1, 'data-x': '1', title: undefined }, 'z')));
    const input = byTag(doc.body, 'input')[0];
    expect(input?.getAttribute('required')).toBe('');
    expect(input?.getAttribute('maxlength')).toBe('64');
    const [bad, good] = byTag(doc.body, 'a');
    expect(bad?.hasAttribute('href')).toBe(false);
    expect(good?.getAttribute('href')).toBe('#/review');
    if (input !== undefined) input.value = 'tp_x';
    const event = byTag(doc.body, 'form')[0]?.dispatch('submit');
    expect(event?.defaultPrevented).toBe(true);
    expect(seen).toEqual([{ target: 'tp_x' }]);
  });

  it('gives external links rel noopener noreferrer and target _blank', () => {
    const doc = new FakeDocument();
    mount(doc, doc.body, extLink(PUBLISH_NOW_URL, 'Publish now'));
    const link = byTag(doc.body, 'a')[0];
    expect(link?.getAttribute('href')).toBe(PUBLISH_NOW_URL);
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
    expect(link?.getAttribute('target')).toBe('_blank');
  });
});

describe('safeHref', () => {
  const hostile = ['javascript:alert(1)', ' JaVaScRiPt:x', 'data:text/html,x', 'http://example.com', '//evil.example/x', 'https://user:pw@example.com/', 'https://127.0.0.1/', 'https://[::1]/', 'https://localhost/', `https://example.com/${'a'.repeat(281)}`];
  it.each(hostile)('drops %s', (url) => expect(safeHref(url)).toBeNull());
  it.each(['#/review', '/cdn-cgi/access/logout', PUBLISH_NOW_URL])('keeps %s', (url) => expect(safeHref(url)).not.toBeNull());
  it('agrees with validateHttpsUrl on every https case', () => {
    for (const url of [...hostile, PUBLISH_NOW_URL, 'https://example.com/a?b=c#d', 'https://sub.localhost/', 'https://example.com/\u200Bx', 'https://EXAMPLE.com/']) {
      const checked = validateHttpsUrl(url);
      expect(safeHref(url), url).toBe(checked.ok ? checked.value : null);
    }
  });
});

describe('createApi', () => {
  type Call = { url: string; init: RequestInit };
  const fake = (response: () => Response | Promise<Response>) => {
    const calls: Call[] = [];
    const fetchFn = async (url: string, init: RequestInit) => { calls.push({ url, init }); return response(); };
    return { calls, api: createApi(fetchFn) };
  };
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) => () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

  it('sends GET with no header and non-GET with exactly the two headers, same-origin, manual redirect, no-store', async () => {
    const { calls, api } = fake(json(200, { ok: 1 }));
    expect(await api.get('/api/admin/overview')).toEqual({ ok: true, status: 200, data: { ok: 1 } });
    await api.post('/api/admin/sync/youtube', {});
    await api.patch('/api/admin/settings', { key: 'youtube.auto_publish', value: '0' });
    expect(calls.map((call) => call.url)).toEqual(['/api/admin/overview', '/api/admin/sync/youtube', '/api/admin/settings']);
    for (const call of calls) expect(call.init).toMatchObject({ credentials: 'same-origin', redirect: 'manual', cache: 'no-store' });
    expect(calls[0]?.init).not.toHaveProperty('headers');
    expect(calls[0]?.init).not.toHaveProperty('body');
    expect(calls[0]?.init.method).toBe('GET');
    for (const call of calls.slice(1)) expect(call.init.headers).toEqual({ 'Content-Type': 'application/json', 'X-Cue-CSRF': '1' });
    expect(calls[1]?.init).toMatchObject({ method: 'POST', body: '{}' });
    expect(calls[2]?.init).toMatchObject({ method: 'PATCH', body: '{"key":"youtube.auto_publish","value":"0"}' });
  });

  it.each(['/api/adminx', 'https://evil.example/api/admin/x', '//evil.example/api/admin/', '/media/x', 'api/admin/x', '/api/admin/../x'])('throws on the non-admin path %s', async (path) => {
    const { api } = fake(json(200, {}));
    await expect(api.get(path)).rejects.toThrow();
  });

  it('maps error bodies, Retry-After and current_rev, and never throws to a screen', async () => {
    expect(await fake(json(409, { error: { code: 'conflict', message: 'SENTINEL-MSG', current_rev: 4 } })).api.post('/api/admin/skills/x/transition', {}))
      .toEqual({ ok: false, status: 409, code: 'conflict', fields: {}, retryAfter: null, currentRev: 4 });
    expect(await fake(json(429, { error: { code: 'rate_limited', message: 'm' } }, { 'Retry-After': '30' })).api.post('/api/admin/sync/youtube', {}))
      .toMatchObject({ ok: false, code: 'rate_limited', retryAfter: 30 });
    expect(await fake(json(400, { error: { code: 'validation_failed', message: 'm', fields: { approveAnyway: 'required', bad: 3 } } })).api.post('/api/admin/skills/x/transition', {}))
      .toMatchObject({ ok: false, code: 'validation_failed', fields: { approveAnyway: 'required' } });
    expect(await fake(() => Response.redirect('https://cue-test.cloudflareaccess.com/login', 302)).api.get('/api/admin/review')).toMatchObject({ ok: false, code: 'unauthorized' });
    const opaque = new Response(null, { status: 200 });
    Object.defineProperty(opaque, 'type', { value: 'opaqueredirect' });
    expect(await fake(() => opaque).api.get('/api/admin/review')).toMatchObject({ ok: false, code: 'unauthorized' });
    expect(await fake(() => { throw new Error('offline'); }).api.get('/api/admin/review')).toMatchObject({ ok: false, status: 0, code: 'network' });
    expect(await fake(() => new Response('<html>x</html>', { status: 200 })).api.get('/api/admin/review')).toMatchObject({ ok: false, code: 'internal' });
    expect(await fake(() => new Response('<html>x</html>', { status: 502 })).api.get('/api/admin/review')).toMatchObject({ ok: false, code: 'internal' });
    expect(await fake(json(500, { nope: 1 })).api.get('/api/admin/review')).toMatchObject({ ok: false, code: 'internal' });
  });
});

describe('errors', () => {
  const TEXT: Record<string, string> = {
    unauthorized: 'Your session has ended. Reload the page to sign in again.',
    forbidden: 'This account cannot use the control panel.',
    not_found: 'This item no longer exists. Reload the list.',
    conflict: 'This item changed elsewhere. Reload to see the latest version.',
    validation_failed: 'Check the fields marked below.',
    too_large: 'Too large. Images must be 400 KB or less.',
    upstream_unavailable: 'GitHub or YouTube did not answer. Try again later.',
    internal: 'Something went wrong on the server. Try again.',
    network: 'Could not reach the control panel. Check your connection.',
    something_new: 'Something went wrong on the server. Try again.',
  };
  const error = (code: string, extra: Record<string, unknown> = {}) => ({ ok: false, status: 400, code, fields: {}, retryAfter: null, currentRev: null, message: 'SENTINEL-MSG', ...extra });

  it.each(Object.entries(TEXT))('maps %s to its fixed text', (code, text) => {
    expect(bannerFor(error(code)).text).toBe(text);
  });
  it('fills the rate-limit seconds or says a few minutes', () => {
    expect(bannerFor(error('rate_limited', { retryAfter: 30 })).text).toBe('Too many requests. Try again in 30 seconds.');
    expect(bannerFor(error('rate_limited')).text).toBe('Too many requests. Try again in a few minutes.');
  });
  it('renders a banner with Dismiss, Reload only for 401, 404 and 409, and never the server message', () => {
    for (const code of [...Object.keys(TEXT), 'rate_limited']) {
      const doc = new FakeDocument();
      const calls: string[] = [];
      mount(doc, doc.body, renderBanner(error(code), { onReload: () => calls.push('reload'), onDismiss: () => calls.push('dismiss') }));
      expect(doc.body.textContent).not.toContain('SENTINEL-MSG');
      expect(doc.body.textContent).toContain('Error:');
      const buttons = byTag(doc.body, 'button').map((button) => button.textContent);
      expect(buttons, code).toEqual(['unauthorized', 'not_found', 'conflict'].includes(code) ? ['Reload', 'Dismiss'] : ['Dismiss']);
      oneByText(doc.body, 'Dismiss', 'button').dispatch('click');
      expect(calls).toEqual(['dismiss']);
    }
  });
  it('maps field rule codes, unknown rules included', () => {
    expect(['required', 'too_long', 'invalid', 'taken', 'unknown_key', 'not_allowed', 'not_found', 'weird'].map(fieldText)).toEqual([
      'Required.', 'Too long.', 'Not a valid value.', 'Already used by another item.', 'This field cannot be changed here.',
      'This change is not allowed from the current status.', 'Not found on GitHub, or private.', 'Not a valid value.',
    ]);
  });
});

describe('confirm', () => {
  const timers = { set: (fn: () => void, ms: number) => setTimeout(fn, ms), clear: (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle) };
  const make = () => {
    const runs: string[] = [];
    const changes: string[] = [];
    const confirm = createConfirm({ label: 'Reject', armedLabel: 'Confirm reject', timers, onConfirm: () => runs.push('run'), onChange: (label) => changes.push(label) });
    return { confirm, runs, changes };
  };
  it('arms on the first press and runs once on a second press inside 4000 ms', () => {
    vi.useFakeTimers();
    const { confirm, runs } = make();
    confirm.press();
    expect(runs).toEqual([]);
    expect(confirm.label()).toBe('Confirm reject');
    vi.advanceTimersByTime(3999);
    confirm.press();
    expect(runs).toEqual(['run']);
    expect(confirm.label()).toBe('Reject');
  });
  it('reverts after 4000 ms so a press at +4001 ms only arms again', () => {
    vi.useFakeTimers();
    const { confirm, runs, changes } = make();
    confirm.press();
    vi.advanceTimersByTime(4001);
    expect(confirm.label()).toBe('Reject');
    expect(changes).toEqual(['Confirm reject', 'Reject']);
    confirm.press();
    expect(runs).toEqual([]);
    expect(confirm.label()).toBe('Confirm reject');
  });
  it('disarms on Escape', () => {
    vi.useFakeTimers();
    const { confirm, runs } = make();
    confirm.press();
    confirm.cancel();
    expect(confirm.label()).toBe('Reject');
    confirm.press();
    expect(runs).toEqual([]);
  });
});

describe('status labels', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  it.each([
    [{ kind: 'skill', status: 'draft', rev: 1 }, ['Draft']],
    [{ kind: 'prompt', status: 'draft', rev: 1, hasPrompt: false }, ['Waiting for PROMPT: block']],
    [{ kind: 'skill', status: 'pending_review', rev: 1 }, ['Waiting for review']],
    [{ kind: 'skill', status: 'approved', rev: 2, publishedRev: 1 }, ['Approved, waiting for the site']],
    [{ kind: 'skill', status: 'published', rev: 2, publishedRev: 2 }, ['Live on the site']],
    [{ kind: 'skill', status: 'rejected', rev: 1 }, ['Rejected']],
    [{ kind: 'skill', status: 'hidden', rev: 1 }, ['Hidden']],
    [{ kind: 'template', status: 'approved', rev: 1, showFrom: '2026-12-08T09:30:00Z' }, ['Approved, waiting for the site', 'Scheduled for 2026-12-08 09:30 UTC']],
    [{ kind: 'template', status: 'published', rev: 1, publishedRev: 1, hideAfter: '2026-12-01T00:00:00Z' }, ['Live on the site', 'Ended 2026-12-01 00:00 UTC']],
    [{ kind: 'prompt', status: 'published', rev: 3, publishedRev: 3, hasPrompt: true, changedSinceApproval: true }, ['Live on the site', 'Changed since approval']],
    [{ kind: 'skill', status: 'pending_review', rev: 1, factsStatus: 'rate_limited' }, ['Waiting for review', 'GitHub facts pending']],
    [{ kind: 'skill', status: 'pending_review', rev: 1, factsStatus: 'pending' }, ['Waiting for review', 'GitHub facts pending']],
    [{ kind: 'skill', status: 'pending_review', rev: 1, factsStatus: 'not_found' }, ['Waiting for review', 'Repository not found']],
  ])('labels %j', (entity, labels) => {
    const info = statusInfo(entity, now);
    expect(info.labels).toEqual(labels);
    expect(info.labels.join(' ')).not.toMatch(/live since/i);
    expect(info.publishNow).toBe(entity.status === 'approved');
  });
  it('blocks approve only for a prompt without PROMPT text', () => {
    expect(statusInfo({ kind: 'prompt', status: 'draft', rev: 1, hasPrompt: false }, now).canApprove).toBe(false);
    expect(statusInfo({ kind: 'skill', status: 'pending_review', rev: 1 }, now).canApprove).toBe(true);
  });
  it('pins the Publish now URL and value formatting', () => {
    expect(PUBLISH_NOW_URL).toBe('https://github.com/muataz94/cue-site/actions/workflows/ingest.yml');
    expect([formatValue('x'), formatValue(null), formatValue(undefined), formatValue(3), formatValue(['a'])]).toEqual(['x', '(empty)', '(empty)', '3', '["a"]']);
    expect(formatUtc('2026-12-07T05:04:03Z')).toBe('2026-12-07 05:04 UTC');
    expect(formatUtc(null)).toBe('(none)');
  });
});

describe('source guards over worker/cp-ui', () => {
  const banned = ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'DOMParser', 'srcdoc', 'eval(', 'new Function', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'serviceWorker', 'postMessage', 'http://', '@ts-ignore', '@ts-nocheck', '@ts-expect-error', '{any}', '{*}', '{Object}', '{Function}'];
  it('holds only P6 files, ASCII and LF, with @ts-check first in every .js', () => {
    const list = uiFiles();
    expect(list.length).toBeGreaterThan(5);
    for (const { path, source } of list) {
      expect(P6, path).toContain(path);
      expect(source, path).toMatch(/^[\x00-\x7F]*$/);
      expect(source, path).not.toContain('\r');
      if (path.endsWith('.js')) expect(source.split('\n')[0], path).toBe('// @ts-check');
    }
  });
  it('bans unsafe APIs, storage, http URLs, type escapes and most used/copied wording', () => {
    for (const { path, source } of uiFiles()) {
      // CP-REDESIGN E5: only the first SVG namespace literal in lib/dom.js is exempt from the http:// ban.
      const checked = path === 'lib/dom.js' ? source.replace('http://www.w3.org/2000/svg', '') : source;
      for (const word of banned) expect(checked.includes(word), `${path}: ${word}`).toBe(false);
      expect(source, path).not.toMatch(/most (used|copied)/i);
      expect(source, path).not.toMatch(/\bimport\(/);
    }
  });
  it('lets only app.js touch document, window, location, history, timers or global fetch', () => {
    for (const { path, source } of uiFiles()) {
      if (path === 'app.js' || !path.endsWith('.js')) continue;
      expect(source, path).not.toMatch(/\b(document|window|location|history)\b|(?<![\w.])fetch\(|setTimeout|clearTimeout/);
    }
  });
});


it('models textarea and input default values until their value becomes dirty (L-1)', () => {
  const doc = new FakeDocument();
  const textarea = doc.createElement('textarea');
  textarea.setAttribute('value', 'x');
  expect(textarea.value).toBe('');
  const text = doc.createTextNode('x');
  textarea.append(text);
  expect(textarea.value).toBe('x');
  textarea.value = 'typed';
  textarea.setAttribute('value', 'y');
  text.data = 'changed';
  expect(textarea.value).toBe('typed');
  const input = doc.createElement('input');
  input.setAttribute('value', 'x');
  expect(input.value).toBe('x');
  input.value = 'typed';
  input.setAttribute('value', 'y');
  expect(input.value).toBe('typed');
});

it('mounts textarea value as literal default text without adding an element (L-1)', () => {
  const doc = new FakeDocument();
  for (const value of ['abc', '<img src=x onerror=alert(1)>']) {
    mount(doc, doc.body, h('textarea', { id: 'n', value }));
    expect(doc.getElementById('n')?.value).toBe(value);
    expect(doc.getElementById('n')?.textContent).toBe(value);
    expect(countElements(doc.body)).toBe(1);
    expect(byTag(doc.body, 'img')).toEqual([]);
  }
});

it('refuses textarea value together with children (L-1)', () => {
  const doc = new FakeDocument();
  expect(() => mount(doc, doc.body, h('textarea', { value: 'a' }, 'b'))).toThrow();
});



it.each([401, 403].flatMap((status) => ['html', 'empty', 'invalid'].map((kind) => ({ status, kind }))))(
  'maps $status $kind bodies to the fixed access code without throwing (FU-b)', async ({ status, kind }) => {
    const body = kind === 'html' ? '<html>SENTINEL-HTML</html>' : kind === 'empty' ? '' : '{}';
    const api = createApi(async () => new Response(body, { status, headers: { 'Content-Type': kind === 'invalid' ? 'application/json' : 'text/html' } }));
    await expect(api.get('/api/admin/review')).resolves.toMatchObject({ ok: false, code: status === 403 ? 'access_denied' : 'unauthorized' });
  },
);

it('keeps valid JSON 401/403 envelopes and HTML 500 mapping unchanged (I-2)', async () => {
  for (const { status, code } of [{ status: 401, code: 'unauthorized' }, { status: 403, code: 'forbidden' }]) {
    const api = createApi(async () => new Response(JSON.stringify({ error: { code, message: 'SENTINEL-MSG' } }), { status, headers: { 'Content-Type': 'application/json' } }));
    await expect(api.get('/api/admin/review')).resolves.toMatchObject({ ok: false, code });
  }
  const api = createApi(async () => new Response('<html>SENTINEL-HTML</html>', { status: 500, headers: { 'Content-Type': 'text/html' } }));
  await expect(api.get('/api/admin/review')).resolves.toMatchObject({ ok: false, code: 'internal' });
});

it('renders a fixed sign-in banner with Reload after an HTML 401, never the body (I-2)', async () => {
  const api = createApi(async () => new Response('<html>SENTINEL-HTML</html>', { status: 401, headers: { 'Content-Type': 'text/html' } }));
  const result = await api.get('/api/admin/review');
  if (result.ok) throw new Error('expected an API failure');
  const doc = new FakeDocument();
  const actions: string[] = [];
  mount(doc, doc.body, renderBanner(result, { onReload: () => actions.push('reload'), onDismiss: () => actions.push('dismiss') }));
  expect(doc.body.textContent).toContain('Your session has ended. Reload the page to sign in again.');
  expect(doc.body.textContent).not.toContain('SENTINEL-HTML');
  oneByText(doc.body, 'Reload', 'button').dispatch('click');
  expect(actions).toEqual(['reload']);
});

it('shows the fixed access denied banner and Reload after HTML 403 without exposing the body (FU-b)', async () => {
  const api = createApi(async () => new Response('<html>SENTINEL-HTML</html>', { status: 403, headers: { 'Content-Type': 'text/html' } }));
  const result = await api.get('/api/admin/review');
  if (result.ok) throw new Error('expected an API failure');
  const doc = new FakeDocument();
  mount(doc, doc.body, renderBanner(result, { onReload: () => undefined, onDismiss: () => undefined }));
  expect(doc.body.textContent).toContain('Access denied. Check you are signed in with the owner account.');
  expect(doc.body.textContent).not.toContain('SENTINEL-HTML');
  expect(byTag(doc.body, 'button').map((button) => button.textContent)).toEqual(['Reload', 'Dismiss']);
  expect(bannerFor({ code: 'access_denied', retryAfter: null }).text).toBe('Access denied. Check you are signed in with the owner account.');
});


it('keeps navigator in app.js only and console out of the CP UI (13p)', () => {
  for (const { path, source } of uiFiles().filter((file) => file.path.endsWith('.js'))) {
    if (path !== 'app.js') expect(source, path).not.toMatch(/\bnavigator\b/);
    expect(source, path).not.toMatch(/\bconsole\./);
  }
});
