import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const root = new URL('../src/', import.meta.url);
const sources = (): [string, string][] => readdirSync(root, { recursive: true })
  .filter((name) => String(name).endsWith('.ts'))
  .map((name) => [String(name).replaceAll('\\', '/'), readFileSync(new URL(String(name), root), 'utf8')]);
const configs = (): [string, string][] => ['wrangler.cp.jsonc', 'wrangler.ai.jsonc']
  .map((name) => [name, readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')]);

it('confines incoming bearer authentication to MCP and never sends credentials from another module', () => {
  for (const [name, source] of sources()) {
    if (name !== 'mcp.ts' && name !== 'tokens.ts') expect(source, name).not.toMatch(/\bauthorization\b|\bbearer\b/i);
  }
});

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
  // 13l: the only two GitHub requests, built from encoded repo parts (the match stops at the first closing parenthesis).
  'https://api.github.com/repos/${encodeURIComponent(parts.owner',
  // 13l validation-only literal: checked with parseGithubRepoUrl, never fetched.
  'https://github.com/${login}/${name}',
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
    // 13l (B21): only cue-cp may carry the Workers AI binding, and wrangler-config.test.ts pins its exact shape.
    const banned = name === 'wrangler.cp.jsonc'
      ? /"(?:vars|secrets|routes|route|kv_namespaces|r2_buckets|services)"\s*:/
      : /"(?:vars|secrets|routes|route|kv_namespaces|r2_buckets|services|ai)"\s*:/;
    expect(text, name).not.toMatch(banned);
    expect(text, name).toContain('"preview_urls": false');
  }
});

it('bans a bare fetch( call outside cp.ts and ai.ts (re-audit N4)', () => {
  for (const [name, source] of sources()) {
    if (name === 'cp.ts' || name === 'ai.ts') continue;
    expect(source, name).not.toMatch(/(?<![\w.])fetch\(/);
  }
});

it('keeps the GitHub client unauthenticated, manual-redirect and bare-fetch free (13l threat 5)', () => {
  const source = readFileSync(new URL('github.ts', root), 'utf8');
  expect(source).toContain("redirect: 'manual'");
  expect(source).toContain("'User-Agent': 'cue-cp'");
  expect(source).toContain("'X-GitHub-Api-Version': '2022-11-28'");
  expect(source).not.toMatch(/auth|token|bearer|cookie/i);
  expect(source).not.toMatch(/(?<![\w.])fetch\(/);
  expect(source.match(/https:\/\/api\.github\.com\//g)?.length ?? 0).toBeGreaterThan(0);
});

it('calls Workers AI once, with no tools, from ai-draft.ts only (13l threat 7)', () => {
  const draft = readFileSync(new URL('ai-draft.ts', root), 'utf8');
  expect(draft).toContain('max_tokens: 600');
  expect(draft).toContain('messages:');
  expect(draft).not.toMatch(/\b(?:tools|functions|tool_choice|stream)\b/);
  expect(draft.match(/\.run\(/g)).toHaveLength(1);
  for (const [name, source] of sources()) {
    if (name !== 'ai-draft.ts') expect(source, name).not.toMatch(/\.run\(\s*AI_MODEL|\bai\.run\(/);
  }
});

it('lets skill-facts.ts update only facts columns of skills, guarded by rev, and never insert or change a status (13m P16)', () => {
  const source = readFileSync(new URL('skill-facts.ts', root), 'utf8');
  expect(source).not.toMatch(/INSERT INTO skills|DELETE FROM skills/);
  // PR #33 L-7 (B62): the only status literal allowed is the stale SELECT's exported-status filter, exactly once.
  const filter = "stale: 'SELECT id, rev, repo_owner, repo_name, repo_id, stars, forks, pushed_at, archived, is_fork FROM skills WHERE status IN (\\'approved\\', \\'published\\') AND ";
  expect(source.split(filter)).toHaveLength(2);
  expect(source.replace(filter, '')).not.toMatch(/\\?'(?:draft|pending_review|approved|published|rejected|hidden)\\?'/);
  // PR #33 L-5: drop every parenthesised group (innermost first) so a subquery WHERE cannot end the SET list early.
  const statements = [...source.matchAll(/'(UPDATE skills SET (?:[^'\\]|\\.)*)'/g)].map((match) => match[1] ?? '');
  expect(statements.length).toBeGreaterThan(0);
  for (const statement of statements) {
    let flat = statement;
    while (/\([^()]*\)/.test(flat)) flat = flat.replace(/\([^()]*\)/g, '');
    const outer = /^UPDATE skills SET (.*) WHERE id = \? AND rev = \?/.exec(flat);
    expect(outer, statement).not.toBeNull();
    for (const column of (outer?.[1] ?? '').split(',').map((part) => part.split('=')[0]?.trim())) {
      expect(['rev', 'updated_at', 'stars', 'forks', 'pushed_at', 'archived', 'is_fork', 'repo_id', 'facts_status', 'facts_fetched_at'], column).toContain(column);
    }
  }
});

it('lets only skill-import.ts write skills rows outside db.ts, with a fixed pending_review status', () => {
  const source = readFileSync(new URL('skill-import.ts', root), 'utf8');
  expect(source).toMatch(/INSERT INTO skills/);
  expect(source).toMatch(/pending_review/);
  // No other status literal, escaped or not; the column name published_rev is not a status.
  expect(source).not.toMatch(/\\?'(?:draft|approved|published|rejected|hidden)\\?'/);
});

it('names the ASSETS binding only in cp.ts and env.ts (13o P5)', () => {
  const users = sources().filter(([, source]) => /\bASSETS\b/.test(source)).map(([name]) => name).sort();
  expect(users).toEqual(['cp.ts', 'env.ts']);
});
