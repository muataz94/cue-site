import { beforeAll, expect, it, vi } from 'vitest';
import { GOOD_DRAFT, README, README_URL, REPO_URL, aiFake, aiReply, githubOk, recorder, repoJson } from '../../tests/fixtures/cp/github-fake';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { getSkill } from '../src/db';
import { importSkill, retryPendingFacts, type ImportDeps } from '../src/skill-import';
import { newId } from '../src/ids';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const URL_OK = 'https://github.com/owner/repo';
type Opened = ReturnType<typeof openTestD1>;
let counter = 0;

function setup(extra: Partial<ImportDeps> = {}, now = 1_800_000_000_000) {
  const opened: Opened = openTestD1();
  applyMigrations(opened.db);
  const github = githubOk();
  const deps: ImportDeps = {
    db: opened.db,
    fetchFn: github.fetchFn,
    ai: undefined,
    clock: () => now,
    random: (n) => new Uint8Array(n).fill((counter += 1) % 250),
    settings: { aiDrafting: 'off' },
    ...extra,
  };
  return { opened, deps, github };
}
const row = async (opened: Opened, id: string) => {
  const result = await getSkill(opened.db, id);
  if (!result.ok) throw new Error('missing row');
  return result.value;
};

it('accepts a validated token author and refuses any other author before GitHub work (13n B38)', async () => {
  const { opened, deps, github } = setup();
  try {
    const actor = 'token:tk_' + newId('sk', deps.clock(), deps.random).slice(3);
    deps.createdBy = actor;
    const result = await importSkill(deps, URL_OK);
    expect(result.ok && result.skill.createdBy).toBe(actor);
    const count = github.calls.length;
    for (const invalid of ['system', 'token:bad', 'token:sk_' + newId('sk', deps.clock(), deps.random).slice(3)]) {
      deps.createdBy = invalid;
      expect(await importSkill(deps, 'https://github.com/owner/another')).toMatchObject({ ok: false, code: 'validation_failed', reason: 'invalid' });
      expect(github.calls).toHaveLength(count);
    }
  } finally { opened.close(); }
});

it('creates a pending_review row owned by the owner, with facts, never approved or published', async () => {
  const { opened, deps } = setup();
  const result = await importSkill(deps, URL_OK);
  expect(result.ok && result.status).toBe(201);
  if (!result.ok) return;
  const skill = await row(opened, result.skill.id);
  expect(skill).toMatchObject({
    status: 'pending_review', createdBy: 'owner', rev: 1, repoId: 4242, repoOwner: 'owner', repoName: 'repo', displayName: 'repo',
    licenseSpdx: 'MIT', stars: 12, forks: 3, pushedAt: '2026-11-01T12:30:00Z', archived: false, isFork: false,
    homepageUrl: 'https://example.com/docs', installCommand: 'npx skills add owner/repo', factsStatus: 'ok',
    factsFetchedAt: '2027-01-15T08:00:00Z', language: 'en_ar', placeSkillsPage: true, placeHome: false, pinned: false,
  });
  expect(skill.id).toMatch(/^sk_[0-9A-HJKMNP-TV-Z]{26}$/u);
  expect(result.warnings).toEqual([]);
  opened.close();
});

it('marks every drafted or empty field for review with the db.ts names, and keeps warnings out of needs_check', async () => {
  const { opened, deps } = setup();
  const result = await importSkill(deps, URL_OK);
  if (!result.ok) throw new Error('import failed');
  expect([...result.skill.needsCheck].sort()).toEqual(['category', 'description_ar', 'description_en', 'install_command', 'tags']);
  // A later PATCH re-validates needs_check; a stored warning code would make it fail.
  expect(result.skill.needsCheck.every((name) => ['description_en', 'description_ar', 'category', 'tags', 'install_command'].includes(name))).toBe(true);
  opened.close();
});

it('derives the archived, fork and no_license warnings from the repository facts', async () => {
  const cases: [string, Record<string, unknown>, string[]][] = [
    ['archived', { archived: true }, ['archived']],
    ['fork', { fork: true }, ['fork']],
    ['no licence', { license: null }, ['no_license']],
    ['NOASSERTION licence', { license: { spdx_id: 'NOASSERTION' } }, ['no_license']],
    ['a licence outside the known list', { license: { spdx_id: 'WTFPL' } }, ['no_license']],
    ['all three', { archived: true, fork: true, license: null }, ['archived', 'fork', 'no_license']],
  ];
  for (const [name, over, warnings] of cases) {
    const { opened, deps } = setup({ fetchFn: githubOk({ repo: repoJson(over) }).fetchFn });
    const result = await importSkill(deps, URL_OK);
    expect(result.ok && result.warnings, name).toEqual(warnings);
    if (result.ok) {
      expect(result.skill.archived, name).toBe(over.archived === true);
      expect(result.skill.isFork, name).toBe(over.fork === true);
      expect(result.skill.licenseSpdx === null, name).toBe(warnings.includes('no_license'));
    }
    opened.close();
  }
});

it('answers a duplicate repository, in any letter case, with url taken and no second row', async () => {
  const { opened, deps } = setup();
  expect((await importSkill(deps, URL_OK)).ok).toBe(true);
  expect(await importSkill(deps, 'https://github.com/OWNER/Repo')).toEqual({ ok: false, code: 'validation_failed', reason: 'taken' });
  expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM skills').first<{ count: number }>())?.count).toBe(1);
  opened.close();
});

it('answers a missing or private repository with url not_found and writes nothing', async () => {
  const { opened, deps } = setup({ fetchFn: recorder(() => new Response('', { status: 404 })).fetchFn });
  expect(await importSkill(deps, URL_OK)).toEqual({ ok: false, code: 'validation_failed', reason: 'not_found' });
  expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM skills').first<{ count: number }>())?.count).toBe(0);
  opened.close();
});

it('creates the row as rate_limited and answers 202 when GitHub answers 403 or 429', async () => {
  for (const status of [403, 429]) {
    const { opened, deps } = setup({ fetchFn: recorder(() => new Response('', { status })).fetchFn });
    const result = await importSkill(deps, URL_OK);
    expect(result.ok && result.status, String(status)).toBe(202);
    if (!result.ok) continue;
    // Facts were not fetched yet, so no warning can be known (audit L5).
    expect(result.warnings, String(status)).toEqual([]);
    const skill = await row(opened, result.skill.id);
    expect(skill).toMatchObject({ status: 'pending_review', factsStatus: 'rate_limited', factsFetchedAt: null, repoId: null, displayName: 'repo', category: 'other', licenseSpdx: null });
    expect(skill.needsCheck.length).toBeGreaterThan(0);
    opened.close();
  }
});

it('answers upstream_unavailable for a network failure, a bad body, an oversized body and a bad redirect, and writes nothing', async () => {
  const handlers: Record<string, () => Response> = {
    down: () => { throw new TypeError('down'); },
    server: () => new Response('', { status: 500 }),
    notObject: () => Response.json([1, 2]),
    badRepoId: () => Response.json(repoJson({ id: 'x' })),
    redirect: () => new Response('', { status: 301, headers: { Location: 'https://evil.example/' } }),
  };
  for (const [name, handler] of Object.entries(handlers)) {
    const { opened, deps } = setup({ fetchFn: recorder(handler).fetchFn });
    expect(await importSkill(deps, URL_OK), name).toEqual({ ok: false, code: 'upstream_unavailable' });
    expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM skills').first<{ count: number }>())?.count, name).toBe(0);
    opened.close();
  }
});

it('stores a homepage only when it is a valid https URL, and never fetches it', async () => {
  for (const [homepage, expected] of [['https://example.com/docs', 'https://example.com/docs'], ['http://example.com', null], ['javascript:alert(1)', null], ['', null], [null, null], ['https://user:pw@example.com/', null]] as const) {
    const github = githubOk({ repo: repoJson({ homepage }) });
    const { opened, deps } = setup({ fetchFn: github.fetchFn });
    const result = await importSkill(deps, URL_OK);
    expect(result.ok && result.skill.homepageUrl, String(homepage)).toBe(expected);
    expect(github.calls.every((call) => call.url.startsWith('https://api.github.com/repos/owner/repo')), String(homepage)).toBe(true);
    opened.close();
  }
});

it('extracts the install command from the README and never runs it', async () => {
  const none = githubOk({ readme: '# Repo\n\nRun npx skills add owner/repo in your shell.\n' });
  const { opened, deps } = setup({ fetchFn: none.fetchFn });
  const result = await importSkill(deps, URL_OK);
  expect(result.ok && result.skill.installCommand).toBeNull();
  opened.close();
});

it('imports without a README when the repository has none', async () => {
  const github = recorder((url) => (url === REPO_URL ? Response.json(repoJson()) : new Response('', { status: 404 })));
  const { opened, deps } = setup({ fetchFn: github.fetchFn });
  const result = await importSkill(deps, URL_OK);
  expect(result.ok && result.skill.installCommand).toBeNull();
  expect(result.ok && result.status).toBe(201);
  opened.close();
});

it('uses the canonical owner and name from the response after a rename redirect', async () => {
  const github = recorder((url) => {
    if (url === REPO_URL) return new Response('', { status: 301, headers: { Location: 'https://api.github.com/repositories/4242' } });
    if (url === 'https://api.github.com/repositories/4242') return Response.json(repoJson({ name: 'renamed', owner: { login: 'neworg' } }));
    return new Response(README);
  });
  const { opened, deps } = setup({ fetchFn: github.fetchFn });
  const result = await importSkill(deps, URL_OK);
  expect(result.ok && [result.skill.repoOwner, result.skill.repoName]).toEqual(['neworg', 'renamed']);
  opened.close();
});

it('makes exactly one AI call when drafting is on and fills only the four drafted fields', async () => {
  const { ai, calls } = aiFake(aiReply(GOOD_DRAFT));
  const { opened, deps } = setup({ ai, settings: { aiDrafting: 'workers_ai' } });
  const result = await importSkill(deps, URL_OK);
  expect(calls).toHaveLength(1);
  expect(Object.keys(calls[0]?.input as object).sort()).toEqual(['max_tokens', 'messages']);
  expect(result.ok && result.skill).toMatchObject({
    descriptionEn: GOOD_DRAFT.descriptionEn, descriptionAr: GOOD_DRAFT.descriptionAr, category: 'agents', tags: ['claude', 'agents'],
    status: 'pending_review',
  });
  opened.close();
});

it('makes zero AI calls and leaves the fields empty when drafting is off', async () => {
  const { ai, calls } = aiFake(aiReply(GOOD_DRAFT));
  const { opened, deps } = setup({ ai, settings: { aiDrafting: 'off' } });
  const result = await importSkill(deps, URL_OK);
  expect(calls).toHaveLength(0);
  expect(result.ok && result.skill).toMatchObject({ descriptionEn: null, descriptionAr: null, category: 'other', tags: [], status: 'pending_review' });
  opened.close();
});

it('keeps the fields empty and the status pending_review for every kind of bad AI output', async () => {
  const replies: unknown[] = [
    aiReply({ status: 'approved' }), aiReply({ ...GOOD_DRAFT, status: 'approved' }), aiReply({ ...GOOD_DRAFT, descriptionEn: 'See https://evil.example' }),
    { response: 'not json' }, aiReply({ ...GOOD_DRAFT, descriptionEn: 'x'.repeat(281) }), aiReply({ ...GOOD_DRAFT, category: 'nope' }), null,
  ];
  for (const reply of replies) {
    const { ai, calls } = aiFake(reply);
    const { opened, deps } = setup({ ai, settings: { aiDrafting: 'workers_ai' } });
    const result = await importSkill(deps, URL_OK);
    expect(calls).toHaveLength(1);
    expect(result.ok && result.skill, JSON.stringify(reply)).toMatchObject({ descriptionEn: null, descriptionAr: null, category: 'other', tags: [], status: 'pending_review' });
    opened.close();
  }
});

it('skips Workers AI when a tool supplies its own draft (13n)', async () => {
  const { ai, calls } = aiFake(aiReply({ ...GOOD_DRAFT, category: 'writing' }));
  const { opened, deps } = setup({ ai, settings: { aiDrafting: 'workers_ai' } });
  const result = await importSkill(deps, URL_OK, { ...GOOD_DRAFT, category: 'data' });
  expect(calls).toHaveLength(0);
  expect(result.ok && result.skill.category).toBe('data');
  opened.close();
});

it('validates a tool-supplied draft like an AI draft and leaves the fields empty when it fails (audit L6)', async () => {
  const drafts = [
    { ...GOOD_DRAFT, descriptionEn: 'See https://evil.example' },
    { ...GOOD_DRAFT, descriptionAr: 'www.evil.example' },
    { ...GOOD_DRAFT, category: 'nope' },
    { ...GOOD_DRAFT, tags: ['Bad Tag'] },
    { ...GOOD_DRAFT, descriptionEn: 'x'.repeat(281) },
  ];
  for (const draft of drafts) {
    const { ai, calls } = aiFake(aiReply(GOOD_DRAFT));
    const { opened, deps } = setup({ ai, settings: { aiDrafting: 'workers_ai' } });
    const result = await importSkill(deps, URL_OK, draft);
    expect(calls).toHaveLength(0);
    expect(result.ok && result.skill, JSON.stringify(draft)).toMatchObject({ descriptionEn: null, descriptionAr: null, category: 'other', tags: [], status: 'pending_review' });
    opened.close();
  }
});

it('sends no auth header and only the two GitHub URLs, never the README or AI text elsewhere', async () => {
  const { ai } = aiFake(aiReply(GOOD_DRAFT));
  const github = githubOk();
  const { opened, deps } = setup({ ai, fetchFn: github.fetchFn, settings: { aiDrafting: 'workers_ai' } });
  await importSkill(deps, URL_OK);
  expect(github.calls.map((call) => call.url)).toEqual([REPO_URL, README_URL]);
  for (const call of github.calls) {
    expect([...new Headers(call.init?.headers).keys()].sort()).toEqual(['accept', 'user-agent', 'x-github-api-version']);
  }
  opened.close();
});

it('never writes anywhere but the skills and github_cache tables', async () => {
  const { opened, deps } = setup();
  await importSkill(deps, URL_OK);
  expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM audit_log').first<{ count: number }>())?.count).toBe(0);
  expect((await opened.db.prepare('SELECT COUNT(*) AS count FROM github_cache').first<{ count: number }>())?.count).toBe(2);
  opened.close();
});

// ---- cron retry ----

async function seedPending(opened: Opened, id: string, name: string, status: 'pending' | 'rate_limited' | 'ok' | 'not_found', createdAt: string) {
  await opened.db.prepare("INSERT INTO skills(id, status, rev, created_by, needs_check, created_at, updated_at, repo_owner, repo_name, display_name, category, tags, facts_status) VALUES(?, 'pending_review', 1, 'owner', '[]', ?, ?, 'owner', ?, ?, 'other', '[]', ?)")
    .bind(id, createdAt, createdAt, name, name, status).run();
}
const SK = (letter: string): string => `sk_${letter.repeat(26)}`;

it('retries exactly one pending or rate_limited skill per run, the oldest first', async () => {
  const { opened, deps } = setup({ settings: { aiDrafting: 'off' } });
  await seedPending(opened, SK('B'), 'repo', 'rate_limited', '2026-11-02T00:00:00Z');
  await seedPending(opened, SK('A'), 'second', 'pending', '2026-11-01T00:00:00Z');
  await seedPending(opened, SK('C'), 'third', 'ok', '2026-10-01T00:00:00Z');
  const github = recorder((url) => (url.endsWith('/readme') ? new Response(README) : Response.json(repoJson({ name: 'second' }))));
  const retried = await retryPendingFacts({ ...deps, fetchFn: github.fetchFn });
  expect(retried).toEqual({ retried: 1, id: SK('A') });
  expect(github.calls.map((call) => call.url)).toEqual(['https://api.github.com/repos/owner/second', 'https://api.github.com/repos/owner/second/readme']);
  expect(await row(opened, SK('A'))).toMatchObject({ factsStatus: 'ok', repoId: 4242, licenseSpdx: 'MIT', stars: 12, rev: 2 });
  expect(await row(opened, SK('B'))).toMatchObject({ factsStatus: 'rate_limited', rev: 1 });
  expect(await row(opened, SK('C'))).toMatchObject({ factsStatus: 'ok', rev: 1 });
  const again = await retryPendingFacts({ ...deps, fetchFn: github.fetchFn });
  expect(again.id).toBe(SK('B'));
  opened.close();
});

it('retries nothing and calls nothing when no skill needs facts', async () => {
  const { opened, deps } = setup();
  await seedPending(opened, SK('A'), 'repo', 'ok', '2026-11-01T00:00:00Z');
  const github = githubOk();
  expect(await retryPendingFacts({ ...deps, fetchFn: github.fetchFn })).toEqual({ retried: 0, id: null });
  expect(github.calls).toHaveLength(0);
  opened.close();
});

it('keeps owner-edited fields on retry, fills empty ones, and marks a vanished repository not_found', async () => {
  const { opened, deps } = setup({ settings: { aiDrafting: 'off' } });
  await seedPending(opened, SK('A'), 'repo', 'pending', '2026-11-01T00:00:00Z');
  await opened.db.prepare("UPDATE skills SET display_name = 'My own name', description_en = 'Mine', needs_check = '[\"description_ar\"]' WHERE id = ?").bind(SK('A')).run();
  expect((await retryPendingFacts(deps)).retried).toBe(1);
  expect(await row(opened, SK('A'))).toMatchObject({ displayName: 'My own name', descriptionEn: 'Mine', factsStatus: 'ok', installCommand: 'npx skills add owner/repo' });

  await seedPending(opened, SK('B'), 'gone', 'rate_limited', '2026-11-03T00:00:00Z');
  const gone = recorder(() => new Response('', { status: 404 }));
  expect((await retryPendingFacts({ ...deps, fetchFn: gone.fetchFn })).id).toBe(SK('B'));
  expect(await row(opened, SK('B'))).toMatchObject({ factsStatus: 'not_found' });
  opened.close();
});

it('leaves a skill rate_limited when GitHub is still limiting, and unchanged when GitHub is down', async () => {
  const { opened, deps } = setup();
  await seedPending(opened, SK('A'), 'repo', 'rate_limited', '2026-11-01T00:00:00Z');
  const limited = recorder(() => new Response('', { status: 429 }));
  await retryPendingFacts({ ...deps, fetchFn: limited.fetchFn });
  expect(await row(opened, SK('A'))).toMatchObject({ factsStatus: 'rate_limited', rev: 1 });
  const down = recorder(() => { throw new TypeError('down'); });
  await retryPendingFacts({ ...deps, fetchFn: down.fetchFn });
  expect(await row(opened, SK('A'))).toMatchObject({ factsStatus: 'rate_limited', rev: 1 });
  opened.close();
});

it('moves a failed retry to the back of the queue, so the next run retries a newer skill (audit M1)', async () => {
  const failures: Record<string, () => Response> = {
    limited: () => new Response('', { status: 429 }),
    forbidden: () => new Response('', { status: 403 }),
    down: () => { throw new TypeError('down'); },
    badFacts: () => Response.json(repoJson({ id: 'x' })),
  };
  for (const [name, fail] of Object.entries(failures)) {
    const { opened, deps } = setup({ settings: { aiDrafting: 'off' } });
    await seedPending(opened, SK('A'), 'stuck', 'rate_limited', '2026-11-01T00:00:00Z');
    await seedPending(opened, SK('B'), 'repo', 'pending', '2026-11-02T00:00:00Z');
    const github = recorder((url) => {
      if (url.startsWith('https://api.github.com/repos/owner/stuck')) return fail();
      return url.endsWith('/readme') ? new Response(README) : Response.json(repoJson());
    });
    const run = () => retryPendingFacts({ ...deps, fetchFn: github.fetchFn });
    expect((await run()).id, name).toBe(SK('A'));
    expect(await row(opened, SK('A')), name).toMatchObject({ factsStatus: 'rate_limited', rev: 1, repoId: null });
    expect((await run()).id, name).toBe(SK('B'));
    expect(await row(opened, SK('B')), name).toMatchObject({ factsStatus: 'ok', rev: 2 });
    expect((await run()).id, name).toBe(SK('A'));
    opened.close();
  }
});

it('moves a retry that hits another row\'s repository id to the back of the queue (audit M1)', async () => {
  const { opened, deps } = setup({ settings: { aiDrafting: 'off' } });
  await seedPending(opened, SK('C'), 'owned', 'ok', '2026-10-01T00:00:00Z');
  await opened.db.prepare('UPDATE skills SET repo_id = 4242 WHERE id = ?').bind(SK('C')).run();
  await seedPending(opened, SK('A'), 'renamed', 'rate_limited', '2026-11-01T00:00:00Z');
  await seedPending(opened, SK('B'), 'other', 'pending', '2026-11-02T00:00:00Z');
  const github = recorder((url) => {
    if (url.endsWith('/readme')) return new Response(README);
    return Response.json(url.includes('/owner/renamed') ? repoJson({ id: 4242, name: 'renamed' }) : repoJson({ id: 7, name: 'other' }));
  });
  const run = () => retryPendingFacts({ ...deps, fetchFn: github.fetchFn });
  expect((await run()).id).toBe(SK('A'));
  expect(await row(opened, SK('A'))).toMatchObject({ factsStatus: 'rate_limited', rev: 1, repoId: null });
  expect((await run()).id).toBe(SK('B'));
  expect(await row(opened, SK('B'))).toMatchObject({ factsStatus: 'ok', repoId: 7, rev: 2 });
  opened.close();
});
