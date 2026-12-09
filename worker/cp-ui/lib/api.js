// @ts-check
// Same-origin JSON client for /api/admin (13o P7). It never throws to a screen.

/** @typedef {{ ok: true, status: number, data: unknown }} ApiOk */
/** @typedef {{ ok: false, status: number, code: string, fields: Record<string, string>, retryAfter: number | null, currentRev: number | null }} ApiError */
/** @typedef {ApiOk | ApiError} ApiResult */
/** @typedef {(url: string, init: RequestInit) => Promise<Response>} FetchFn */

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const plain = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {number} status
 * @param {string} code
 * @returns {ApiError}
 */
const failure = (status, code) => ({ ok: false, status, code, fields: {}, retryAfter: null, currentRev: null });

/** @typedef {(path: string, body: Record<string, unknown>) => Promise<ApiResult>} BodyCall */

/**
 * delete and putImage are optional in the type so 13o-era screen stubs without them still type-check.
 * @param {FetchFn} fetchFn
 * @returns {{ get: (path: string) => Promise<ApiResult>, post: BodyCall, patch: BodyCall, delete?: BodyCall, putImage?: (path: string, file: Blob, mime: string) => Promise<ApiResult> }}
 */
export function createApi(fetchFn) {
  /**
   * @param {string} method
   * @param {string} path
   * @param {Record<string, unknown>} [body]
   * @returns {Promise<ApiResult>}
   */
  async function call(method, path, body) {
    if (!/^\/api\/admin\/[A-Za-z0-9_/?=&%.-]*$/.test(path) || path.includes('..') || path.includes('//')) throw new Error('not an admin API path');
    return send(path, method === 'GET'
      ? { method, credentials: 'same-origin', redirect: 'manual', cache: 'no-store' }
      : { method, credentials: 'same-origin', redirect: 'manual', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Cue-CSRF': '1' }, body: JSON.stringify(body ?? {}) });
  }
  /**
   * Raw image upload (13p 6.3). A1: the item's current rev rides in the only allowed query, ?rev=<positive integer>.
   * @param {string} path
   * @param {Blob} file
   * @param {string} mime
   * @returns {Promise<ApiResult>}
   */
  async function putImage(path, file, mime) {
    if (!/^\/api\/admin\/templates\/[A-Za-z0-9_-]+\/media\/(?:desktop|phone)\?rev=[1-9][0-9]{0,8}$/.test(path)) throw new Error('not a template media path');
    if (mime !== 'image/webp' && mime !== 'image/png' && mime !== 'image/jpeg') throw new Error('not a WebP, PNG or JPEG mime');
    return send(path, { method: 'PUT', credentials: 'same-origin', redirect: 'manual', cache: 'no-store', headers: { 'Content-Type': mime, 'X-Cue-CSRF': '1' }, body: file });
  }
  /**
   * @param {string} path
   * @param {RequestInit} init
   * @returns {Promise<ApiResult>}
   */
  async function send(path, init) {
    /** @type {Response} */
    let response;
    try { response = await fetchFn(path, init); } catch { return failure(0, 'network'); }
    // Access answers an ended session with a redirect to its login page.
    if (response.type === 'opaqueredirect' || response.status === 0 || (response.status >= 300 && response.status < 400)) return failure(response.status, 'unauthorized');
    const fallback = response.status === 401 ? 'unauthorized' : response.status === 403 ? 'access_denied' : 'internal';
    /** @type {unknown} */
    let data;
    try { data = JSON.parse(await response.text()); } catch { return failure(response.status, fallback); }
    if (response.ok) return { ok: true, status: response.status, data };
    const error = plain(data) && plain(data.error) ? data.error : null;
    if (error === null || typeof error.code !== 'string') return failure(response.status, fallback);
    /** @type {Record<string, string>} */
    const fields = {};
    if (plain(error.fields)) for (const [name, rule] of Object.entries(error.fields)) if (typeof rule === 'string') fields[name] = rule;
    const retry = response.headers.get('Retry-After');
    return {
      ok: false, status: response.status, code: error.code, fields,
      retryAfter: retry !== null && /^\d{1,6}$/.test(retry) ? Number(retry) : null,
      currentRev: typeof error.current_rev === 'number' ? error.current_rev : null,
    };
  }
  return {
    /** @param {string} path */
    get: (path) => call('GET', path),
    /** @param {string} path @param {Record<string, unknown>} body */
    post: (path, body) => call('POST', path, body),
    /** @param {string} path @param {Record<string, unknown>} body */
    patch: (path, body) => call('PATCH', path, body),
    delete: (path, body) => call('DELETE', path, body),
    putImage,
  };
}
