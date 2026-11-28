import { describe, expect, it } from 'vitest';

import { SAFE_METHODS, UNSAFE_METHODS, checkCsrf, isSafeMethod } from '../src/csrf';

const CP_URL = 'https://cue-cp.example.workers.dev/api/admin/skills';
const CP_ORIGIN = 'https://cue-cp.example.workers.dev';

const VALID_JSON = Object.freeze({
  Origin: CP_ORIGIN,
  'Sec-Fetch-Site': 'same-origin',
  'X-Cue-CSRF': '1',
  'Content-Type': 'application/json',
});

function headersWith(changes: Record<string, string | null>, base: Record<string, string> = VALID_JSON): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(base)) {
    if (!Object.hasOwn(changes, name)) headers.set(name, value);
  }
  for (const [name, value] of Object.entries(changes)) {
    if (value !== null) headers.set(name, value);
  }
  return headers;
}

function request(method: string, changes: Record<string, string | null> = {}, url = CP_URL): Request {
  return new Request(url, { method, headers: headersWith(changes) });
}

// Node's Request refuses TRACE and upper-cases 'post' and 'get', so an own
// property reports the raw method the way another runtime could.
function rawMethodRequest(method: string): Request {
  const item = new Request(CP_URL, { method: 'POST', headers: headersWith({}) });
  Object.defineProperty(item, 'method', { value: method });
  return item;
}

describe('checkCsrf: methods', () => {
  it.each(['GET', 'HEAD'])('%s passes with no headers at all', (method) => {
    expect(checkCsrf(new Request(CP_URL, { method }))).toEqual({ ok: true });
  });

  it.each(['OPTIONS', 'patch', 'FOO'])('%s gives method even with valid CSRF headers', (method) => {
    expect(checkCsrf(request(method))).toEqual({ ok: false, status: 403, code: 'forbidden', reason: 'method' });
  });

  it.each(['TRACE', 'post', 'get', 'head', 'Post', 'POST '])('raw method %j gives method', (method) => {
    expect(checkCsrf(rawMethodRequest(method))).toEqual({
      ok: false,
      status: 403,
      code: 'forbidden',
      reason: 'method',
    });
  });

  it('raw POST through the same helper still passes, so the helper is sound', () => {
    expect(checkCsrf(rawMethodRequest('POST'))).toEqual({ ok: true });
  });

  it('isSafeMethod accepts only exact GET and HEAD', () => {
    expect(isSafeMethod('GET')).toBe(true);
    expect(isSafeMethod('HEAD')).toBe(true);
    for (const method of ['get', 'head', 'OPTIONS', 'POST', 'PATCH', 'DELETE', 'PUT', 'TRACE', '', 'GET ']) {
      expect(isSafeMethod(method), method).toBe(false);
    }
  });
});

const ORIGIN_DEFECTS: ReadonlyArray<readonly [string, Record<string, string | null>, string]> = [
  ['no Origin', { Origin: null }, 'origin_missing'],
  ['Origin null', { Origin: 'null' }, 'origin_mismatch'],
  ['foreign host', { Origin: 'https://evil.example' }, 'origin_mismatch'],
  ['same-site sibling Worker', { Origin: 'https://cue.example.workers.dev' }, 'origin_mismatch'],
  ['http scheme', { Origin: 'http://cue-cp.example.workers.dev' }, 'origin_mismatch'],
  ['other port', { Origin: 'https://cue-cp.example.workers.dev:8443' }, 'origin_mismatch'],
  ['explicit default port', { Origin: 'https://cue-cp.example.workers.dev:443' }, 'origin_mismatch'],
  ['upper-case host', { Origin: 'https://CUE-CP.example.workers.dev' }, 'origin_mismatch'],
  ['trailing slash', { Origin: 'https://cue-cp.example.workers.dev/' }, 'origin_mismatch'],
  ['Origin with path', { Origin: CP_URL }, 'origin_mismatch'],
  ['two Origin values', { Origin: `${CP_ORIGIN}, ${CP_ORIGIN}` }, 'origin_mismatch'],
];

const FETCH_SITE_DEFECTS: ReadonlyArray<readonly [string, Record<string, string | null>, string]> = [
  ['same-site', { 'Sec-Fetch-Site': 'same-site' }, 'fetch_site'],
  ['cross-site', { 'Sec-Fetch-Site': 'cross-site' }, 'fetch_site'],
  ['none', { 'Sec-Fetch-Site': 'none' }, 'fetch_site'],
  ['upper-case same-origin', { 'Sec-Fetch-Site': 'Same-Origin' }, 'fetch_site'],
  ['empty', { 'Sec-Fetch-Site': '' }, 'fetch_site'],
];

const CSRF_HEADER_DEFECTS: ReadonlyArray<readonly [string, Record<string, string | null>, string]> = [
  ['missing X-Cue-CSRF', { 'X-Cue-CSRF': null }, 'csrf_header'],
  ['X-Cue-CSRF 0', { 'X-Cue-CSRF': '0' }, 'csrf_header'],
  ['X-Cue-CSRF true', { 'X-Cue-CSRF': 'true' }, 'csrf_header'],
  ['X-Cue-CSRF 11', { 'X-Cue-CSRF': '11' }, 'csrf_header'],
  ['X-Cue-CSRF 1 1', { 'X-Cue-CSRF': '1 1' }, 'csrf_header'],
  ['X-Cue-CSRF empty', { 'X-Cue-CSRF': '' }, 'csrf_header'],
];

const CONTENT_TYPE_DEFECTS: ReadonlyArray<readonly [string, Record<string, string | null>, string]> = [
  ['missing Content-Type', { 'Content-Type': null }, 'content_type'],
  ['text/plain', { 'Content-Type': 'text/plain' }, 'content_type'],
  ['form encoding', { 'Content-Type': 'application/x-www-form-urlencoded' }, 'content_type'],
  ['multipart', { 'Content-Type': 'multipart/form-data; boundary=x' }, 'content_type'],
  ['json-patch', { 'Content-Type': 'application/json-patch+json' }, 'content_type'],
  ['jsonx', { 'Content-Type': 'application/jsonx' }, 'content_type'],
  ['latin1 charset', { 'Content-Type': 'application/json; charset=latin1' }, 'content_type'],
  ['extra parameter', { 'Content-Type': 'application/json; charset=utf-8; x=1' }, 'content_type'],
  ['other parameter', { 'Content-Type': 'application/json; x=1' }, 'content_type'],
  ['quoted charset', { 'Content-Type': 'application/json; charset="utf-8"' }, 'content_type'],
  ['empty parameter', { 'Content-Type': 'application/json;' }, 'content_type'],
  ['two media types', { 'Content-Type': 'application/json, text/plain' }, 'content_type'],
  ['image type in JSON mode', { 'Content-Type': 'image/png' }, 'content_type'],
  ['non-breaking space', { 'Content-Type': 'application/json\u00a0' }, 'content_type'],
];

describe.each(UNSAFE_METHODS)('checkCsrf: %s', (method) => {
  it('passes a fully valid request', () => {
    expect(checkCsrf(request(method))).toEqual({ ok: true });
  });

  it.each([...ORIGIN_DEFECTS, ...FETCH_SITE_DEFECTS, ...CSRF_HEADER_DEFECTS, ...CONTENT_TYPE_DEFECTS])(
    '%s gives its exact reason',
    (_label, changes, reason) => {
      expect(checkCsrf(request(method, changes))).toEqual({ ok: false, status: 403, code: 'forbidden', reason });
    },
  );

  it.each([
    ['mixed-case media type', { 'Content-Type': 'Application/JSON' }],
    ['upper-case charset', { 'Content-Type': 'application/json;charset=UTF-8' }],
    ['spaced charset', { 'Content-Type': 'application/json; charset=utf-8' }],
    ['spaces round the separator', { 'Content-Type': 'application/json ;  charset = utf-8' }],
    ['no Sec-Fetch-Site header', { 'Sec-Fetch-Site': null }],
  ])('%s passes', (_label, changes) => {
    expect(checkCsrf(request(method, changes))).toEqual({ ok: true });
  });
});

describe('checkCsrf: request URL, image mode, order and output', () => {
  it('fails an http request URL even when Origin equals it', () => {
    const insecure = 'http://cue-cp.example.workers.dev/api/admin/skills';
    expect(checkCsrf(request('POST', { Origin: 'http://cue-cp.example.workers.dev' }, insecure))).toEqual({
      ok: false,
      status: 403,
      code: 'forbidden',
      reason: 'origin_mismatch',
    });
  });

  it('two X-Cue-CSRF headers read back joined and fail', () => {
    const headers = headersWith({});
    headers.append('X-Cue-CSRF', '1');
    expect(headers.get('X-Cue-CSRF')).toBe('1, 1');
    expect(checkCsrf(new Request(CP_URL, { method: 'POST', headers }))).toMatchObject({ reason: 'csrf_header' });
  });

  it('records that Headers strips outer whitespace, so "1 " on the wire reads back as "1"', () => {
    expect(new Headers({ 'X-Cue-CSRF': '1 ' }).get('X-Cue-CSRF')).toBe('1');
  });

  it.each(['image/webp', 'image/png', 'image/jpeg'])('image mode passes %s', (type) => {
    expect(checkCsrf(request('PUT', { 'Content-Type': type }), 'image')).toEqual({ ok: true });
  });

  it.each([
    'image/svg+xml',
    'image/png; x=1',
    'image/png;',
    'Image/PNG',
    'image/gif',
    'application/json',
    'image/jpg',
  ])('image mode refuses %s', (type) => {
    expect(checkCsrf(request('PUT', { 'Content-Type': type }), 'image')).toEqual({
      ok: false,
      status: 403,
      code: 'forbidden',
      reason: 'content_type',
    });
  });

  it('defaults to JSON mode', () => {
    expect(checkCsrf(request('POST'))).toEqual(checkCsrf(request('POST'), 'json'));
    expect(checkCsrf(request('POST', { 'Content-Type': 'image/png' }))).toMatchObject({ reason: 'content_type' });
  });

  it('an unknown body mode gives content_type for writes and ok for reads', () => {
    const write: unknown = Reflect.apply(checkCsrf, undefined, [request('POST'), 'svg']);
    expect(write).toEqual({ ok: false, status: 403, code: 'forbidden', reason: 'content_type' });
    const read: unknown = Reflect.apply(checkCsrf, undefined, [new Request(CP_URL), 'svg']);
    expect(read).toEqual({ ok: true });
  });

  it('reports the first failing check in the fixed order', () => {
    const broken = {
      Origin: null,
      'Sec-Fetch-Site': 'cross-site',
      'X-Cue-CSRF': null,
      'Content-Type': 'text/plain',
    };
    expect(checkCsrf(request('OPTIONS', broken))).toMatchObject({ reason: 'method' });
    expect(checkCsrf(request('POST', broken))).toMatchObject({ reason: 'origin_missing' });
    expect(checkCsrf(request('POST', { ...broken, Origin: 'https://evil.example' }))).toMatchObject({
      reason: 'origin_mismatch',
    });
    expect(checkCsrf(request('POST', { ...broken, Origin: CP_ORIGIN }))).toMatchObject({ reason: 'fetch_site' });
    expect(
      checkCsrf(request('POST', { ...broken, Origin: CP_ORIGIN, 'Sec-Fetch-Site': 'same-origin' })),
    ).toMatchObject({ reason: 'csrf_header' });
    expect(
      checkCsrf(request('POST', { ...broken, Origin: CP_ORIGIN, 'Sec-Fetch-Site': 'same-origin', 'X-Cue-CSRF': '1' })),
    ).toMatchObject({ reason: 'content_type' });
    expect(
      checkCsrf(
        request('POST', {
          ...broken,
          Origin: CP_ORIGIN,
          'Sec-Fetch-Site': 'same-origin',
          'X-Cue-CSRF': '1',
          'Content-Type': 'application/json',
        }),
      ),
    ).toEqual({ ok: true });
  });

  it('never puts header text in the result', () => {
    const cases = [
      request('POST', { Origin: 'https://evil.example' }),
      request('POST', { 'Sec-Fetch-Site': 'evil-site' }),
      request('POST', { 'X-Cue-CSRF': 'evil' }),
      request('POST', { 'Content-Type': 'text/evil' }),
      request('EVIL'),
    ];
    for (const item of cases) {
      const result = checkCsrf(item);
      const text = JSON.stringify(result);
      expect(text).not.toContain('evil');
      expect(Object.keys(result).sort()).toEqual(['code', 'ok', 'reason', 'status']);
    }
  });

  it('never throws on an unreadable request', () => {
    const hostile: unknown[] = [null, undefined, 1, {}, { method: 'POST' }, { method: 'POST', headers: null }];
    for (const item of hostile) {
      let result: unknown;
      expect(() => {
        result = Reflect.apply(checkCsrf, undefined, [item]);
      }).not.toThrow();
      expect(result).toEqual({ ok: false, status: 403, code: 'forbidden', reason: 'method' });
    }
  });

  it('exports frozen method lists', () => {
    expect(SAFE_METHODS).toEqual(['GET', 'HEAD']);
    expect(UNSAFE_METHODS).toEqual(['POST', 'PUT', 'PATCH', 'DELETE']);
    expect(Object.isFrozen(SAFE_METHODS)).toBe(true);
    expect(Object.isFrozen(UNSAFE_METHODS)).toBe(true);
  });
});
