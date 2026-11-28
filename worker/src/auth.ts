// Cloudflare Access JWT check and owner gate for the CP admin API (Task 13d).
// Pure: the caller passes the env values, the imported key set and the current
// time in epoch seconds. Nothing here reaches the network or reads a clock.
import { checkCsrf, type CsrfBody, type CsrfResult } from './csrf';

export const ACCESS_CLOCK_SKEW_SECONDS = 60;
export const ACCESS_JWT_MAX_CHARS = 8192;
export const ACCESS_HEADER_MAX_BYTES = 1024;
export const ACCESS_PAYLOAD_MAX_BYTES = 8192;
export const ACCESS_MAX_KEYS = 8;
export const OWNER_EMAIL_MAX_ENTRIES = 5;

export type AuthReason =
  | 'config_invalid'
  | 'keys_invalid'
  | 'missing_token'
  | 'token_too_large'
  | 'malformed'
  | 'alg_not_allowed'
  | 'header_invalid'
  | 'unknown_kid'
  | 'bad_signature'
  | 'claims_invalid'
  | 'wrong_issuer'
  | 'wrong_audience'
  | 'expired'
  | 'not_yet_valid'
  | 'issued_in_future'
  | 'not_owner';

export type AuthFailure = {
  ok: false;
  status: 401 | 403 | 500;
  code: 'unauthorized' | 'forbidden' | 'internal';
  reason: AuthReason;
};

export type AccessIdentity = { email: string | null; exp: number; iat: number };

// Opaque: only importAccessJwks creates one, and verifyAccessJwt accepts no other.
export type AccessKeySet = { readonly size: number };

export type AuthDeps = { keys: AccessKeySet; now: number };

type FailureShape = Readonly<{ status: AuthFailure['status']; code: AuthFailure['code'] }>;

const UNAUTHORIZED: FailureShape = Object.freeze({ status: 401, code: 'unauthorized' });
const FORBIDDEN: FailureShape = Object.freeze({ status: 403, code: 'forbidden' });
const INTERNAL: FailureShape = Object.freeze({ status: 500, code: 'internal' });

const FAILURES: Readonly<Record<AuthReason, FailureShape>> = Object.freeze({
  config_invalid: INTERNAL,
  keys_invalid: INTERNAL,
  missing_token: UNAUTHORIZED,
  token_too_large: UNAUTHORIZED,
  malformed: UNAUTHORIZED,
  alg_not_allowed: UNAUTHORIZED,
  header_invalid: UNAUTHORIZED,
  unknown_kid: UNAUTHORIZED,
  bad_signature: UNAUTHORIZED,
  claims_invalid: UNAUTHORIZED,
  wrong_issuer: UNAUTHORIZED,
  wrong_audience: UNAUTHORIZED,
  expired: UNAUTHORIZED,
  not_yet_valid: UNAUTHORIZED,
  issued_in_future: UNAUTHORIZED,
  not_owner: FORBIDDEN,
});

function fail(reason: AuthReason): AuthFailure {
  const shape = FAILURES[reason];
  return { ok: false, status: shape.status, code: shape.code, reason };
}

const TEAM_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.cloudflareaccess\.com$/;
const AUD_PATTERN = /^[0-9a-f]{64}$/;
const OWNER_PATTERN = /^[a-z0-9._%+-]{1,64}@[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/;
const KID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;
const PRINTABLE_ASCII_PATTERN = /^[\x20-\x7e]{1,254}$/;

const HEADER_MEMBERS = Object.freeze(['alg', 'kid', 'typ'] as const);
const PRIVATE_KEY_MEMBERS = Object.freeze(['d', 'p', 'q', 'dp', 'dq', 'qi', 'oth'] as const);
const MIN_MODULUS_BITS = 2048;
const MAX_MODULUS_BITS = 4096;
const MAX_AUDIENCES = 8;
const MAX_EMAIL_CHARS = 254;

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Reads an own property only; a getter or proxy trap that throws reads back undefined.
function own(value: unknown, key: string): unknown {
  try {
    if (!isRecord(value) || !Object.hasOwn(value, key)) return undefined;
    return value[key];
  } catch {
    return undefined;
  }
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

// Compares two strings over the longer length with no early exit; the length
// difference is folded in. JS engines give best-effort timing only.
export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const length = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < length; i += 1) {
    const left = i < a.length ? a.charCodeAt(i) : 0;
    const right = i < b.length ? b.charCodeAt(i) : 0;
    diff |= left ^ right;
  }
  return diff === 0;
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

function asciiTrim(value: string): string {
  let start = 0;
  let end = value.length;
  const blank = (code: number): boolean => code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d;
  while (start < end && blank(value.charCodeAt(start))) start += 1;
  while (end > start && blank(value.charCodeAt(end - 1))) end -= 1;
  return value.slice(start, end);
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

// Strict base64url: alphabet only, no padding, canonical (re-encoding gives the
// same text). Returns null on every other input.
function decodeBase64Url(text: string) {
  if (!SEGMENT_PATTERN.test(text) || text.length % 4 === 1) return null;
  const padded = text.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (text.length % 4)) % 4);
  let binary: string;
  try {
    binary = atob(padded);
  } catch {
    return null;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  if (encodeBase64Url(bytes) !== text) return null;
  return bytes;
}

function parseJsonObject(bytes: Uint8Array, maxBytes: number): Json | null {
  if (bytes.length > maxBytes) return null;
  try {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

type Config = { issuer: string; aud: string; owners: readonly string[] };

function readConfig(env: unknown): Config | null {
  const team = own(env, 'ACCESS_TEAM_DOMAIN');
  const aud = own(env, 'ACCESS_AUD');
  const ownerList = own(env, 'OWNER_EMAIL');
  if (typeof team !== 'string' || !TEAM_PATTERN.test(team)) return null;
  if (typeof aud !== 'string' || !AUD_PATTERN.test(aud)) return null;
  if (typeof ownerList !== 'string') return null;
  const entries = ownerList.split(',');
  if (entries.length < 1 || entries.length > OWNER_EMAIL_MAX_ENTRIES) return null;
  const owners: string[] = [];
  for (const entry of entries) {
    const email = asciiLower(asciiTrim(entry));
    if (!OWNER_PATTERN.test(email) || email.includes('..')) return null;
    owners.push(email);
  }
  return { issuer: `https://${team}`, aud, owners: Object.freeze(owners) };
}

type KeyEntry = { key: CryptoKey; modulusBytes: number };

// The brand: a set is valid only if this module made it.
const KEY_SETS = new WeakMap<object, ReadonlyMap<string, KeyEntry>>();

function modulusLength(bytes: Uint8Array): { bytes: number; bits: number } {
  let start = 0;
  while (start < bytes.length && bytes[start] === 0) start += 1;
  const length = bytes.length - start;
  const first = bytes[start] ?? 0;
  let topBits = 0;
  for (let value = first; value > 0; value >>= 1) topBits += 1;
  return { bytes: length, bits: length === 0 ? 0 : (length - 1) * 8 + topBits };
}

type KeyCandidate = { kid: string; n: string; e: string; modulusBytes: number };

function readKeyEntry(entry: unknown, seen: Set<string>): KeyCandidate | null {
  if (!isRecord(entry)) return null;
  for (const member of PRIVATE_KEY_MEMBERS) {
    if (Object.hasOwn(entry, member)) return null;
  }
  const kty = own(entry, 'kty');
  const kid = own(entry, 'kid');
  const n = own(entry, 'n');
  const e = own(entry, 'e');
  const alg = own(entry, 'alg');
  const use = own(entry, 'use');
  if (kty !== 'RSA' || e !== 'AQAB') return null;
  if (typeof kid !== 'string' || !KID_PATTERN.test(kid) || seen.has(kid)) return null;
  if (Object.hasOwn(entry, 'alg') && alg !== 'RS256') return null;
  if (Object.hasOwn(entry, 'use') && use !== 'sig') return null;
  if (typeof n !== 'string') return null;
  const modulus = decodeBase64Url(n);
  if (modulus === null) return null;
  const size = modulusLength(modulus);
  if (size.bits < MIN_MODULUS_BITS || size.bits > MAX_MODULUS_BITS) return null;
  seen.add(kid);
  return { kid, n, e, modulusBytes: size.bytes };
}

export async function importAccessJwks(json: unknown): Promise<{ ok: true; keys: AccessKeySet } | AuthFailure> {
  try {
    const list = own(json, 'keys');
    if (!Array.isArray(list) || list.length < 1 || list.length > ACCESS_MAX_KEYS) return fail('keys_invalid');
    const seen = new Set<string>();
    const candidates: KeyCandidate[] = [];
    for (const entry of list) {
      const candidate = readKeyEntry(entry, seen);
      if (candidate === null) return fail('keys_invalid');
      candidates.push(candidate);
    }
    const entries = new Map<string, KeyEntry>();
    for (const candidate of candidates) {
      const key = await crypto.subtle.importKey(
        'jwk',
        { kty: 'RSA', n: candidate.n, e: candidate.e, alg: 'RS256', ext: true },
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify'],
      );
      entries.set(candidate.kid, { key, modulusBytes: candidate.modulusBytes });
    }
    const keys: AccessKeySet = Object.freeze({ size: entries.size });
    KEY_SETS.set(keys, entries);
    return { ok: true, keys };
  } catch {
    return fail('keys_invalid');
  }
}

function readToken(req: Request): string | null {
  try {
    return req.headers.get('Cf-Access-Jwt-Assertion');
  } catch {
    return null;
  }
}

function readEmail(claims: Json): string | null {
  const email = own(claims, 'email');
  if (typeof email !== 'string' || email.length > MAX_EMAIL_CHARS) return null;
  return PRINTABLE_ASCII_PATTERN.test(email) ? email : null;
}

function audienceMatches(aud: unknown, expected: string): boolean {
  if (typeof aud === 'string') return constantTimeEqual(aud, expected);
  if (!Array.isArray(aud) || aud.length < 1 || aud.length > MAX_AUDIENCES) return false;
  let matched = false;
  for (const item of aud) {
    if (typeof item !== 'string') return false;
    matched = constantTimeEqual(item, expected) || matched;
  }
  return matched;
}

type Verified = { ok: true; identity: AccessIdentity; owners: readonly string[] };

async function verifyToken(req: Request, env: unknown, deps: unknown): Promise<Verified | AuthFailure> {
  const config = readConfig(env);
  if (config === null) return fail('config_invalid');
  const now = own(deps, 'now');
  if (!isTime(now)) return fail('config_invalid');
  const keySet = own(deps, 'keys');
  const entries = typeof keySet === 'object' && keySet !== null ? KEY_SETS.get(keySet) : undefined;
  if (entries === undefined) return fail('keys_invalid');

  const jwt = readToken(req);
  if (jwt === null || jwt === '') return fail('missing_token');
  if (jwt.length > ACCESS_JWT_MAX_CHARS) return fail('token_too_large');

  const parts = jwt.split('.');
  const [headerSegment, payloadSegment, signatureSegment] = parts;
  if (parts.length !== 3 || headerSegment === undefined || payloadSegment === undefined || signatureSegment === undefined) {
    return fail('malformed');
  }
  const headerBytes = decodeBase64Url(headerSegment);
  const payloadBytes = decodeBase64Url(payloadSegment);
  // An empty signature is well-formed here; the length check below refuses it.
  const signature = signatureSegment === '' ? new Uint8Array(0) : decodeBase64Url(signatureSegment);
  if (headerBytes === null || payloadBytes === null || signature === null) return fail('malformed');

  const header = parseJsonObject(headerBytes, ACCESS_HEADER_MAX_BYTES);
  if (header === null) return fail('malformed');
  if (own(header, 'alg') !== 'RS256') return fail('alg_not_allowed');
  for (const member of Object.keys(header)) {
    if (!HEADER_MEMBERS.some((allowed) => allowed === member)) return fail('header_invalid');
  }
  if (Object.hasOwn(header, 'typ') && own(header, 'typ') !== 'JWT') return fail('header_invalid');
  const kid = own(header, 'kid');
  if (typeof kid !== 'string' || !KID_PATTERN.test(kid)) return fail('header_invalid');

  const entry = entries.get(kid);
  if (entry === undefined) return fail('unknown_kid');
  if (signature.length !== entry.modulusBytes) return fail('bad_signature');

  let verified = false;
  try {
    const signed = new TextEncoder().encode(`${headerSegment}.${payloadSegment}`);
    verified = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', entry.key, signature, signed);
  } catch {
    verified = false;
  }
  if (!verified) return fail('bad_signature');

  const claims = parseJsonObject(payloadBytes, ACCESS_PAYLOAD_MAX_BYTES);
  if (claims === null) return fail('claims_invalid');
  const exp = own(claims, 'exp');
  const iat = own(claims, 'iat');
  const nbf = own(claims, 'nbf');
  const hasNbf = Object.hasOwn(claims, 'nbf');
  if (!isTime(exp) || !isTime(iat) || iat >= exp) return fail('claims_invalid');
  if (hasNbf && !isTime(nbf)) return fail('claims_invalid');
  if (Object.hasOwn(claims, 'type') && own(claims, 'type') !== 'app') return fail('claims_invalid');

  const iss = own(claims, 'iss');
  if (typeof iss !== 'string' || !constantTimeEqual(iss, config.issuer)) return fail('wrong_issuer');
  if (!audienceMatches(own(claims, 'aud'), config.aud)) return fail('wrong_audience');

  if (!(now < exp + ACCESS_CLOCK_SKEW_SECONDS)) return fail('expired');
  if (isTime(nbf) && !(nbf <= now + ACCESS_CLOCK_SKEW_SECONDS)) return fail('not_yet_valid');
  if (!(iat <= now + ACCESS_CLOCK_SKEW_SECONDS)) return fail('issued_in_future');

  return { ok: true, identity: { email: readEmail(claims), exp, iat }, owners: config.owners };
}

export async function verifyAccessJwt(
  req: Request,
  env: unknown,
  deps: unknown,
): Promise<{ ok: true; identity: AccessIdentity } | AuthFailure> {
  const verified = await verifyToken(req, env, deps);
  return verified.ok ? { ok: true, identity: verified.identity } : verified;
}

export async function requireOwner(
  req: Request,
  env: unknown,
  deps: unknown,
): Promise<{ ok: true; email: string } | AuthFailure> {
  const verified = await verifyToken(req, env, deps);
  if (!verified.ok) return verified;
  const raw = verified.identity.email;
  if (raw === null) return fail('not_owner');
  const email = asciiLower(raw);
  let matched = false;
  for (const owner of verified.owners) {
    matched = constantTimeEqual(email, owner) || matched;
  }
  return matched ? { ok: true, email } : fail('not_owner');
}

// The one entry point for every /api/admin/* route: the CSRF guard runs first
// (no signature check for a forged write), then the owner check. GET and HEAD pass the
// CSRF guard with no other check.
export async function guardAdminRequest(
  req: Request,
  env: unknown,
  deps: unknown,
  body: CsrfBody = 'json',
): Promise<{ ok: true; email: string } | AuthFailure | Extract<CsrfResult, { ok: false }>> {
  const csrf = checkCsrf(req, body);
  if (!csrf.ok) return csrf;
  return requireOwner(req, env, deps);
}
