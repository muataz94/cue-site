// CSRF guard for the CP admin API (Task 13d). Pure and stateless: it reads the
// method, the URL and four headers once each, and never reads the body.

export const SAFE_METHODS = Object.freeze(['GET', 'HEAD'] as const);
export const UNSAFE_METHODS = Object.freeze(['POST', 'PUT', 'PATCH', 'DELETE'] as const);

export type CsrfBody = 'json' | 'image';

export type CsrfReason =
  | 'method'
  | 'origin_missing'
  | 'origin_mismatch'
  | 'fetch_site'
  | 'csrf_header'
  | 'content_type';

export type CsrfResult = { ok: true } | { ok: false; status: 403; code: 'forbidden'; reason: CsrfReason };

const IMAGE_TYPES = Object.freeze(['image/webp', 'image/png', 'image/jpeg'] as const);

function refuse(reason: CsrfReason): CsrfResult {
  return { ok: false, status: 403, code: 'forbidden', reason };
}

function isUnsafeMethod(method: string): boolean {
  return UNSAFE_METHODS.some((allowed) => allowed === method);
}

export function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.some((allowed) => allowed === method);
}

// Lower-cases A-Z only; every other code unit is kept unchanged.
function asciiLower(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    out += code >= 0x41 && code <= 0x5a ? String.fromCharCode(code + 0x20) : value.charAt(i);
  }
  return out;
}

// Strips optional whitespace (space and tab) from both ends.
function trimOws(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && (value.charAt(start) === ' ' || value.charAt(start) === '\t')) start += 1;
  while (end > start && (value.charAt(end - 1) === ' ' || value.charAt(end - 1) === '\t')) end -= 1;
  return value.slice(start, end);
}

function jsonContentType(value: string): boolean {
  const parts = value.split(';');
  if (parts.length > 2) return false;
  const media = parts[0];
  if (media === undefined || asciiLower(trimOws(media)) !== 'application/json') return false;
  if (parts.length === 1) return true;
  const param = parts[1];
  if (param === undefined) return false;
  const pair = param.split('=');
  if (pair.length !== 2) return false;
  const name = pair[0];
  const charset = pair[1];
  if (name === undefined || charset === undefined) return false;
  return asciiLower(trimOws(name)) === 'charset' && asciiLower(trimOws(charset)) === 'utf-8';
}

function contentTypeAllowed(value: string | null, body: unknown): boolean {
  if (value === null) return false;
  if (body === 'json') return jsonContentType(value);
  if (body === 'image') return IMAGE_TYPES.some((allowed) => allowed === value);
  return false;
}

function httpsOrigin(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.origin : null;
  } catch {
    return null;
  }
}

export function checkCsrf(req: Request, body: CsrfBody = 'json'): CsrfResult {
  try {
    const method = req.method;
    if (typeof method !== 'string') return refuse('method');
    if (isSafeMethod(method)) return { ok: true };
    if (!isUnsafeMethod(method)) return refuse('method');

    const headers = req.headers;
    const origin = headers.get('Origin');
    if (origin === null) return refuse('origin_missing');
    const expected = httpsOrigin(req.url);
    if (expected === null || origin !== expected) return refuse('origin_mismatch');

    const fetchSite = headers.get('Sec-Fetch-Site');
    if (fetchSite !== null && fetchSite !== 'same-origin') return refuse('fetch_site');

    if (headers.get('X-Cue-CSRF') !== '1') return refuse('csrf_header');

    if (!contentTypeAllowed(headers.get('Content-Type'), body)) return refuse('content_type');
    return { ok: true };
  } catch {
    // An unreadable request is refused; it can never pass.
    return refuse('method');
  }
}
