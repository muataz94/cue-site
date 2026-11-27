import { readdirSync, readFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import { parseHeadersFile } from './helpers/static-rules';

// A full Astro build can be slow on Windows under load. This timeout applies only to the build hook.
const BUILD_TIMEOUT_MS = 120_000;

const repositoryRoot = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const distRoot = join(repositoryRoot, 'dist');
const headersPath = join(repositoryRoot, 'public', '_headers');
const youtubeFrame = 'https://www.youtube-nocookie.com';
const csp = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' https://i.ytimg.com data:; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com; media-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'; manifest-src 'self'; worker-src 'none'; upgrade-insecure-requests";
const permissions = 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), accelerometer=(self "https://www.youtube-nocookie.com"), gyroscope=(self "https://www.youtube-nocookie.com"), autoplay=(self "https://www.youtube-nocookie.com"), clipboard-write=(self "https://www.youtube-nocookie.com"), encrypted-media=(self "https://www.youtube-nocookie.com"), fullscreen=(self "https://www.youtube-nocookie.com"), picture-in-picture=(self "https://www.youtube-nocookie.com")';

function filesBelow(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(path) : [path];
  });
}

function headerMap(headers: [string, string][]): Map<string, string> {
  return new Map(headers);
}

function cspMap(value: string): Map<string, Set<string>> {
  return new Map(
    value.split(';').map((part) => {
      const [name, ...sources] = part.trim().split(/\s+/gu);
      if (name === undefined || name === '') throw new Error('invalid CSP');
      return [name, new Set(sources)];
    }),
  );
}

beforeAll(() => {
  const astroCli = join(repositoryRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
  const args = [astroCli, 'build'];
  const build = spawnSync(process.execPath, args, {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  const details = [
    'site build must succeed before headers checks',
    `spawn: ${JSON.stringify([process.execPath, ...args])}`,
    `node: ${process.version}`,
    `error: ${build.error?.message ?? 'none'}`,
    `stdout: ${build.stdout}`,
    `stderr: ${build.stderr}`,
  ].join('\n');
  expect(build.status, details).toBe(0);
}, BUILD_TIMEOUT_MS);

describe('Cloudflare static headers', () => {
  it('parses CRLF and rejects a header before a path pattern', () => {
    expect(parseHeadersFile('/*\r\n  X-Test: yes\r\n')).toEqual([
      { pattern: '/*', headers: [['X-Test', 'yes']] },
    ]);
    expect(() => parseHeadersFile('  X-Test: no\n')).toThrow('header before pattern');
  });

  it('contains only the exact general and immutable-asset rules', () => {
    const source = readFileSync(headersPath, 'utf8');
    expect(source).not.toContain('\r');
    expect(source.endsWith('\n')).toBe(true);
    expect(source.endsWith('\n\n')).toBe(false);
    const lines = source.split('\n');
    expect(lines.every((line) => line.length <= 2_000)).toBe(true);
    const rules = parseHeadersFile(source);
    expect(rules.length).toBeLessThanOrEqual(100);
    expect(rules.map(({ pattern }) => pattern)).toEqual(['/*', '/_astro/*']);
    expect(readFileSync(join(distRoot, '_headers'), 'utf8')).toBe(source);

    const general = headerMap(rules[0]?.headers ?? []);
    expect(Object.fromEntries(general)).toEqual({
      'Content-Security-Policy': csp,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'DENY',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Strict-Transport-Security': 'max-age=31536000',
      'Permissions-Policy': permissions,
    });
    expect(rules[1]?.headers).toEqual([
      ['Cache-Control', 'public, max-age=31536000, immutable'],
    ]);

    for (const value of rules.flatMap(({ headers }) => headers.map(([, value]) => value))) {
      expect(value).not.toMatch(/unsafe-inline|unsafe-eval|'sha|nonce-|(?:^|\s)\*|http:/iu);
      expect(value).not.toContain('no-transform');
    }
    expect(general.get('Strict-Transport-Security')).not.toMatch(/includeSubDomains|preload/iu);
  });

  it('pins the complete CSP directive set', () => {
    const rules = parseHeadersFile(readFileSync(headersPath, 'utf8'));
    const actual = cspMap(headerMap(rules[0]?.headers ?? []).get('Content-Security-Policy') ?? '');
    const expected = cspMap(csp);
    expect([...actual.keys()]).toEqual([...expected.keys()]);
    for (const [directive, sources] of expected) {
      expect(actual.get(directive), directive).toEqual(sources);
    }
    expect(actual.get('frame-ancestors')).toEqual(new Set(["'none'"]));
    expect(actual.get('object-src')).toEqual(new Set(["'none'"]));
    expect(actual.get('base-uri')).toEqual(new Set(["'self'"]));
  });

  it('grants every facade feature only to self and the no-cookie frame', () => {
    const facade = readFileSync(join(repositoryRoot, 'src', 'scripts', 'video-facade.ts'), 'utf8');
    const allow = facade.match(/setAttribute\('allow', '([^']+)'\)/u)?.[1];
    expect(allow).toBeDefined();
    const features = (allow ?? '').split(';').map((feature) => feature.trim());
    const rules = parseHeadersFile(readFileSync(headersPath, 'utf8'));
    const policy = headerMap(rules[0]?.headers ?? []).get('Permissions-Policy') ?? '';
    for (const feature of features) {
      expect(policy, feature).toContain(`${feature}=(self "${youtubeFrame}")`);
    }
    expect(facade).toContain("frame.setAttribute('allowfullscreen', '')");
    expect(policy).toContain(`fullscreen=(self "${youtubeFrame}")`);
  });
});

describe('built pages comply with the CSP', () => {
  it('uses only allowed resource origins and inline data scripts', () => {
    for (const file of filesBelow(distRoot)) {
      const extension = extname(file);
      if (extension === '.html') {
        const html = readFileSync(file, 'utf8');
        expect(html, file).not.toMatch(/\sstyle\s*=/iu);
        expect(html, file).not.toMatch(/<style\b/iu);
        for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/giu)) {
          const attributes = match[1];
          const source = attributes.match(/\ssrc="([^"]+)"/iu)?.[1];
          if (source !== undefined) {
            expect(source, file).toMatch(/^\/(?!\/)/u);
          } else {
            expect(attributes.trim(), file).toBe('type="application/ld+json"');
          }
        }
        for (const match of html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/giu)) {
          expect(match[1], file).toMatch(/^\/(?!\/)/u);
        }
        for (const match of html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/giu)) {
          expect(match[1], file).toSatisfy(
            (source: string) => /^\/(?!\/)/u.test(source) || source.startsWith('https://i.ytimg.com/'),
          );
        }
      }
      if (extension === '.css') {
        const css = readFileSync(file, 'utf8');
        for (const match of css.matchAll(/url\((['"]?)(.*?)\1\)/giu)) {
          expect(match[2], file).toMatch(/^\/(?!\/)/u);
        }
      }
    }
  });
});

describe('Task 12 plan contract', () => {
  const rules = parseHeadersFile(readFileSync(headersPath, 'utf8'));
  const general = headerMap(rules.find(({ pattern }) => pattern === '/*')?.headers ?? []);
  const policy = general.get('Content-Security-Policy') ?? '';

  it('keeps the plan CSP directives on every page', () => {
    for (const directive of [
      "default-src 'self'",
      'frame-src https://www.youtube-nocookie.com',
      "img-src 'self' https://i.ytimg.com data:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ]) {
      expect(policy.split(';').map((part) => part.trim()), directive).toContain(directive);
    }
    const scriptSources = cspMap(policy).get('script-src');
    expect(scriptSources).toBeDefined();
    expect(scriptSources?.has("'unsafe-inline'")).toBe(false);
    expect(scriptSources?.has("'unsafe-eval'")).toBe(false);
  });

  it('keeps the plan security headers on every page', () => {
    expect(general.get('X-Content-Type-Options')).toBe('nosniff');
    expect(general.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(general.get('Permissions-Policy')?.length ?? 0).toBeGreaterThan(0);
    expect(general.get('Strict-Transport-Security')?.length ?? 0).toBeGreaterThan(0);
  });

  it('never sends X-Robots-Tag from production headers and keeps robots and sitemap open', () => {
    for (const rule of rules) {
      for (const [name] of rule.headers) {
        expect(name.toLowerCase(), rule.pattern).not.toBe('x-robots-tag');
      }
    }
    const robots = readFileSync(join(distRoot, 'robots.txt'), 'utf8').replace(/\r\n?/gu, '\n');
    expect(robots.split('\n')).toContain('Allow: /');
    expect(robots.split('\n')).not.toContain('Disallow: /');
    expect(readFileSync(join(distRoot, 'sitemap-index.xml'), 'utf8')).toContain('<sitemapindex');
  });
});
