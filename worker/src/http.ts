import type { DbErrorCode } from './db';

export const ERRORS = Object.freeze({
  unauthorized: { status: 401, message: 'Authentication required.' },
  forbidden: { status: 403, message: 'Access forbidden.' },
  not_found: { status: 404, message: 'Not found.' },
  conflict: { status: 409, message: 'The item changed elsewhere.' },
  validation_failed: { status: 400, message: 'Validation failed.' },
  too_large: { status: 413, message: 'Request body is too large.' },
  rate_limited: { status: 429, message: 'Too many requests.' },
  upstream_unavailable: { status: 502, message: 'Upstream service unavailable.' },
  internal: { status: 500, message: 'Internal server error.' },
} as const);

export type ErrorCode = keyof typeof ERRORS;
type ErrorExtra = { fields?: Record<string, string>; current_rev?: number; retryAfter?: number };

export const cpSecurityHeaders = Object.freeze({
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none';",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
} as const);

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cpSecurityHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export function errorResponse(code: ErrorCode, extra: ErrorExtra = {}): Response {
  const error = ERRORS[code];
  const response = jsonResponse(error.status, {
    error: {
      code,
      message: error.message,
      ...(extra.fields === undefined ? {} : { fields: extra.fields }),
      ...(extra.current_rev === undefined ? {} : { current_rev: extra.current_rev }),
    },
  });
  if (extra.retryAfter !== undefined) response.headers.set('Retry-After', String(extra.retryAfter));
  return response;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

async function readStream(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; code: 'too_large' }> {
  if (body === null) return { ok: true, bytes: new Uint8Array() };
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    length += part.value.length;
    if (length > maxBytes) {
      await reader.cancel();
      return { ok: false, code: 'too_large' };
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return { ok: true, bytes };
}

async function readBody(req: Request, maxBytes: number): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; code: 'too_large' }> {
  const declared = req.headers.get('Content-Length');
  if (declared !== null && (/^\d+$/.test(declared) === false || Number(declared) > maxBytes)) return { ok: false, code: 'too_large' };
  return readStream(req.body, maxBytes);
}

export async function readJsonBody(
  req: Request,
  maxBytes = 65536,
): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; code: 'too_large' | 'validation_failed' }> {
  const read = await readBody(req, maxBytes);
  if (!read.ok) return read;
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(read.bytes);
    const value: unknown = JSON.parse(text);
    return plain(value) ? { ok: true, value } : { ok: false, code: 'validation_failed' };
  } catch {
    return { ok: false, code: 'validation_failed' };
  }
}

export async function readBytesBody(
  req: Request,
  maxBytes = 409600,
): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; code: 'too_large' }> {
  return readBody(req, maxBytes);
}

export type Route<T> = { method: string; segments: readonly string[]; value: T };
export function matchRoute<T>(method: string, pathname: string, table: readonly Route<T>[]): T | null {
  const segments = pathname.split('/').filter((part) => part !== '');
  for (const route of table) {
    if (route.method !== method || route.segments.length !== segments.length) continue;
    if (route.segments.every((part, index) => part.charAt(0) === ':' || part === segments[index])) return route.value;
  }
  return null;
}

type FetchOptions = { maxBytes: number; timeoutMs: number; headers: Record<string, string> };
export async function boundedFetch(
  fetchFn: typeof fetch,
  url: string,
  options: FetchOptions,
): Promise<{ ok: true; status: number; text: string } | { ok: false; code: 'upstream_unavailable' | 'too_large' }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    const response = await fetchFn(url, {
      redirect: 'manual', signal: controller.signal, headers: options.headers,
    });
    const declared = response.headers.get('Content-Length');
    if (declared !== null && (/^\d+$/.test(declared) === false || Number(declared) > options.maxBytes)) return { ok: false, code: 'too_large' };
    const read = await readStream(response.body, options.maxBytes);
    if (!read.ok) return read;
    try {
      return { ok: true, status: response.status, text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(read.bytes) };
    } catch {
      return { ok: false, code: 'upstream_unavailable' };
    }
  } catch {
    return { ok: false, code: 'upstream_unavailable' };
  } finally {
    clearTimeout(timer);
  }
}

export function dbErrorResponse(result: { code: DbErrorCode; field?: string; currentRev?: number }): Response {
  if (result.code === 'not_found') return errorResponse('not_found');
  if (result.code === 'conflict') return errorResponse('conflict', { current_rev: result.currentRev });
  if (result.code === 'duplicate') return errorResponse('validation_failed', { fields: { [result.field ?? 'body']: 'taken' } });
  if (result.code === 'transition_not_allowed') return errorResponse('validation_failed', { fields: { to: 'not_allowed' } });
  const field = result.field === undefined ? 'body' : result.field;
  return errorResponse('validation_failed', { fields: { [field]: result.code === 'guard_failed' ? 'required' : 'invalid' } });
}
