import { afterEach, beforeAll, vi } from 'vitest';

import { createCpApp } from '../../worker/src/cp';
import { createAccessKeyCache } from '../../worker/src/access-certs';
import { applyMigrations, openTestD1 } from './d1-sqlite';
import { AUD, ENV, NOW, OWNER, TEAM, jwksOf, makeRsaKey, signJwt } from './access-jwt';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
afterEach(() => vi.restoreAllMocks());

export async function openCpApp() {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const key = makeRsaKey('key-a');
  let nowMs = NOW * 1000;
  let certFetches = 0;
  let randomByte = 1;
  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    if (url !== `https://${TEAM}/cdn-cgi/access/certs`) return new Response('', { status: 404 });
    certFetches += 1;
    return Response.json(jwksOf(key));
  };
  const app = createCpApp({
    env: { DB: opened.db, ...ENV },
    fetchFn,
    clock: () => nowMs,
    random: (length) => new Uint8Array(length).fill(randomByte++),
    keyCache: createAccessKeyCache(),
  });
  const ownerRequest = (method: string, path: string, body?: unknown): Request => {
    const token = signJwt({
      header: { alg: 'RS256', kid: key.kid, typ: 'JWT' },
      payload: { iss: `https://${TEAM}`, aud: AUD, exp: Math.floor(nowMs / 1000) + 600, iat: NOW, email: OWNER, type: 'app' },
      key,
    });
    return new Request(`https://cue-cp.example.workers.dev${path}`, {
      method,
      headers: {
        'Cf-Access-Jwt-Assertion': token,
        ...(method === 'GET' || method === 'HEAD' ? {} : {
          'Content-Type': 'application/json', Origin: 'https://cue-cp.example.workers.dev',
          'Sec-Fetch-Site': 'same-origin', 'X-Cue-CSRF': '1',
        }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  const ownerRawRequest = (method: string, path: string, body: Uint8Array, contentType: string): Request => {
    const token = signJwt({
      header: { alg: 'RS256', kid: key.kid, typ: 'JWT' },
      payload: { iss: `https://${TEAM}`, aud: AUD, exp: Math.floor(nowMs / 1000) + 600, iat: NOW, email: OWNER, type: 'app' },
      key,
    });
    return new Request(`https://cue-cp.example.workers.dev${path}`, {
      method,
      headers: {
        'Cf-Access-Jwt-Assertion': token, 'Content-Type': contentType, Origin: 'https://cue-cp.example.workers.dev',
        'Sec-Fetch-Site': 'same-origin', 'X-Cue-CSRF': '1',
      },
      body,
    });
  };
  return {
    ...opened,
    app,
    ownerRequest,
    ownerRawRequest,
    certFetches: () => certFetches,
    setNow: (value: number) => { nowMs = value; },
  };
}
