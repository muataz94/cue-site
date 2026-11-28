import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  ACCESS_CLOCK_SKEW_SECONDS,
  ACCESS_HEADER_MAX_BYTES,
  ACCESS_JWT_MAX_CHARS,
  ACCESS_MAX_KEYS,
  ACCESS_PAYLOAD_MAX_BYTES,
  OWNER_EMAIL_MAX_ENTRIES,
  constantTimeEqual,
  guardAdminRequest,
  importAccessJwks,
  requireOwner,
  verifyAccessJwt,
  type AccessKeySet,
} from '../src/auth';
import {
  AUD,
  CP_ORIGIN,
  CP_URL,
  ENV,
  ISSUER,
  NOW,
  OWNER,
  TEAM,
  b64url,
  fromB64url,
  hmacJwt,
  jwksOf,
  makeRsaKey,
  signJwt,
  signSegments,
  type Part,
  type RsaKey,
} from '../../tests/helpers/access-jwt';

let keyA: RsaKey;
let keyB: RsaKey;
let keySmall: RsaKey;
let keys: AccessKeySet;

beforeAll(async () => {
  keyA = makeRsaKey('key-a');
  keyB = makeRsaKey('key-b');
  keySmall = makeRsaKey('key-small', 1024);
  const imported = await importAccessJwks(jwksOf(keyA, keyB));
  if (!imported.ok) throw new Error('fixture key import failed');
  keys = imported.keys;
});

const HEADER = Object.freeze({ alg: 'RS256', kid: 'key-a', typ: 'JWT' });

const STATUS_OF: Readonly<Record<string, readonly [number, string]>> = Object.freeze({
  config_invalid: [500, 'internal'],
  keys_invalid: [500, 'internal'],
  not_owner: [403, 'forbidden'],
  missing_token: [401, 'unauthorized'],
  token_too_large: [401, 'unauthorized'],
  malformed: [401, 'unauthorized'],
  alg_not_allowed: [401, 'unauthorized'],
  header_invalid: [401, 'unauthorized'],
  unknown_kid: [401, 'unauthorized'],
  bad_signature: [401, 'unauthorized'],
  claims_invalid: [401, 'unauthorized'],
  wrong_issuer: [401, 'unauthorized'],
  wrong_audience: [401, 'unauthorized'],
  expired: [401, 'unauthorized'],
  not_yet_valid: [401, 'unauthorized'],
  issued_in_future: [401, 'unauthorized'],
});

function failure(reason: string): { ok: false; status: number; code: string; reason: string } {
  const fixed = STATUS_OF[reason];
  if (fixed === undefined) throw new Error(`unknown reason in test: ${reason}`);
  return { ok: false, status: fixed[0], code: fixed[1], reason };
}

function claims(changes: Record<string, unknown> = {}): Record<string, unknown> {
  const base: Record<string, unknown> = {
    iss: ISSUER,
    aud: [AUD],
    email: OWNER,
    sub: 'subject-1',
    type: 'app',
    iat: NOW - 10,
    nbf: NOW - 10,
    exp: NOW + 600,
  };
  for (const [name, value] of Object.entries(changes)) {
    if (value === undefined) delete base[name];
    else base[name] = value;
  }
  return base;
}

function header(changes: Record<string, unknown> = {}): Record<string, unknown> {
  const base: Record<string, unknown> = { ...HEADER };
  for (const [name, value] of Object.entries(changes)) {
    if (value === undefined) delete base[name];
    else base[name] = value;
  }
  return base;
}

function token(options: { header?: Part; payload?: Part; key?: RsaKey } = {}): string {
  return signJwt({ header: options.header ?? HEADER, payload: options.payload ?? claims(), key: options.key ?? keyA });
}

function authRequest(jwt: string | null, method = 'GET', extra: Record<string, string> = {}): Request {
  const headers = new Headers(extra);
  if (jwt !== null) headers.set('Cf-Access-Jwt-Assertion', jwt);
  return new Request(CP_URL, { method, headers });
}

function depsAt(now = NOW): { keys: AccessKeySet; now: number } {
  return { keys, now };
}

async function verify(jwt: string | null, env: unknown = ENV, deps: unknown = depsAt()): Promise<unknown> {
  return verifyAccessJwt(authRequest(jwt), env, deps);
}

function segments(jwt: string): [string, string, string] {
  const parts = jwt.split('.');
  const [h, p, s] = parts;
  if (parts.length !== 3 || h === undefined || p === undefined || s === undefined) throw new Error('bad test token');
  return [h, p, s];
}

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// Flips one padding bit of the last character, so the bytes decode the same but
// the text is not the canonical encoding.
function nonCanonical(segment: string): string {
  const rest = segment.length % 4;
  const last = segment.at(-1);
  if (rest === 0 || last === undefined) throw new Error('segment has no padding bits');
  const swapped = B64_ALPHABET.charAt(B64_ALPHABET.indexOf(last) ^ 1);
  return segment.slice(0, -1) + swapped;
}

function swapMiddle(segment: string): string {
  const at = Math.floor(segment.length / 2);
  const current = segment.charAt(at);
  return segment.slice(0, at) + (current === 'A' ? 'B' : 'A') + segment.slice(at + 1);
}

function fakeModulus(bytes: number, first: number): string {
  const n = new Uint8Array(bytes).fill(0xab);
  n[0] = first;
  return b64url(n);
}

describe('importAccessJwks', () => {
  it('imports two valid keys into a frozen set', async () => {
    const result = await importAccessJwks(jwksOf(keyA, keyB));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.keys.size).toBe(2);
    expect(Object.isFrozen(result.keys)).toBe(true);
  });

  it('ignores public_cert, public_certs and extra entry members', async () => {
    const input = {
      ...jwksOf(keyA),
      public_cert: { kid: 'key-a', cert: 'text' },
      public_certs: [{ kid: 'key-a', cert: 'text' }],
    };
    const entry = { ...jwksOf(keyB).keys[0], x5c: ['text'], extra: 1 };
    expect((await importAccessJwks(input)).ok).toBe(true);
    expect((await importAccessJwks({ keys: [entry] })).ok).toBe(true);
  });

  it('accepts alg and use when absent, and 8 keys at the limit', async () => {
    expect((await importAccessJwks({ keys: [keyA.publicJwk] })).ok).toBe(true);
    const eight = Array.from({ length: ACCESS_MAX_KEYS }, (_, i) => ({ ...keyA.publicJwk, kid: `k${i}` }));
    expect((await importAccessJwks({ keys: eight })).ok).toBe(true);
  });

  it('accepts fake moduli of exactly 2048 and 4096 bits', async () => {
    for (const n of [fakeModulus(256, 0x80), fakeModulus(512, 0x80)]) {
      expect((await importAccessJwks({ keys: [{ kty: 'RSA', kid: 'fake', e: 'AQAB', n }] })).ok).toBe(true);
    }
  });

  const BAD_SETS: ReadonlyArray<readonly [string, () => unknown]> = [
    ['0 keys', () => ({ keys: [] })],
    ['9 keys', () => ({ keys: Array.from({ length: 9 }, (_, i) => ({ ...keyA.publicJwk, kid: `k${i}` })) })],
    ['duplicate kid', () => ({ keys: [keyA.publicJwk, { ...keyB.publicJwk, kid: 'key-a' }] })],
    ['kty EC', () => ({ keys: [{ ...keyA.publicJwk, kty: 'EC' }] })],
    ['kty missing', () => ({ keys: [{ kid: 'key-a', n: keyA.publicJwk.n, e: 'AQAB' }] })],
    ['e Aw', () => ({ keys: [{ ...keyA.publicJwk, e: 'Aw' }] })],
    ['1024-bit key', () => jwksOf(keySmall)],
    ['2047-bit fake modulus', () => ({ keys: [{ kty: 'RSA', kid: 'fake', e: 'AQAB', n: fakeModulus(256, 0x7f) }] })],
    ['4104-bit fake modulus', () => ({ keys: [{ kty: 'RSA', kid: 'fake', e: 'AQAB', n: fakeModulus(513, 0xab) }] })],
    ['non-canonical n', () => ({ keys: [{ ...keyA.publicJwk, n: nonCanonical(keyA.publicJwk.n) }] })],
    ['padded n', () => ({ keys: [{ ...keyA.publicJwk, n: `${keyA.publicJwk.n}==` }] })],
    ['n missing', () => ({ keys: [{ kty: 'RSA', kid: 'key-a', e: 'AQAB' }] })],
    ['alg RS512', () => ({ keys: [{ ...keyA.publicJwk, alg: 'RS512' }] })],
    ['use enc', () => ({ keys: [{ ...keyA.publicJwk, use: 'enc' }] })],
    ['private d member', () => ({ keys: [{ ...keyA.publicJwk, d: 'AQAB' }] })],
    ['private p member', () => ({ keys: [{ ...keyA.publicJwk, p: 'AQAB' }] })],
    ['private oth member', () => ({ keys: [{ ...keyA.publicJwk, oth: [] }] })],
    ['bad kid pattern', () => ({ keys: [{ ...keyA.publicJwk, kid: 'key a' }] })],
    ['kid too long', () => ({ keys: [{ ...keyA.publicJwk, kid: 'k'.repeat(129) }] })],
    ['kid not a string', () => ({ keys: [{ ...keyA.publicJwk, kid: 7 }] })],
    ['one good and one bad entry', () => ({ keys: [keyA.publicJwk, { ...keyB.publicJwk, e: 'Aw' }] })],
    ['entry null', () => ({ keys: [null] })],
    ['entry array', () => ({ keys: [[keyA.publicJwk]] })],
    ['non-object null', () => null],
    ['non-object string', () => 'keys'],
    ['top-level array', () => [keyA.publicJwk]],
    ['keys not an array', () => ({ keys: { 0: keyA.publicJwk } })],
    ['keys missing', () => ({})],
    ['inherited keys', () => Object.create({ keys: [keyA.publicJwk] })],
  ];

  it.each(BAD_SETS)('%s gives keys_invalid', async (_label, build) => {
    expect(await importAccessJwks(build())).toEqual(failure('keys_invalid'));
  });

  it('never mutates its input', async () => {
    const good = jwksOf(keyA, keyB);
    const goodBefore = structuredClone(good);
    await importAccessJwks(good);
    expect(good).toEqual(goodBefore);
    const bad = { keys: [keyA.publicJwk, { ...keyB.publicJwk, d: 'AQAB' }] };
    const badBefore = structuredClone(bad);
    await importAccessJwks(bad);
    expect(bad).toEqual(badBefore);
  });

  it('refuses a key set it did not create', async () => {
    const fakes: unknown[] = [{ ...keys }, new Map(), { size: 2 }, Object.create(keys), jwksOf(keyA), null];
    for (const fake of fakes) {
      expect(await verify(token(), ENV, { keys: fake, now: NOW })).toEqual(failure('keys_invalid'));
    }
    expect(await verify(token(), ENV, { now: NOW })).toEqual(failure('keys_invalid'));
  });
});

describe('verifyAccessJwt: config and deps', () => {
  const BAD_ENVS: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ['team missing', { ACCESS_TEAM_DOMAIN: undefined }],
    ['team empty', { ACCESS_TEAM_DOMAIN: '' }],
    ['team with https', { ACCESS_TEAM_DOMAIN: `https://${TEAM}` }],
    ['team with trailing slash', { ACCESS_TEAM_DOMAIN: `${TEAM}/` }],
    ['team evil.com', { ACCESS_TEAM_DOMAIN: 'evil.com' }],
    ['team suffix trick', { ACCESS_TEAM_DOMAIN: 'x.cloudflareaccess.com.evil' }],
    ['team upper case', { ACCESS_TEAM_DOMAIN: TEAM.toUpperCase() }],
    ['team bare suffix', { ACCESS_TEAM_DOMAIN: 'cloudflareaccess.com' }],
    ['team not a string', { ACCESS_TEAM_DOMAIN: 1 }],
    ['AUD missing', { ACCESS_AUD: undefined }],
    ['AUD empty', { ACCESS_AUD: '' }],
    ['AUD upper case', { ACCESS_AUD: AUD.toUpperCase() }],
    ['AUD 63 hex', { ACCESS_AUD: AUD.slice(1) }],
    ['AUD 65 hex', { ACCESS_AUD: `${AUD}0` }],
    ['AUD with newline', { ACCESS_AUD: `${AUD}\n` }],
    ['owner missing', { OWNER_EMAIL: undefined }],
    ['owner empty', { OWNER_EMAIL: '' }],
    ['owner 6 entries', { OWNER_EMAIL: ['a', 'b', 'c', 'd', 'e', 'f'].map((name) => `${name}@example.com`).join(',') }],
    ['owner empty entry', { OWNER_EMAIL: `${OWNER},` }],
    ['owner double at', { OWNER_EMAIL: 'a@@b' }],
    ['owner double dot', { OWNER_EMAIL: 'a..b@example.com' }],
    ['owner non-ASCII', { OWNER_EMAIL: 'own\u0435r@example.com' }],
    ['owner not a string', { OWNER_EMAIL: ['owner'] }],
  ];

  it.each(BAD_ENVS)('%s gives config_invalid', async (_label, changes) => {
    const env: Record<string, unknown> = { ...ENV };
    for (const [name, value] of Object.entries(changes)) {
      if (value === undefined) delete env[name];
      else env[name] = value;
    }
    expect(await verify(token(), env)).toEqual(failure('config_invalid'));
  });

  it('accepts 5 owner entries at the limit', async () => {
    const five = ['a', 'b', 'c', 'd'].map((name) => `${name}@example.com`).concat(OWNER).join(',');
    expect(OWNER_EMAIL_MAX_ENTRIES).toBe(5);
    expect(await requireOwner(authRequest(token()), { ...ENV, OWNER_EMAIL: five }, depsAt())).toEqual({
      ok: true,
      email: OWNER,
    });
  });

  it.each([null, undefined, 'env', 1, []])('env %j gives config_invalid', async (env) => {
    expect(await verifyAccessJwt(authRequest(token()), env, depsAt())).toEqual(failure('config_invalid'));
  });

  it('reads only own env properties', async () => {
    expect(await verify(token(), Object.create(ENV))).toEqual(failure('config_invalid'));
  });

  it.each([1.5, -1, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53, '1800000000', null, undefined])(
    'now %j gives config_invalid',
    async (now) => {
      expect(await verify(token(), ENV, { keys, now })).toEqual(failure('config_invalid'));
    },
  );

  it.each([null, undefined, 1, 'deps'])('deps %j gives config_invalid', async (deps) => {
    expect(await verifyAccessJwt(authRequest(token()), ENV, deps)).toEqual(failure('config_invalid'));
  });

  it('checks config before deps, and now before keys', async () => {
    expect(await verify(null, {}, null)).toEqual(failure('config_invalid'));
    expect(await verify(null, ENV, { keys: {}, now: 1.5 })).toEqual(failure('config_invalid'));
    expect(await verify(null, ENV, { keys: {}, now: NOW })).toEqual(failure('keys_invalid'));
  });

  it('trims and lower-cases the owner list, and every entry is an owner', async () => {
    const env = { ...ENV, OWNER_EMAIL: ' Owner@Example.com , backup@example.com' };
    expect(await requireOwner(authRequest(token()), env, depsAt())).toEqual({ ok: true, email: OWNER });
    const backup = token({ payload: claims({ email: 'backup@example.com' }) });
    expect(await requireOwner(authRequest(backup), env, depsAt())).toEqual({ ok: true, email: 'backup@example.com' });
  });
});

describe('verifyAccessJwt: transport', () => {
  it('accepts a valid token and returns the identity', async () => {
    expect(await verify(token())).toEqual({ ok: true, identity: { email: OWNER, exp: NOW + 600, iat: NOW - 10 } });
  });

  it('gives missing_token with no header or an empty header', async () => {
    expect(await verify(null)).toEqual(failure('missing_token'));
    expect(await verify('')).toEqual(failure('missing_token'));
  });

  it('never reads the token from the cookie or the Authorization header', async () => {
    const jwt = token();
    const cookieOnly = authRequest(null, 'GET', { Cookie: `CF_Authorization=${jwt}` });
    const bearerOnly = authRequest(null, 'GET', { Authorization: `Bearer ${jwt}` });
    const queryOnly = new Request(`${CP_URL}?token=${jwt}`);
    expect(await verifyAccessJwt(cookieOnly, ENV, depsAt())).toEqual(failure('missing_token'));
    expect(await verifyAccessJwt(bearerOnly, ENV, depsAt())).toEqual(failure('missing_token'));
    expect(await verifyAccessJwt(queryOnly, ENV, depsAt())).toEqual(failure('missing_token'));
  });

  it('caps the token at 8192 characters', async () => {
    expect(ACCESS_JWT_MAX_CHARS).toBe(8192);
    expect(await verify('a'.repeat(8193))).toEqual(failure('token_too_large'));
    expect(await verify('a'.repeat(8192))).toEqual(failure('malformed'));
  });

  it('refuses a payload over 8192 bytes: the 8192-character token cap stops it first', async () => {
    expect(ACCESS_PAYLOAD_MAX_BYTES).toBe(8192);
    const big = token({ payload: claims({ pad: 'x'.repeat(ACCESS_PAYLOAD_MAX_BYTES) }) });
    expect(await verify(big)).toEqual(failure('token_too_large'));
  });

  it('accepts a header of exactly 1024 bytes and refuses 1025', async () => {
    expect(ACCESS_HEADER_MAX_BYTES).toBe(1024);
    const base = JSON.stringify(HEADER);
    const exact = `${base.slice(0, -1)}${' '.repeat(1024 - base.length)}}`;
    const over = `${base.slice(0, -1)}${' '.repeat(1025 - base.length)}}`;
    expect(await verify(token({ header: b64url(exact) }))).toMatchObject({ ok: true });
    expect(await verify(token({ header: b64url(over) }))).toEqual(failure('malformed'));
  });

  const MALFORMED: ReadonlyArray<readonly [string, () => string]> = [
    ['two segments', () => segments(token()).slice(0, 2).join('.')],
    ['four segments', () => `${token()}.${segments(token())[2]}`],
    ['empty header segment', () => `.${segments(token())[1]}.${segments(token())[2]}`],
    ['empty payload segment', () => `${segments(token())[0]}..${segments(token())[2]}`],
    ['padding in header', () => { const [h, p, s] = segments(token()); return `${h}=.${p}.${s}`; }],
    ['padding in signature', () => `${token()}==`],
    ['plus sign', () => { const [h, p, s] = segments(token()); return `${h.slice(0, -1)}+.${p}.${s}`; }],
    ['slash', () => { const [h, p, s] = segments(token()); return `${h.slice(0, -1)}/.${p}.${s}`; }],
    ['space inside', () => { const [h, p, s] = segments(token()); return `${h}.${p} .${s}`; }],
    ['non-canonical header end', () => { const [h, p, s] = segments(token()); return `${nonCanonical(h)}.${p}.${s}`; }],
    ['non-canonical signature end', () => { const [h, p, s] = segments(token()); return `${h}.${p}.${nonCanonical(s)}`; }],
    ['length 1 mod 4 segment', () => { const [, p, s] = segments(token()); return `AAAAA.${p}.${s}`; }],
    ['header over 1024 bytes', () => token({ header: header({ pad: 'a'.repeat(1100) }) })],
    ['invalid UTF-8 header', () => token({ header: b64url(new Uint8Array([0x7b, 0xff, 0xfe, 0x7d])) })],
    ['header JSON array', () => token({ header: b64url('["RS256"]') })],
    ['header JSON null', () => token({ header: b64url('null') })],
    ['header JSON string', () => token({ header: b64url('"RS256"') })],
    ['header not JSON', () => token({ header: b64url('alg=RS256') })],
  ];

  it.each(MALFORMED)('%s gives malformed', async (_label, build) => {
    expect(await verify(build())).toEqual(failure('malformed'));
  });

  it('two Cf-Access-Jwt-Assertion headers read back joined and give malformed', async () => {
    const jwt = token();
    const headers = new Headers();
    headers.append('Cf-Access-Jwt-Assertion', jwt);
    headers.append('Cf-Access-Jwt-Assertion', jwt);
    expect(await verifyAccessJwt(new Request(CP_URL, { headers }), ENV, depsAt())).toEqual(failure('malformed'));
  });
});

describe('verifyAccessJwt: algorithm and header', () => {
  it('alg none with an empty signature gives alg_not_allowed', async () => {
    const h = b64url(JSON.stringify(header({ alg: 'none' })));
    const p = b64url(JSON.stringify(claims()));
    expect(await verify(`${h}.${p}.`)).toEqual(failure('alg_not_allowed'));
  });

  it('HS256 signed with the public key as the HMAC secret gives alg_not_allowed', async () => {
    const pem = keyA.publicKey.export({ type: 'spki', format: 'pem' });
    const hs = header({ alg: 'HS256' });
    expect(await verify(hmacJwt(hs, claims(), pem))).toEqual(failure('alg_not_allowed'));
    expect(await verify(hmacJwt(hs, claims(), keyA.publicJwk.n))).toEqual(failure('alg_not_allowed'));
    expect(await verify(hmacJwt(hs, claims(), fromB64url(keyA.publicJwk.n)))).toEqual(failure('alg_not_allowed'));
  });

  it.each([
    ['rs256', 'rs256'],
    ['PS256', 'PS256'],
    ['RS512', 'RS512'],
    ['ES256', 'ES256'],
    ['trailing space', 'RS256 '],
    ['number', 1],
    ['array', ['RS256']],
    ['null', null],
    ['missing', undefined],
  ])('alg %s gives alg_not_allowed even when RSA-signed', async (_label, alg) => {
    expect(await verify(token({ header: header({ alg }) }))).toEqual(failure('alg_not_allowed'));
  });

  it.each(['jku', 'jwk', 'x5u', 'x5c', 'x5t', 'crit', 'zip', 'b64', 'cty', 'extra'])(
    'header member %s gives header_invalid',
    async (member) => {
      expect(await verify(token({ header: header({ [member]: 'x' }) }))).toEqual(failure('header_invalid'));
    },
  );

  it('a __proto__ header member gives header_invalid', async () => {
    const raw = b64url('{"alg":"RS256","kid":"key-a","__proto__":{"typ":"JWT"}}');
    expect(await verify(token({ header: raw }))).toEqual(failure('header_invalid'));
  });

  it('typ must be exactly JWT when present', async () => {
    expect(await verify(token({ header: header({ typ: 'jwt' }) }))).toEqual(failure('header_invalid'));
    expect(await verify(token({ header: header({ typ: 1 }) }))).toEqual(failure('header_invalid'));
    expect(await verify(token({ header: header({ typ: undefined }) }))).toMatchObject({ ok: true });
  });

  it.each([
    ['space', 'key a'],
    ['empty', ''],
    ['too long', 'k'.repeat(129)],
    ['dot', 'key.a'],
    ['number', 1],
    ['missing', undefined],
  ])('kid %s gives header_invalid', async (_label, kid) => {
    expect(await verify(token({ header: header({ kid }) }))).toEqual(failure('header_invalid'));
  });

  it.each(['key-z', 'key-small', 'constructor', '__proto__', 'toString'])(
    'kid %s not in the set gives unknown_kid and no fallback key',
    async (kid) => {
      expect(await verify(token({ header: header({ kid }) }))).toEqual(failure('unknown_kid'));
    },
  );

  it('checks alg before the member allowlist, and members before kid', async () => {
    expect(await verify(token({ header: header({ alg: 'HS256', jku: 'x', kid: 'bad kid' }) }))).toEqual(
      failure('alg_not_allowed'),
    );
    expect(await verify(token({ header: header({ jku: 'x', kid: 'bad kid' }) }))).toEqual(failure('header_invalid'));
    expect(await verify(token({ header: header({ kid: 'key-z' }), key: keyB }))).toEqual(failure('unknown_kid'));
  });

  it('a kid of key B selects key B', async () => {
    expect(await verify(token({ header: header({ kid: 'key-b' }), key: keyB }))).toMatchObject({ ok: true });
  });
});

describe('verifyAccessJwt: signature', () => {
  it('key B signing under the kid of key A gives bad_signature', async () => {
    expect(await verify(token({ key: keyB }))).toEqual(failure('bad_signature'));
  });

  it('a flipped payload character gives bad_signature', async () => {
    const [h, p, s] = segments(token());
    expect(await verify(`${h}.${swapMiddle(p)}.${s}`)).toEqual(failure('bad_signature'));
  });

  it('a re-serialised header with the original signature gives bad_signature', async () => {
    const [, p, s] = segments(token());
    const spaced = b64url(JSON.stringify(HEADER, null, 1));
    expect(await verify(`${spaced}.${p}.${s}`)).toEqual(failure('bad_signature'));
  });

  it('a signature of the wrong length gives bad_signature before WebCrypto runs', async () => {
    const [h, p, s] = segments(token());
    const bytes = fromB64url(s);
    const short = b64url(bytes.slice(0, -1));
    const long = b64url(new Uint8Array([0, ...bytes]));
    const spy = vi.spyOn(crypto.subtle, 'verify');
    try {
      expect(await verify(`${h}.${p}.${short}`)).toEqual(failure('bad_signature'));
      expect(await verify(`${h}.${p}.${long}`)).toEqual(failure('bad_signature'));
      expect(await verify(`${h}.${p}.`)).toEqual(failure('bad_signature'));
      expect(spy).not.toHaveBeenCalled();
      expect(await verify(token())).toMatchObject({ ok: true });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('a bad signature over a garbage payload gives bad_signature, not claims_invalid', async () => {
    const h = b64url(JSON.stringify(HEADER));
    const garbage = b64url('not json {');
    const wrong = signSegments(h, garbage, keyB);
    expect(await verify(`${h}.${garbage}.${wrong}`)).toEqual(failure('bad_signature'));
    const [, , other] = segments(token());
    expect(await verify(`${h}.${b64url('[1,2]')}.${other}`)).toEqual(failure('bad_signature'));
  });
});

describe('verifyAccessJwt: claims', () => {
  const CLAIMS_INVALID: ReadonlyArray<readonly [string, () => Part]> = [
    ['invalid UTF-8 payload', () => b64url(new Uint8Array([0x7b, 0xff, 0x7d]))],
    ['payload array', () => [claims()]],
    ['payload null', () => b64url('null')],
    ['payload not JSON', () => b64url('exp=1')],
    ['exp missing', () => claims({ exp: undefined })],
    ['exp float', () => claims({ exp: NOW + 600.5 })],
    ['exp string', () => claims({ exp: String(NOW + 600) })],
    ['exp negative', () => claims({ exp: -1 })],
    ['exp unsafe integer', () => claims({ exp: 2 ** 53 })],
    ['iat missing', () => claims({ iat: undefined })],
    ['iat float', () => claims({ iat: NOW - 0.5 })],
    ['iat string', () => claims({ iat: String(NOW) })],
    ['iat negative', () => claims({ iat: -5 })],
    ['nbf float', () => claims({ nbf: NOW - 0.5 })],
    ['nbf string', () => claims({ nbf: String(NOW) })],
    ['nbf negative', () => claims({ nbf: -1 })],
    ['iat equal to exp', () => claims({ iat: NOW + 600 })],
    ['iat after exp', () => claims({ iat: NOW + 30, exp: NOW + 20 })],
    ['type org', () => claims({ type: 'org' })],
    ['type number', () => claims({ type: 1 })],
    ['inherited exp is not read', () => b64url(`{"__proto__":{"exp":${NOW + 600}},${JSON.stringify(claims({ exp: undefined })).slice(1)}`)],
  ];

  it.each(CLAIMS_INVALID)('%s gives claims_invalid', async (_label, build) => {
    expect(await verify(token({ payload: build() }))).toEqual(failure('claims_invalid'));
  });

  it('type absent passes; nbf absent passes', async () => {
    expect(await verify(token({ payload: claims({ type: undefined }) }))).toMatchObject({ ok: true });
    expect(await verify(token({ payload: claims({ nbf: undefined }) }))).toMatchObject({ ok: true });
  });

  it.each([
    ['other team', 'https://other.cloudflareaccess.com'],
    ['trailing slash', `${ISSUER}/`],
    ['http scheme', `http://${TEAM}`],
    ['upper case', ISSUER.toUpperCase()],
    ['number', 1],
    ['array', [ISSUER]],
    ['missing', undefined],
  ])('iss %s gives wrong_issuer', async (_label, iss) => {
    expect(await verify(token({ payload: claims({ iss }) }))).toEqual(failure('wrong_issuer'));
  });

  it.each([
    ['wrong string', 'f'.repeat(64)],
    ['empty array', []],
    ['9 entries', [...Array.from({ length: 8 }, (_, i) => `other-${i}`), AUD]],
    ['upper case', [AUD.toUpperCase()]],
    ['number', 5],
    ['non-string entry', [5, AUD]],
    ['prefix', [AUD.slice(0, 32)]],
    ['missing', undefined],
  ])('aud %s gives wrong_audience', async (_label, aud) => {
    expect(await verify(token({ payload: claims({ aud }) }))).toEqual(failure('wrong_audience'));
  });

  it.each([
    ['string', AUD],
    ['second entry', ['other', AUD]],
    ['8 entries', [...Array.from({ length: 7 }, (_, i) => `other-${i}`), AUD]],
  ])('aud %s passes', async (_label, aud) => {
    expect(await verify(token({ payload: claims({ aud }) }))).toMatchObject({ ok: true });
  });

  it('checks claims shape, then iss, aud, exp, nbf and iat in that order', async () => {
    const all = { iss: 'https://x.cloudflareaccess.com', aud: ['x'], exp: NOW - 100, iat: NOW + 100, nbf: NOW + 100 };
    expect(await verify(token({ payload: claims({ ...all, iat: NOW + 1000, type: 'org' }) }))).toEqual(
      failure('claims_invalid'),
    );
    expect(await verify(token({ payload: claims({ ...all, exp: NOW + 1000 }) }))).toEqual(failure('wrong_issuer'));
    expect(await verify(token({ payload: claims({ ...all, iss: ISSUER, exp: NOW + 1000 }) }))).toEqual(
      failure('wrong_audience'),
    );
    expect(await verify(token({ payload: claims({ nbf: NOW + 100, iat: NOW - 1000, exp: NOW - 100 }) }))).toEqual(
      failure('expired'),
    );
    expect(await verify(token({ payload: claims({ nbf: NOW + 100, iat: NOW + 100, exp: NOW + 1000 }) }))).toEqual(
      failure('not_yet_valid'),
    );
  });
});

describe('verifyAccessJwt: clock boundaries', () => {
  it('uses the 60 s skew on exp', async () => {
    expect(ACCESS_CLOCK_SKEW_SECONDS).toBe(60);
    expect(await verify(token({ payload: claims({ exp: NOW - 59, iat: NOW - 600, nbf: NOW - 600 }) }))).toMatchObject({
      ok: true,
    });
    expect(await verify(token({ payload: claims({ exp: NOW - 60, iat: NOW - 600, nbf: NOW - 600 }) }))).toEqual(
      failure('expired'),
    );
  });

  it('uses the 60 s skew on nbf', async () => {
    expect(await verify(token({ payload: claims({ nbf: NOW + 60, iat: NOW }) }))).toMatchObject({ ok: true });
    expect(await verify(token({ payload: claims({ nbf: NOW + 61, iat: NOW }) }))).toEqual(failure('not_yet_valid'));
  });

  it('uses the 60 s skew on iat', async () => {
    expect(await verify(token({ payload: claims({ iat: NOW + 60, nbf: undefined }) }))).toMatchObject({ ok: true });
    expect(await verify(token({ payload: claims({ iat: NOW + 61, nbf: undefined }) }))).toEqual(
      failure('issued_in_future'),
    );
  });

  it('has no hidden clock: the result follows deps.now', async () => {
    const jwt = token();
    expect(await verify(jwt, ENV, depsAt(NOW))).toMatchObject({ ok: true });
    expect(await verify(jwt, ENV, depsAt(NOW + 1000))).toEqual(failure('expired'));
    expect(await verify(jwt, ENV, depsAt(NOW - 1000))).toEqual(failure('not_yet_valid'));
    expect(await verify(jwt, ENV, depsAt(0))).toEqual(failure('not_yet_valid'));
  });
});

describe('requireOwner', () => {
  it('accepts the owner and returns the lower-cased email', async () => {
    expect(await requireOwner(authRequest(token()), ENV, depsAt())).toEqual({ ok: true, email: OWNER });
    const upper = token({ payload: claims({ email: OWNER.toUpperCase() }) });
    expect(await requireOwner(authRequest(upper), ENV, depsAt())).toEqual({ ok: true, email: OWNER });
  });

  it.each([
    ['other address', 'other@example.com'],
    ['suffix trick', `${OWNER}.evil`],
    ['prefix trick', `evil-${OWNER}`],
    ['trailing space', `${OWNER} `],
    ['leading space', ` ${OWNER}`],
    ['shorter domain', OWNER.slice(0, -1)],
    ['Cyrillic look-alike', 'owner@ex\u0430mple.com'],
    ['missing email', undefined],
    ['number', 1],
    ['array', [OWNER]],
    ['255 characters', `${'a'.repeat(255 - '@example.com'.length)}@example.com`],
    ['control character', `${OWNER}\u0000`],
  ])('%s gives not_owner', async (_label, email) => {
    const result = await requireOwner(authRequest(token({ payload: claims({ email }) })), ENV, depsAt());
    expect(result).toEqual(failure('not_owner'));
  });

  it('keeps a non-owner identity email as null when it breaks the limits', async () => {
    const long = `${'a'.repeat(243)}@example.com`;
    expect(long.length).toBe(255);
    expect(await verify(token({ payload: claims({ email: long }) }))).toMatchObject({ ok: true, identity: { email: null } });
    expect(await verify(token({ payload: claims({ email: 'x@ex\u0430mple.com' }) }))).toMatchObject({
      ok: true,
      identity: { email: null },
    });
    const max = `${'a'.repeat(242)}@example.com`;
    expect(await verify(token({ payload: claims({ email: max }) }))).toMatchObject({ ok: true, identity: { email: max } });
  });

  it('passes token failures through unchanged', async () => {
    expect(await requireOwner(authRequest(null), ENV, depsAt())).toEqual(failure('missing_token'));
    expect(await requireOwner(authRequest(token({ key: keyB })), ENV, depsAt())).toEqual(failure('bad_signature'));
  });
});

describe('results: fixed mapping and no leaks', () => {
  type Case = { reason: string; run: () => Promise<unknown>; jwt: string | null };

  function cases(): Case[] {
    const viaVerify = (reason: string, jwt: string | null, env: unknown = ENV, deps: unknown = depsAt()): Case => ({
      reason,
      jwt,
      run: () => verify(jwt, env, deps),
    });
    const other = token({ payload: claims({ email: 'secretlocal@example.com' }) });
    return [
      viaVerify('config_invalid', token(), { ...ENV, ACCESS_AUD: 'nope' }),
      viaVerify('keys_invalid', token(), ENV, { keys: {}, now: NOW }),
      viaVerify('missing_token', null),
      viaVerify('token_too_large', 'Q'.repeat(9000)),
      viaVerify('malformed', `${segments(token())[0]}.${segments(token())[1]}`),
      viaVerify('alg_not_allowed', token({ header: header({ alg: 'HS256' }) })),
      viaVerify('header_invalid', token({ header: header({ jku: 'https://evil.example/certs' }) })),
      viaVerify('unknown_kid', token({ header: header({ kid: 'secret-kid-value' }) })),
      viaVerify('bad_signature', token({ key: keyB })),
      viaVerify('claims_invalid', token({ payload: claims({ type: 'org' }) })),
      viaVerify('wrong_issuer', token({ payload: claims({ iss: 'https://evil.cloudflareaccess.com' }) })),
      viaVerify('wrong_audience', token({ payload: claims({ aud: ['f'.repeat(64)] }) })),
      viaVerify('expired', token({ payload: claims({ exp: NOW - 100, iat: NOW - 1000 }) })),
      viaVerify('not_yet_valid', token({ payload: claims({ nbf: NOW + 100, iat: NOW }) })),
      viaVerify('issued_in_future', token({ payload: claims({ iat: NOW + 100, nbf: undefined }) })),
      { reason: 'not_owner', jwt: other, run: () => requireOwner(authRequest(other), ENV, depsAt()) },
    ];
  }

  it('covers all 16 reasons, each with its fixed status and code', async () => {
    const all = cases();
    expect(new Set(all.map((item) => item.reason)).size).toBe(16);
    expect(Object.keys(STATUS_OF).sort()).toEqual(all.map((item) => item.reason).sort());
    for (const item of all) {
      expect(await item.run(), item.reason).toEqual(failure(item.reason));
    }
  });

  it('never puts token text, kid, email, AUD or team in a result', async () => {
    for (const item of cases()) {
      const text = JSON.stringify(await item.run());
      expect(Object.keys(JSON.parse(text)).sort(), item.reason).toEqual(['code', 'ok', 'reason', 'status']);
      for (const banned of ['key-a', 'secret', 'owner@', 'example', AUD, TEAM, 'evil', 'cloudflareaccess']) {
        expect(text, `${item.reason} leaks ${banned}`).not.toContain(banned);
      }
      if (item.jwt !== null) {
        for (const part of item.jwt.split('.')) {
          if (part.length >= 8) expect(text).not.toContain(part.slice(0, 8));
        }
      }
    }
  });

  it('never throws on hostile input', async () => {
    const throwing = new Proxy(
      {},
      {
        get() {
          throw new Error('trap');
        },
        has() {
          throw new Error('trap');
        },
        ownKeys() {
          throw new Error('trap');
        },
        getOwnPropertyDescriptor() {
          throw new Error('trap');
        },
        getPrototypeOf() {
          throw new Error('trap');
        },
      },
    );
    const revocable = Proxy.revocable({}, {});
    revocable.revoke();
    const revoked = revocable.proxy;
    const getterEnv = Object.defineProperty({ ...ENV }, 'ACCESS_AUD', {
      enumerable: true,
      get() {
        throw new Error('getter');
      },
    });
    const getterDeps = Object.defineProperty({ now: NOW }, 'keys', {
      enumerable: true,
      get() {
        throw new Error('getter');
      },
    });
    const throwingArray = new Proxy([keyA.publicJwk], {
      get() {
        throw new Error('trap');
      },
    });
    const jwt = token();
    const odd = (value: string): Request => authRequest(value);
    const calls: Array<() => Promise<unknown>> = [
      () => verifyAccessJwt(authRequest(jwt), null, depsAt()),
      () => verifyAccessJwt(authRequest(jwt), undefined, depsAt()),
      () => verifyAccessJwt(authRequest(jwt), 'env', depsAt()),
      () => verifyAccessJwt(authRequest(jwt), [], depsAt()),
      () => verifyAccessJwt(authRequest(jwt), throwing, depsAt()),
      () => verifyAccessJwt(authRequest(jwt), revoked, depsAt()),
      () => verifyAccessJwt(authRequest(jwt), getterEnv, depsAt()),
      () => verifyAccessJwt(authRequest(jwt), ENV, null),
      () => verifyAccessJwt(authRequest(jwt), ENV, 1),
      () => verifyAccessJwt(authRequest(jwt), ENV, throwing),
      () => verifyAccessJwt(authRequest(jwt), ENV, revoked),
      () => verifyAccessJwt(authRequest(jwt), ENV, getterDeps),
      () => verifyAccessJwt(authRequest(jwt), ENV, { now: NOW, keys: throwing }),
      () => verifyAccessJwt(authRequest(jwt), ENV, { now: NOW, keys: revoked }),
      () => Reflect.apply(verifyAccessJwt, undefined, [null, ENV, depsAt()]),
      () => Reflect.apply(verifyAccessJwt, undefined, [{}, ENV, depsAt()]),
      () => Reflect.apply(verifyAccessJwt, undefined, [throwing, ENV, depsAt()]),
      () => verifyAccessJwt(odd('.'.repeat(8000)), ENV, depsAt()),
      () => verifyAccessJwt(odd('\u00ff\u00fe.\u00ff.\u00ff'), ENV, depsAt()),
      () => verifyAccessJwt(odd('a.b.c'), ENV, depsAt()),
      () => verifyAccessJwt(odd(`${b64url('['.repeat(900))}.${segments(jwt)[1]}.${segments(jwt)[2]}`), ENV, depsAt()),
      () => importAccessJwks(throwing),
      () => importAccessJwks(revoked),
      () => importAccessJwks({ keys: throwingArray }),
      () => importAccessJwks({ keys: [throwing] }),
      () => importAccessJwks({ keys: [revoked] }),
      () => requireOwner(authRequest(jwt), null, null),
      () => Reflect.apply(requireOwner, undefined, [null, null, null]),
      () => Reflect.apply(guardAdminRequest, undefined, [null, ENV, depsAt()]),
      () => Reflect.apply(guardAdminRequest, undefined, [authRequest(jwt, 'PATCH'), ENV, depsAt(), 'svg']),
      () => guardAdminRequest(authRequest(jwt, 'PATCH'), throwing, throwing),
    ];
    expect(calls.length).toBeGreaterThanOrEqual(30);
    for (const call of calls) {
      const result = await call();
      expect(result).toMatchObject({ ok: false });
    }
  });
});

describe('guardAdminRequest', () => {
  const csrfHeaders = Object.freeze({
    Origin: CP_ORIGIN,
    'Sec-Fetch-Site': 'same-origin',
    'X-Cue-CSRF': '1',
    'Content-Type': 'application/json',
  });

  it('a valid owner token with a foreign Origin on PATCH gives 403 and costs no crypto', async () => {
    const forged = authRequest(token(), 'PATCH', { ...csrfHeaders, Origin: 'https://evil.example' });
    const spy = vi.spyOn(crypto.subtle, 'verify');
    try {
      expect(await guardAdminRequest(forged, ENV, depsAt())).toEqual({
        ok: false,
        status: 403,
        code: 'forbidden',
        reason: 'origin_mismatch',
      });
      expect(spy).not.toHaveBeenCalled();
      expect(await guardAdminRequest(authRequest(token()), ENV, depsAt())).toMatchObject({ ok: true });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('a form-encoded POST with a valid owner token gives 403', async () => {
    const form = authRequest(token(), 'POST', { ...csrfHeaders, 'Content-Type': 'application/x-www-form-urlencoded' });
    expect(await guardAdminRequest(form, ENV, depsAt())).toMatchObject({ status: 403, reason: 'content_type' });
  });

  it('a valid same-origin POST with no token gives 401', async () => {
    expect(await guardAdminRequest(authRequest(null, 'POST', csrfHeaders), ENV, depsAt())).toEqual(
      failure('missing_token'),
    );
  });

  it('a valid same-origin POST from the owner passes; from another user gives 403', async () => {
    expect(await guardAdminRequest(authRequest(token(), 'POST', csrfHeaders), ENV, depsAt())).toEqual({
      ok: true,
      email: OWNER,
    });
    const other = token({ payload: claims({ email: 'other@example.com' }) });
    expect(await guardAdminRequest(authRequest(other, 'DELETE', csrfHeaders), ENV, depsAt())).toEqual(
      failure('not_owner'),
    );
  });

  it('GET with a valid token and no CSRF headers passes; GET with no token gives 401', async () => {
    expect(await guardAdminRequest(authRequest(token()), ENV, depsAt())).toEqual({ ok: true, email: OWNER });
    expect(await guardAdminRequest(authRequest(token(), 'HEAD'), ENV, depsAt())).toEqual({ ok: true, email: OWNER });
    expect(await guardAdminRequest(authRequest(null), ENV, depsAt())).toEqual(failure('missing_token'));
  });

  it('passes the image body mode to checkCsrf', async () => {
    const image = authRequest(token(), 'PUT', { ...csrfHeaders, 'Content-Type': 'image/png' });
    expect(await guardAdminRequest(image, ENV, depsAt(), 'image')).toEqual({ ok: true, email: OWNER });
    expect(await guardAdminRequest(image, ENV, depsAt())).toMatchObject({ status: 403, reason: 'content_type' });
    const json = authRequest(token(), 'PUT', csrfHeaders);
    expect(await guardAdminRequest(json, ENV, depsAt(), 'image')).toMatchObject({ status: 403, reason: 'content_type' });
  });
});

describe('constantTimeEqual', () => {
  it.each([
    ['equal', 'owner@example.com', 'owner@example.com', true],
    ['both empty', '', '', true],
    ['different lengths', 'abc', 'abcd', false],
    ['prefix', 'abcdef', 'abcde', false],
    ['empty and non-empty', '', 'a', false],
    ['non-empty and empty', 'a', '', false],
    ['first character differs', 'xbc', 'abc', false],
    ['last character differs', 'abx', 'abc', false],
    ['NUL padding', 'abc', 'abc\u0000', false],
  ])('%s', (_label, a, b, expected) => {
    expect(constantTimeEqual(a, b)).toBe(expected);
    expect(constantTimeEqual(b, a)).toBe(expected);
  });
});

const AUTH_PATH = fileURLToPath(new URL('../src/auth.ts', import.meta.url));
const CSRF_PATH = fileURLToPath(new URL('../src/csrf.ts', import.meta.url));
const NEW_FILES = [
  AUTH_PATH,
  CSRF_PATH,
  fileURLToPath(new URL('./auth.test.ts', import.meta.url)),
  fileURLToPath(new URL('./csrf.test.ts', import.meta.url)),
  fileURLToPath(new URL('../../tests/helpers/access-jwt.ts', import.meta.url)),
];

const BANNED_IN_MODULES: ReadonlyArray<readonly [string, RegExp]> = [
  ['node-builtin', /node:/],
  ['process', /\bprocess\b/],
  ['buffer', /\bBuffer\b/],
  ['network', /\bfetch\b/],
  ['clock', /\bDate\b/],
  ['performance', /\bperformance\b/],
  ['math-random', /Math\.random/],
  ['random-values', /getRandomValues/],
  ['random-uuid', /randomUUID/],
  ['console', /\bconsole\b/],
  ['require', /\brequire\s*\(/],
  ['dynamic-import', /\bimport\s*\(/],
  ['eval', /\beval\s*\(/],
  ['new-function', /\bnew\s+Function\b/],
  ['timer', /\bsetTimeout\b/],
  ['any-type', /\bany\b/],
  ['ts-comment', /@ts-/],
  ['as-cast', /\bas (?!const\b)/],
  ['non-null', /[\w)\]]!(?!=)/],
  ['most-label', /most (used|copied)/i],
];

function importSources(source: string): string[] {
  return [...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
}

function sourceProblems(auth: string, csrf: string): string[] {
  const problems: string[] = [];
  const modules: ReadonlyArray<readonly [string, string]> = [['auth', auth], ['csrf', csrf]];
  for (const [name, source] of modules) {
    for (const [code, pattern] of BANNED_IN_MODULES) {
      if (pattern.test(source)) problems.push(`${name}:${code}`);
    }
    const cryptoUses = source.match(/\bcrypto\b[\w.]*/g) ?? [];
    if (cryptoUses.some((use) => use !== 'crypto.subtle.importKey' && use !== 'crypto.subtle.verify')) {
      problems.push(`${name}:crypto-use`);
    }
  }
  if (JSON.stringify(importSources(auth)) !== JSON.stringify(['./csrf'])) problems.push('auth:imports');
  if ((auth.match(/^import\b/gm) ?? []).length !== 1) problems.push('auth:import-count');
  if (importSources(csrf).length !== 0 || /\bimport\b/.test(csrf)) problems.push('csrf:imports');
  if (/cookie/i.test(auth) || /CF_Authorization/.test(auth)) problems.push('auth:cookie');
  if (!auth.includes("'Cf-Access-Jwt-Assertion'")) problems.push('auth:header-name');
  if ((auth.match(/\bconstantTimeEqual\(/g) ?? []).length - 1 < 3) problems.push('auth:constant-time');
  return problems;
}

function fileProblems(name: string, text: string): string[] {
  const problems: string[] = [];
  if (!/^[\x00-\x7f]*$/.test(text)) problems.push(`${name}:non-ascii`);
  if (text.includes('\r')) problems.push(`${name}:crlf`);
  if (text.includes(`${'-'.repeat(5)}BEGIN`)) problems.push(`${name}:pem`);
  if (text.includes(`ey${'J'}`)) problems.push(`${name}:jwt-literal`);
  for (const match of text.matchAll(/[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g)) {
    if ((match[1] ?? '').toLowerCase() !== 'example.com') problems.push(`${name}:email-domain`);
  }
  if (/most (used|copied)/i.test(text)) problems.push(`${name}:most-label`);
  return problems;
}

describe('source guards', () => {
  const auth = readFileSync(AUTH_PATH, 'utf8');
  const csrf = readFileSync(CSRF_PATH, 'utf8');

  it('auth.ts and csrf.ts pass every module rule', () => {
    expect(sourceProblems(auth, csrf)).toEqual([]);
  });

  it('every new Task 13d file is ASCII, LF, and free of keys, tokens and real emails', () => {
    const problems = NEW_FILES.flatMap((path) => fileProblems(path, readFileSync(path, 'utf8')));
    expect(problems).toEqual([]);
  });

  it('detects scratch module violations', () => {
    const scratch: ReadonlyArray<readonly [string, string, string]> = [
      ['auth', "import { x } from 'node:crypto';", 'auth:node-builtin'],
      ['auth', 'process.env.X;', 'auth:process'],
      ['auth', 'Buffer.from("");', 'auth:buffer'],
      ['auth', 'await fetch(url);', 'auth:network'],
      ['auth', 'Date.now();', 'auth:clock'],
      ['csrf', 'performance.now();', 'csrf:performance'],
      ['csrf', 'Math.random();', 'csrf:math-random'],
      ['auth', 'crypto.getRandomValues(x);', 'auth:random-values'],
      ['auth', 'crypto.randomUUID();', 'auth:random-uuid'],
      ['csrf', 'console.log(1);', 'csrf:console'],
      ['auth', "require('x');", 'auth:require'],
      ['auth', "await import('x');", 'auth:dynamic-import'],
      ['csrf', 'eval("1");', 'csrf:eval'],
      ['auth', 'new Function("1");', 'auth:new-function'],
      ['auth', 'setTimeout(f, 1);', 'auth:timer'],
      ['auth', 'let v: any;', 'auth:any-type'],
      ['csrf', '// @ts-ignore', 'csrf:ts-comment'],
      ['auth', 'const v = x as string;', 'auth:as-cast'],
      ['auth', 'const v = x!.y;', 'auth:non-null'],
      ['csrf', `const label = 'Most ${'used'}';`, 'csrf:most-label'],
      ['auth', 'crypto.subtle.sign(a, b, c);', 'auth:crypto-use'],
      ['auth', "import { y } from './other';", 'auth:imports'],
      ['auth', "import { y } from './csrf';", 'auth:import-count'],
      ['csrf', "import { y } from './auth';", 'csrf:imports'],
      ['auth', "headers.get('Cookie');", 'auth:cookie'],
      ['auth', 'const n = "CF_Authorization";', 'auth:cookie'],
    ];
    for (const [target, line, code] of scratch) {
      const problems = target === 'auth' ? sourceProblems(`${auth}\n${line}\n`, csrf) : sourceProblems(auth, `${csrf}\n${line}\n`);
      expect(problems, line).toContain(code);
    }
    expect(sourceProblems(auth.replaceAll("'Cf-Access-Jwt-Assertion'", "'X-Token'"), csrf)).toContain('auth:header-name');
    expect(sourceProblems(auth.replaceAll('constantTimeEqual(', 'plainEqual('), csrf)).toContain('auth:constant-time');
  });

  it('detects scratch file violations', () => {
    expect(fileProblems('scratch', 'const a = "\u00e9";')).toContain('scratch:non-ascii');
    expect(fileProblems('scratch', 'a\r\nb')).toContain('scratch:crlf');
    expect(fileProblems('scratch', `${'-'.repeat(5)}BEGIN PUBLIC KEY`)).toContain('scratch:pem');
    expect(fileProblems('scratch', `const t = 'ey${'J'}hbGciOi';`)).toContain('scratch:jwt-literal');
    expect(fileProblems('scratch', `const e = 'someone${'@'}gmail.com';`)).toContain('scratch:email-domain');
    expect(fileProblems('scratch', `Most ${'copied'} prompts`)).toContain('scratch:most-label');
    expect(fileProblems('scratch', `const e = 'someone${'@'}example.com';`)).toEqual([]);
  });
});
