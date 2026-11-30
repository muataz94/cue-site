import { beforeAll, expect, it, vi } from 'vitest';
import { githubOk } from '../../tests/fixtures/cp/github-fake';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { parseGithubRepoUrl } from '../../src/lib/cp/validate';
import { importSkill } from '../src/skill-import';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const hostile = [
  'http://github.com/owner/repo',
  'https://github.com.evil/owner/repo',
  'https://github.com.evil.example/owner/repo',
  'https://evil.example/github.com/owner/repo',
  'https://user@github.com/owner/repo',
  'https://user:pw@github.com/owner/repo',
  'https://github.com@evil.example/owner/repo',
  'https://github.com/%2e%2e/repo',
  'https://github.com/owner/%2E%2E',
  'https://github.com/owner/%2e',
  'https://gist.github.com/owner/0123456789abcdef',
  'https://raw.githubusercontent.com/owner/repo/main/README.md',
  'https://127.0.0.1/owner/repo',
  'https://[::1]/owner/repo',
  'https://github.com/owner/.',
  'https://github.com/owner/..',
  'https://github.com/owner',
  'https://github.com/',
  'https://github.com/owner/repo/issues/1',
  'https://github.com/owner/repo?x=1',
  'https://github.com/owner/repo#frag',
  'https://github.com/-owner/repo',
  `https://github.com/${'a'.repeat(40)}/repo`,
  'https://github.com/owner/repo name',
  'https://github.com/owner/repo\n',
  'javascript:alert(1)',
  'ftp://github.com/owner/repo',
  '//github.com/owner/repo',
  'github.com/owner/repo',
  '',
  '   ',
];

it('pins the .git rule: the code is lazy with the i flag, so .../r.git gives r (B19)', () => {
  expect(parseGithubRepoUrl('https://github.com/o/r.git')).toEqual({ owner: 'o', repo: 'r' });
  expect(parseGithubRepoUrl('https://github.com/o/r.git/')).toEqual({ owner: 'o', repo: 'r' });
  expect(parseGithubRepoUrl('https://github.com/o/r')).toEqual({ owner: 'o', repo: 'r' });
  expect(parseGithubRepoUrl('https://github.com/o/r/tree/main/some/path')).toEqual({ owner: 'o', repo: 'r' });
  expect(parseGithubRepoUrl('https://GitHub.com/O/R')).toEqual({ owner: 'O', repo: 'R' });
  expect(parseGithubRepoUrl('https://github.com/o/a.b_c-d')).toEqual({ owner: 'o', repo: 'a.b_c-d' });
});

it('rejects every hostile URL in the parser', () => {
  for (const url of hostile) expect(parseGithubRepoUrl(url), url).toBeNull();
  for (const value of [null, undefined, 7, {}, []]) expect(parseGithubRepoUrl(value)).toBeNull();
});

it('rejects every hostile URL before any fetch: the fake fetch records zero calls', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const { fetchFn, calls } = githubOk();
  const deps = { db: opened.db, fetchFn, ai: undefined, clock: () => 1_800_000_000_000, random: (n: number) => new Uint8Array(n).fill(1), settings: { aiDrafting: 'off' as const } };
  for (const url of [...hostile, null, undefined, 42, {}, ['https://github.com/owner/repo']]) {
    expect(await importSkill(deps, url), String(url)).toEqual({ ok: false, code: 'validation_failed', reason: 'invalid' });
  }
  expect(calls).toHaveLength(0);
  expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM skills').first<{ count: number }>())?.count).toBe(0);
  opened.close();
});

it('accepts a clean URL and fetches only api.github.com URLs built from its parts', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  const { fetchFn, calls } = githubOk();
  const deps = { db: opened.db, fetchFn, ai: undefined, clock: () => 1_800_000_000_000, random: (n: number) => new Uint8Array(n).fill(2), settings: { aiDrafting: 'off' as const } };
  const result = await importSkill(deps, 'https://github.com/owner/repo.git');
  expect(result.ok).toBe(true);
  expect(calls.map((call) => call.url)).toEqual(['https://api.github.com/repos/owner/repo', 'https://api.github.com/repos/owner/repo/readme']);
  opened.close();
});
