import { beforeAll, expect, it, vi } from 'vitest';
import { README, recorder, repoJson } from '../../tests/fixtures/cp/github-fake';
import { ENV, NOW } from '../../tests/helpers/access-jwt';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createAccessKeyCache } from '../src/access-certs';
import { isoNow } from '../src/clock';
import { createCpApp } from '../src/cp';
import { refreshStaleSkill } from '../src/skill-facts';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const NOW_MS = NOW * 1000;
const at = (hoursAgo: number): string => isoNow(NOW_MS - hoursAgo * 3_600_000);
const SK = (letter: string): string => `sk_${letter.repeat(26)}`;
const repoUrl = (name: string): string => `https://api.github.com/repos/owner/${name}`;
type Opened = ReturnType<typeof openTestD1>;

// Owner fields hold sentinel values; no refresh outcome may change any of them.
const OWNER_FIELDS = 'display_name, description_en, description_ar, category, tags, license_spdx, homepage_url, install_command, place_skills_page, place_home, language, pinned, sort_order, status, published_rev, needs_check, created_at, repo_owner, repo_name';

type Seed = { status?: string; facts?: string; fetchedAt?: string | null; deleted?: boolean; stars?: number | null; forks?: number | null; pushedAt?: string | null; archived?: number; isFork?: number; repoId?: number | null };
async function seed(opened: Opened, id: string, name: string, over: Seed = {}): Promise<void> {
  await opened.db.prepare(
    "INSERT INTO skills(id, status, rev, published_rev, created_by, needs_check, created_at, updated_at, deleted_at, repo_id, repo_owner, repo_name, display_name, description_en, description_ar, category, tags, license_spdx, stars, forks, pushed_at, archived, is_fork, homepage_url, install_command, facts_status, facts_fetched_at, place_skills_page, place_home, language, pinned, sort_order) VALUES(?, ?, 3, 3, 'owner', '[\"tags\"]', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', ?, ?, 'owner', ?, 'SENTINEL name', 'SENTINEL en', 'SENTINEL ar', 'sentinel', '[\"sentinel\"]', 'Apache-2.0', ?, ?, ?, ?, ?, 'https://sentinel.example/', 'npx sentinel', ?, ?, 1, 1, 'en_ar', 1, 77)",
  ).bind(
    id, over.status ?? 'published', over.deleted ? '2026-01-02T00:00:00Z' : null, over.repoId === undefined ? null : over.repoId, name,
    over.stars === undefined ? 12 : over.stars, over.forks === undefined ? 3 : over.forks, over.pushedAt === undefined ? '2026-11-01T12:30:00Z' : over.pushedAt,
    over.archived ?? 0, over.isFork ?? 0, over.facts ?? 'ok', over.fetchedAt === undefined ? at(48) : over.fetchedAt,
  ).run();
}
const owner = async (opened: Opened, id: string) => opened.db.prepare(`SELECT ${OWNER_FIELDS} FROM skills WHERE id = ?`).bind(id).first();
const facts = async (opened: Opened, id: string) =>
  opened.db.prepare('SELECT rev, stars, forks, pushed_at, archived, is_fork, repo_id, facts_status, facts_fetched_at, updated_at FROM skills WHERE id = ?').bind(id).first<Record<string, unknown>>();
const runs = async (opened: Opened) =>
  (await opened.db.prepare("SELECT source, status, found, added, updated, error_code FROM sync_runs WHERE source = 'skill_facts' ORDER BY id").all<Record<string, unknown>>()).results;

function open() {
  const opened = openTestD1();
  applyMigrations(opened.db);
  return opened;
}
const refresh = (opened: Opened, fetchFn: typeof fetch) => refreshStaleSkill({ db: opened.db, fetchFn, clock: () => NOW_MS });
const okRepo = (name: string, over: Record<string, unknown> = {}) => recorder((url) => (url === repoUrl(name) ? Response.json(repoJson({ name, ...over })) : new Response('', { status: 404 })));

it('refreshes at most one stale ok skill per run: never-fetched first, then the oldest, then by id', async () => {
  const opened = open();
  await seed(opened, SK('D'), 'fresh', { fetchedAt: at(2) });
  await seed(opened, SK('E'), 'pending', { facts: 'pending', fetchedAt: null });
  await seed(opened, SK('F'), 'deleted', { deleted: true, fetchedAt: null });
  await seed(opened, SK('G'), 'gone', { facts: 'not_found', fetchedAt: at(100) });
  await seed(opened, SK('C'), 'older', { fetchedAt: at(72) });
  await seed(opened, SK('B'), 'tie-b', { fetchedAt: at(30) });
  await seed(opened, SK('A'), 'tie-a', { fetchedAt: at(30) });
  await seed(opened, SK('H'), 'never', { fetchedAt: null });
  const order: string[] = [];
  for (let run = 0; run < 5; run += 1) {
    const github = recorder(() => new Response('', { status: 500 }));
    const result = await refresh(opened, github.fetchFn);
    expect(github.calls.length).toBeLessThanOrEqual(1);
    if (result.id !== null) order.push(result.id);
  }
  expect(order).toEqual([SK('H'), SK('C'), SK('A'), SK('B')]);
  opened.close();
});

it('sends exactly one unauthenticated request with the cached ETag and never reads the README', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo');
  await opened.db.prepare("INSERT INTO github_cache(key, etag, body, http_status, fetched_at) VALUES('repo:owner/repo', '\"etag-1\"', ?, 200, '2026-11-01T00:00:00Z')").bind(JSON.stringify(repoJson())).run();
  const github = okRepo('repo');
  await refresh(opened, github.fetchFn);
  expect(github.calls.map((call) => call.url)).toEqual([repoUrl('repo')]);
  const headers = new Headers(github.calls[0]?.init?.headers);
  expect(headers.get('If-None-Match')).toBe('"etag-1"');
  expect(headers.has('Authorization')).toBe(false);
  expect(github.calls.some((call) => call.url.endsWith('/readme'))).toBe(false);
  opened.close();
});

it('stamps only facts_fetched_at on 403, 429, 5xx, a timeout and bad JSON, so the next run picks another row', async () => {
  const failures: Record<string, () => Response> = {
    forbidden: () => new Response('', { status: 403 }),
    limited: () => new Response('', { status: 429 }),
    server: () => new Response('', { status: 502 }),
    timeout: () => { throw new DOMException('The operation was aborted.', 'AbortError'); },
    badJson: () => new Response('{not json', { status: 200 }),
  };
  for (const [name, fail] of Object.entries(failures)) {
    const opened = open();
    await seed(opened, SK('A'), 'stuck', { fetchedAt: at(72) });
    await seed(opened, SK('B'), 'other', { fetchedAt: at(48) });
    const ownerBefore = await owner(opened, SK('A'));
    const factsBefore = await facts(opened, SK('A'));
    const first = await refresh(opened, recorder(fail).fetchFn);
    expect(first.id, name).toBe(SK('A'));
    expect(await owner(opened, SK('A')), name).toEqual(ownerBefore);
    expect(await facts(opened, SK('A')), name).toEqual({ ...factsBefore, facts_fetched_at: isoNow(NOW_MS) });
    expect((await refresh(opened, recorder(fail).fetchFn)).id, name).toBe(SK('B'));
    expect((await runs(opened)).map((entry) => entry.status), name).toEqual(['error', 'error']);
    opened.close();
  }
});

it('treats a 304 as no change: rev and facts stay, only the stamp moves', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo');
  await opened.db.prepare("INSERT INTO github_cache(key, etag, body, http_status, fetched_at) VALUES('repo:owner/repo', '\"e\"', ?, 200, '2026-11-01T00:00:00Z')").bind(JSON.stringify(repoJson())).run();
  const before = await facts(opened, SK('A'));
  const result = await refresh(opened, recorder(() => new Response(null, { status: 304 })).fetchFn);
  expect(result.outcome).toBe('no_change');
  expect(await facts(opened, SK('A'))).toEqual({ ...before, facts_fetched_at: isoNow(NOW_MS) });
  opened.close();
});

it('marks a vanished repository not_found, stamps it and hides nothing', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'gone');
  const ownerBefore = await owner(opened, SK('A'));
  const before = await facts(opened, SK('A'));
  await refresh(opened, recorder(() => new Response('', { status: 404 })).fetchFn);
  expect(await facts(opened, SK('A'))).toEqual({ ...before, facts_status: 'not_found', facts_fetched_at: isoNow(NOW_MS) });
  expect(await owner(opened, SK('A'))).toEqual(ownerBefore);
  expect(await runs(opened)).toEqual([{ source: 'skill_facts', status: 'error', found: 1, added: 0, updated: 0, error_code: 'not_found' }]);
  opened.close();
});

it('stamps only when the facts moved less than the churn thresholds', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { stars: 50, forks: 3, pushedAt: '2026-11-01T12:30:00Z' });
  const before = await facts(opened, SK('A'));
  const result = await refresh(opened, okRepo('repo', { stargazers_count: 59, forks_count: 12, pushed_at: '2026-11-07T12:30:00Z' }).fetchFn);
  expect(result.outcome).toBe('no_change');
  expect(await facts(opened, SK('A'))).toEqual({ ...before, facts_fetched_at: isoNow(NOW_MS) });
  expect(await runs(opened)).toEqual([{ source: 'skill_facts', status: 'no_change', found: 1, added: 0, updated: 0, error_code: null }]);
  opened.close();
});

it.each([
  ['archived flips', {}, { archived: true }],
  ['fork flips', {}, { fork: true }],
  ['stars move by max(10, 10%)', { stars: 50 }, { stargazers_count: 60 }],
  ['stars move by 10% above 100', { stars: 1000 }, { stargazers_count: 1100 }],
  ['forks move from null', { forks: null }, { forks_count: 1 }],
  ['stars move from 0', { stars: 0 }, { stargazers_count: 1 }],
  ['pushedAt moves by 7 days', {}, { pushed_at: '2026-11-08T12:30:00Z' }],
] as const)('writes the facts and bumps rev once when %s, leaving owner fields alone', async (_name, seeded, upstream) => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { stars: 12, ...seeded });
  const ownerBefore = await owner(opened, SK('A'));
  const result = await refresh(opened, okRepo('repo', upstream).fetchFn);
  expect(result.outcome).toBe('ok');
  const after = await facts(opened, SK('A'));
  const json = repoJson(upstream);
  expect(after).toMatchObject({
    rev: 4, stars: json.stargazers_count, forks: json.forks_count, pushed_at: json.pushed_at,
    archived: json.archived === true ? 1 : 0, is_fork: json.fork === true ? 1 : 0, repo_id: 4242, facts_status: 'ok', facts_fetched_at: isoNow(NOW_MS), updated_at: isoNow(NOW_MS),
  });
  expect(await owner(opened, SK('A'))).toEqual(ownerBefore);
  expect(await runs(opened)).toEqual([{ source: 'skill_facts', status: 'ok', found: 1, added: 0, updated: 1, error_code: null }]);
  opened.close();
});

it('stays below the threshold for 1 star on a small repository', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { stars: 12 });
  expect((await refresh(opened, okRepo('repo', { stargazers_count: 13 }).fetchFn)).outcome).toBe('no_change');
  expect((await facts(opened, SK('A')))?.rev).toBe(3);
  opened.close();
});

it('keeps a repository id that another row owns', async () => {
  const opened = open();
  await seed(opened, SK('B'), 'owner-of-id', { repoId: 4242, fetchedAt: at(1) });
  await seed(opened, SK('A'), 'repo', { archived: 0 });
  await refresh(opened, okRepo('repo', { archived: true }).fetchFn);
  expect(await facts(opened, SK('A'))).toMatchObject({ archived: 1, repo_id: null, rev: 4 });
  opened.close();
});

it('does nothing and writes no run when no ok skill is stale', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'fresh', { fetchedAt: at(1) });
  const github = okRepo('fresh');
  expect(await refresh(opened, github.fetchFn)).toEqual({ refreshed: 0, id: null, outcome: 'none' });
  expect(github.calls).toHaveLength(0);
  expect(await runs(opened)).toEqual([]);
  opened.close();
});

it('runs after the 13l retry in the scheduled handler, one request each', async () => {
  const opened = open();
  await opened.db.prepare("INSERT INTO skills(id, status, rev, created_by, needs_check, created_at, updated_at, repo_owner, repo_name, display_name, category, tags, facts_status) VALUES(?, 'pending_review', 1, 'owner', '[]', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z', 'owner', 'pending', 'pending', 'other', '[]', 'rate_limited')")
    .bind(SK('P')).run();
  await seed(opened, SK('A'), 'stale', { archived: 0 });
  const upstream: string[] = [];
  const fetchFn: typeof fetch = async (input) => {
    const url = String(input);
    upstream.push(url);
    if (url.endsWith('/readme')) return new Response(README);
    if (url === repoUrl('pending')) return Response.json(repoJson({ id: 1, name: 'pending' }));
    if (url === repoUrl('stale')) return Response.json(repoJson({ id: 2, name: 'stale', archived: true }));
    return new Response('', { status: 404 });
  };
  const app = createCpApp({ env: { DB: opened.db, ...ENV }, fetchFn, clock: () => NOW_MS, random: (length) => new Uint8Array(length).fill(7), keyCache: createAccessKeyCache() });
  await app.scheduled();
  expect(upstream.filter((url) => url.startsWith('https://api.github.com/'))).toEqual([repoUrl('pending'), `${repoUrl('pending')}/readme`, repoUrl('stale')]);
  expect(await facts(opened, SK('A'))).toMatchObject({ archived: 1, rev: 4 });
  opened.close();
});

// ---- PR #33 audit patch (M-1, L-3, L-4, L-7) ----

it('R-M1a: stamps only and logs repo_changed when GitHub answers a different repository id', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { repoId: 111, fetchedAt: at(72) });
  await seed(opened, SK('B'), 'other', { fetchedAt: at(48) });
  const ownerBefore = await owner(opened, SK('A'));
  const before = await facts(opened, SK('A'));
  const result = await refresh(opened, okRepo('repo', { id: 999, stargazers_count: 1012, archived: true, fork: true, pushed_at: '2026-12-01T00:00:00Z' }).fetchFn);
  expect(result).toEqual({ refreshed: 1, id: SK('A'), outcome: 'error' });
  expect(await facts(opened, SK('A'))).toEqual({ ...before, facts_fetched_at: isoNow(NOW_MS) });
  expect(await owner(opened, SK('A'))).toEqual(ownerBefore);
  expect(await runs(opened)).toEqual([{ source: 'skill_facts', status: 'error', found: 1, added: 0, updated: 0, error_code: 'repo_changed' }]);
  expect((await refresh(opened, recorder(() => new Response('', { status: 500 })).fetchFn)).id).toBe(SK('B'));
  opened.close();
});

it('R-M1b: fills a null repo_id that no other row owns', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { repoId: null });
  await refresh(opened, okRepo('repo', { id: 999, archived: true }).fetchFn);
  expect(await facts(opened, SK('A'))).toMatchObject({ repo_id: 999, archived: 1, rev: 4 });
  opened.close();
});

it('R-M1c: writes the facts when the stored and returned repository ids are equal', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { repoId: 111 });
  expect((await refresh(opened, okRepo('repo', { id: 111, archived: true }).fetchFn)).outcome).toBe('ok');
  expect(await facts(opened, SK('A'))).toMatchObject({ repo_id: 111, archived: 1, rev: 4 });
  opened.close();
});

// Only the facts UPDATE fails; every other statement goes to the real test database.
function failingFactsDb(opened: Opened): Opened['db'] {
  const db = opened.db;
  const wrapped = {
    prepare: (sql: string) => (sql.startsWith('UPDATE skills SET rev = rev + 1')
      ? { bind: () => ({ run: () => { throw new Error('D1 write failed'); } }) }
      : db.prepare(sql)),
    batch: (statements: Parameters<typeof db.batch>[0]) => db.batch(statements),
  };
  return wrapped as unknown as Opened['db'];
}

it('R-L3a: stamps the row and logs write_failed when the facts write throws, so the queue moves on', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { fetchedAt: at(72) });
  await seed(opened, SK('B'), 'other', { fetchedAt: at(48) });
  const before = await facts(opened, SK('A'));
  const run = refreshStaleSkill({ db: failingFactsDb(opened), fetchFn: okRepo('repo', { archived: true }).fetchFn, clock: () => NOW_MS });
  await expect(run).resolves.toEqual({ refreshed: 1, id: SK('A'), outcome: 'error' });
  expect(await facts(opened, SK('A'))).toEqual({ ...before, facts_fetched_at: isoNow(NOW_MS) });
  expect(await runs(opened)).toEqual([{ source: 'skill_facts', status: 'error', found: 1, added: 0, updated: 0, error_code: 'write_failed' }]);
  expect((await refresh(opened, recorder(() => new Response('', { status: 500 })).fetchFn)).id).toBe(SK('B'));
  opened.close();
});

it('R-L3b: treats a pushed_at outside the column format as a bad payload, and keeps valid dates', async () => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { fetchedAt: at(72) });
  const before = await facts(opened, SK('A'));
  await expect(refresh(opened, okRepo('repo', { archived: true, pushed_at: '2026-19-40T00:00:00Z' }).fetchFn)).resolves.toEqual({ refreshed: 1, id: SK('A'), outcome: 'error' });
  expect(await facts(opened, SK('A'))).toEqual({ ...before, facts_fetched_at: isoNow(NOW_MS) });
  expect(await runs(opened)).toEqual([{ source: 'skill_facts', status: 'error', found: 1, added: 0, updated: 0, error_code: 'bad_json' }]);
  opened.close();
  const good = open();
  await seed(good, SK('A'), 'repo');
  expect((await refresh(good, okRepo('repo', { pushed_at: '2026-01-31T23:59:59Z' }).fetchFn)).outcome).toBe('ok');
  expect(await facts(good, SK('A'))).toMatchObject({ pushed_at: '2026-01-31T23:59:59Z', rev: 4 });
  good.close();
});

it.each([
  ['a 200 above the churn threshold', () => Response.json(repoJson({ name: 'repo', archived: true }))],
  ['a 200 below the churn threshold', () => Response.json(repoJson({ name: 'repo' }))],
  ['a 304', () => new Response(null, { status: 304 })],
  ['a 404', () => new Response('', { status: 404 })],
] as const)('R-L4: logs rev_conflict and keeps the owner edit made during %s', async (_name, respond) => {
  const opened = open();
  await seed(opened, SK('A'), 'repo', { fetchedAt: at(72) });
  await opened.db.prepare("INSERT INTO github_cache(key, etag, body, http_status, fetched_at) VALUES('repo:owner/repo', '\"e\"', ?, 200, '2026-11-01T00:00:00Z')").bind(JSON.stringify(repoJson())).run();
  const github = recorder(async () => {
    await opened.db.prepare("UPDATE skills SET rev = rev + 1, display_name = 'Owner edit' WHERE id = ?").bind(SK('A')).run();
    return respond();
  });
  const result = await refresh(opened, github.fetchFn);
  expect(result).toEqual({ refreshed: 1, id: SK('A'), outcome: 'error' });
  expect(await opened.db.prepare('SELECT display_name, rev, archived, facts_status, facts_fetched_at FROM skills WHERE id = ?').bind(SK('A')).first())
    .toEqual({ display_name: 'Owner edit', rev: 4, archived: 0, facts_status: 'ok', facts_fetched_at: at(72) });
  expect(await runs(opened)).toEqual([{ source: 'skill_facts', status: 'error', found: 1, added: 0, updated: 0, error_code: 'rev_conflict' }]);
  opened.close();
});

it('R-L7: refreshes only skills whose status is exported (approved, published)', async () => {
  const opened = open();
  for (const [letter, status] of [['C', 'draft'], ['D', 'pending_review'], ['E', 'rejected'], ['F', 'hidden']] as const) {
    await seed(opened, SK(letter), `skip-${status}`, { status, fetchedAt: null });
  }
  await seed(opened, SK('A'), 'approved-one', { status: 'approved', fetchedAt: at(30) });
  await seed(opened, SK('B'), 'published-one', { status: 'published', fetchedAt: at(60) });
  const first = recorder(() => new Response('', { status: 500 }));
  expect((await refresh(opened, first.fetchFn)).id).toBe(SK('B'));
  expect(first.calls.map((call) => call.url)).toEqual([repoUrl('published-one')]);
  expect((await refresh(opened, recorder(() => new Response('', { status: 500 })).fetchFn)).id).toBe(SK('A'));
  const none = recorder(() => new Response('', { status: 500 }));
  expect(await refresh(opened, none.fetchFn)).toEqual({ refreshed: 0, id: null, outcome: 'none' });
  expect(none.calls).toHaveLength(0);
  expect((await runs(opened)).length).toBe(2);
  opened.close();
});