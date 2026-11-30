import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const root = new URL('../src/', import.meta.url);
const sources = (): [string, string][] => readdirSync(root, { recursive: true })
  .filter((name) => String(name).endsWith('.ts'))
  .map((name) => [String(name).replaceAll('\\', '/'), readFileSync(new URL(String(name), root), 'utf8')]);
const configs = (): [string, string][] => ['wrangler.cp.jsonc', 'wrangler.ai.jsonc']
  .map((name) => [name, readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')]);

it('keeps Worker production files ASCII, LF and credential free', () => {
  for (const [name, source] of sources()) {
    expect(source).not.toContain('\r');
    expect(source).not.toMatch(/[^\x00-\x7f]/);
    expect(source).not.toMatch(/console\.|GITHUB_TOKEN|github_pat_|ghp_|Bearer /);
    expect(source).not.toMatch(/most (?:used|copied)/i);
    if (!['cp.ts', 'ai.ts', 'db.ts', 'clock.ts'].includes(name)) {
      expect(source).not.toMatch(/Date\.now|new Date\(|crypto\.getRandomValues/);
    }
  }
});

// The only https URLs the Worker source may contain: certs, two raw files, the release API, and validation-only literals.
const ALLOWED_URLS = [
  'https://${domain}/cdn-cgi/access/certs',
  'https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag',
  'https://raw.githubusercontent.com/muataz94/cue-site/main/data/items.json',
  'https://raw.githubusercontent.com/muataz94/cue-site/main/data/cp/site.json',
  'https://${team}',
  'https://www.youtube.com/watch?v=${id}',
  'https://i.ytimg.com/vi/${id}/hqdefault.jpg',
];

it('allows only the known https URLs in Worker source (fetch-URL allowlist)', () => {
  for (const [name, source] of sources()) {
    for (const match of source.matchAll(/https:\/\/[^'"`\s)]*/g)) {
      expect(ALLOWED_URLS, `${name}: ${match[0]}`).toContain(match[0]);
    }
  }
});

it('bans credential, header and token names in Worker source and configs', () => {
  const banned = /Authorization|GITHUB_TOKEN|\bPAT\b|\b[A-Z][A-Z_]*_TOKEN\b|\bTOKEN\b|\bBearer\b/;
  for (const [name, text] of [...sources(), ...configs()]) expect(text, name).not.toMatch(banned);
});

it('keeps Worker configs free of vars, secrets, routes and preview URLs', () => {
  for (const [name, text] of configs()) {
    expect(text, name).not.toMatch(/"(?:vars|secrets|routes|route|kv_namespaces|r2_buckets|services|ai)"\s*:/);
    expect(text, name).toContain('"preview_urls": false');
  }
});

it('bans a bare fetch( call outside cp.ts and ai.ts (re-audit N4)', () => {
  for (const [name, source] of sources()) {
    if (name === 'cp.ts' || name === 'ai.ts') continue;
    expect(source, name).not.toMatch(/(?<![\w.])fetch\(/);
  }
});
