// Test-only helper for Task 13d: RSA keys made at test runtime with node:crypto,
// RS256 and HS256 token builders, and the fixed fake Access values. No key, PEM
// block or token is ever written to disk or committed.
import { createHmac, createSign, generateKeyPairSync, type KeyObject } from 'node:crypto';

export const TEAM = 'cue-test.cloudflareaccess.com';
export const ISSUER = `https://${TEAM}`;
export const AUD = '0123456789abcdef'.repeat(4);
export const OWNER = 'owner@example.com';
export const NOW = 1_800_000_000;
export const CP_URL = 'https://cue-cp.example.workers.dev/api/admin/skills';
export const CP_ORIGIN = 'https://cue-cp.example.workers.dev';

export const ENV = Object.freeze({ ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD, OWNER_EMAIL: OWNER });

export type PublicJwk = { kty: 'RSA'; kid: string; n: string; e: string };

export type RsaKey = { kid: string; privateKey: KeyObject; publicKey: KeyObject; publicJwk: PublicJwk };

export function makeRsaKey(kid: string, bits = 2048): RsaKey {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: bits });
  const jwk = publicKey.export({ format: 'jwk' });
  if (typeof jwk.n !== 'string' || typeof jwk.e !== 'string') throw new Error('RSA JWK export failed');
  return { kid, privateKey, publicKey, publicJwk: { kty: 'RSA', kid, n: jwk.n, e: jwk.e } };
}

export function b64url(input: string | Uint8Array): string {
  return Buffer.from(input).toString('base64url');
}

export function fromB64url(segment: string): Uint8Array {
  return new Uint8Array(Buffer.from(segment, 'base64url'));
}

// A header or payload is either a value (JSON-encoded, then base64url) or a raw
// segment string used verbatim, so tests can build malformed tokens.
export type Part = string | object;

function segment(part: Part): string {
  return typeof part === 'string' ? part : b64url(JSON.stringify(part));
}

export function signSegments(headerSegment: string, payloadSegment: string, key: RsaKey): string {
  const signer = createSign('RSA-SHA256');
  signer.update(`${headerSegment}.${payloadSegment}`);
  return b64url(signer.sign(key.privateKey));
}

export function signJwt(options: { header: Part; payload: Part; key: RsaKey }): string {
  const headerSegment = segment(options.header);
  const payloadSegment = segment(options.payload);
  return `${headerSegment}.${payloadSegment}.${signSegments(headerSegment, payloadSegment, options.key)}`;
}

export function hmacJwt(header: Part, payload: Part, secret: string | Uint8Array): string {
  const headerSegment = segment(header);
  const payloadSegment = segment(payload);
  const mac = createHmac('sha256', secret).update(`${headerSegment}.${payloadSegment}`).digest();
  return `${headerSegment}.${payloadSegment}.${b64url(mac)}`;
}

export type JwksEntry = PublicJwk & { alg: 'RS256'; use: 'sig' };

export function jwksOf(...keys: RsaKey[]): { keys: JwksEntry[] } {
  return { keys: keys.map((key): JwksEntry => ({ ...key.publicJwk, alg: 'RS256', use: 'sig' })) };
}
