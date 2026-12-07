import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createSkill, createTemplate, putMedia } from '../src/db';
import { isoNow } from '../src/clock';
import { newId } from '../src/ids';
import { handleMcp } from '../src/mcp';
import { createToken } from '../src/tokens';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
let opened: ReturnType<typeof openTestD1>;
let now: number;
let seed: number;
const clock = () => now;
const random = (length: number) => new Uint8Array(length).fill(++seed);
const fetchFn: typeof fetch = async () => { throw new Error('network disabled'); };
let a: { id: string; secret: string };
let b: { id: string; secret: string };
beforeEach(async () => {
  opened = openTestD1(); applyMigrations(opened.db);
  now = 1_800_000_000_000; seed = 0;
  const make = async (tool: string) => {
    const result = await createToken(opened.db, clock, random, { tool, label: 'Client', scope: 'draft' });
    if (!result.ok) throw new Error('create failed');
    return { id: result.value.token.id, secret: result.value.secret };
  };
  a = await make('codex'); b = await make('opencode');
});
afterEach(() => opened.close());
async function call(token: string, name: string, args: unknown) {
  const response = await handleMcp(new Request('https://cue-ai.example.workers.dev/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }), { db: opened.db, clock, random, fetchFn });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toHaveProperty('result.content.0.text');
  return { ...body.result, value: JSON.parse(body.result.content[0].text) };
}
async function skill(repo: string, author = `token:${a.id}`, live = false) {
  const id = newId('sk', now, random);
  const created = await createSkill(opened.db, {
    id, repoOwner: 'owner', repoName: repo, displayName: 'Skill', descriptionEn: 'English text',
    descriptionAr: 'Arabic text', category: 'other', factsStatus: 'ok',
  }, author, isoNow(now));
  if (!created.ok) throw new Error('skill failed');
  if (live) await opened.db.prepare("UPDATE skills SET status = 'approved' WHERE id = ?").bind(id).run();
  return id;
}

it('makes another token private skill indistinguishable from a missing id, including proposal targets', async () => {
  const id = await skill('private');
  const own = await call(a.secret, 'get_item', { kind: 'skill', id });
  expect(own.value).toMatchObject({ id, status: 'draft', needsCheck: [] });
  for (const key of ['createdBy', 'createdAt', 'updatedAt', 'deletedAt', 'repoId', 'factsStatus', 'factsFetchedAt', 'publishedRev']) expect(own.value).not.toHaveProperty(key);
  const denied = await call(b.secret, 'get_item', { kind: 'skill', id });
  const absent = await call(b.secret, 'get_item', { kind: 'skill', id: newId('sk', now, random) });
  expect(denied).toEqual(absent);
  expect(denied).toMatchObject({ isError: true, value: { error: 'not_found' } });
  expect((await call(b.secret, 'list_items', { kind: 'skill', status: 'mine' })).value.items).toEqual([]);
  expect(await call(b.secret, 'propose_update', { kind: 'skill', id, base_rev: 1, fields: { displayName: 'Other' } })).toMatchObject({ isError: true, value: { error: 'not_found' } });
  expect((await call(b.secret, 'propose_delete', { kind: 'skill', id, reason: 'Reason' })).value).toEqual({ error: 'not_found' });
});

it('lists and withdraws only own pending proposals, with the same not_found for foreign or decided ids', async () => {
  const created = await call(a.secret, 'propose_create', { kind: 'template', fields: { slug: 'sample', kind: 'curated', category: 'other' } });
  const id = created.value.proposal.id;
  expect(created.value.proposal.status).toBe('pending');
  expect((await call(a.secret, 'list_my_proposals', { status: 'pending' })).value.items).toHaveLength(1);
  expect((await call(b.secret, 'list_my_proposals', {})).value.items).toEqual([]);
  const denied = await call(b.secret, 'withdraw_proposal', { id });
  expect(denied).toEqual(await call(b.secret, 'withdraw_proposal', { id: 'pr_missing' }));
  expect(denied).toMatchObject({ isError: true, value: { error: 'not_found' } });
  expect((await call(a.secret, 'withdraw_proposal', { id })).value.proposal.status).toBe('withdrawn');
  expect((await call(a.secret, 'withdraw_proposal', { id })).value).toEqual({ error: 'not_found' });
  expect((await call(a.secret, 'list_my_proposals', { status: 'pending' })).value.items).toEqual([]);
  expect((await call(a.secret, 'list_my_proposals', { status: 'withdrawn' })).value.items).toHaveLength(1);
});

it('pages own items by 50 without leaking private rows, and excludes soft-deleted items', async () => {
  const ids = [];
  for (let index = 0; index < 51; index += 1) ids.push(await skill(`repo-${index}`));
  await skill('foreign', `token:${b.id}`);
  const first = (await call(a.secret, 'list_items', { kind: 'skill', status: 'mine' })).value;
  expect(first.items).toHaveLength(50);
  expect(typeof first.nextCursor).toBe('string');
  const second = (await call(a.secret, 'list_items', { kind: 'skill', status: 'mine', cursor: first.nextCursor })).value;
  expect(second.items).toHaveLength(1);
  expect(second.nextCursor).toBeNull();
  expect(new Set([...first.items, ...second.items].map((row: { id: string }) => row.id))).toEqual(new Set(ids));
  const id = ids[0];
  await opened.db.prepare('UPDATE skills SET deleted_at = ? WHERE id = ?').bind(isoNow(now), id ?? null).run();
  expect((await call(a.secret, 'get_item', { kind: 'skill', id })).value).toEqual({ error: 'not_found' });
});

it('exposes live public rows to both tokens while withholding other drafts and private metadata', async () => {
  const liveId = await skill('live', 'owner', true);
  await skill('private', 'owner');
  const read = (await call(b.secret, 'get_item', { kind: 'skill', id: liveId })).value;
  expect(read).toMatchObject({ id: liveId, repoOwner: 'owner', repoName: 'live', rev: 1 });
  expect(read).not.toHaveProperty('status');
  expect(read).not.toHaveProperty('createdBy');
  const list = (await call(b.secret, 'list_items', { kind: 'skill', status: 'live' })).value;
  expect(list.items).toEqual([read]);
  expect(list.nextCursor).toBeNull();
});

it.each(['skill', 'template'] as const)('lists own %s items in a bounded number of queries with a fixed page size (PR #35 M-2)', async (kind) => {
  const prefix = kind === 'skill' ? 'sk' : 'tp';
  const total = kind === 'skill' ? 60 : 45;
  const mine: string[] = [];
  let n = 0;
  const make = async (author: string) => {
    n += 1;
    const id = `${prefix}_${String(n).padStart(26, '0')}`;
    const created = kind === 'skill'
      ? await createSkill(opened.db, { id, repoOwner: 'owner', repoName: `mine-${n}`, displayName: 'Skill', category: 'other', factsStatus: 'ok' }, author, isoNow(now))
      : await createTemplate(opened.db, { id, slug: `mine-${n}`, kind: 'curated', category: 'other', nameEn: 'Name' }, author, isoNow(now));
    if (!created.ok) throw new Error('seed failed');
    return id;
  };
  for (let index = 0; index < total; index += 1) {
    mine.push(await make(`token:${a.id}`));
    if (index < 10) await make(index % 2 === 0 ? `token:${b.id}` : 'owner');
  }
  const withMedia = mine[3] ?? '';
  if (kind === 'template') {
    const media = await putMedia(opened.db, { sha256: 'a'.repeat(64), mime: 'image/png', bytes: 3, width: 1, height: 1, data: new Uint8Array([1, 2, 3]) }, isoNow(now));
    if (!media.ok) throw new Error('media failed');
    await opened.db.prepare("INSERT INTO template_media(template_id, slot, sha256) VALUES(?, 'desktop', ?)").bind(withMedia, 'a'.repeat(64)).run();
  }
  const sizes: number[] = [];
  const seen: string[] = [];
  const listed: Record<string, unknown>[] = [];
  let cursor: string | null = null;
  do {
    const spy = vi.spyOn(opened.db, 'prepare');
    const page: { items: Record<string, unknown>[]; nextCursor: string | null } = (await call(a.secret, 'list_items', { kind, status: 'mine', ...(cursor === null ? {} : { cursor }) })).value;
    expect(spy.mock.calls.length).toBeLessThan(50);
    spy.mockRestore();
    sizes.push(page.items.length);
    for (const item of page.items) {
      for (const key of ['id', 'rev', 'status', 'needsCheck']) expect(item).toHaveProperty(key);
      seen.push(String(item.id));
      listed.push(item);
    }
    cursor = page.nextCursor;
  } while (cursor !== null && sizes.length < 5);
  expect(sizes).toEqual(kind === 'skill' ? [50, 10] : [40, 5]);
  expect(seen).toEqual([...mine].sort());
  for (const id of [mine[0], withMedia]) {
    expect(listed.find((item) => item.id === id)).toEqual((await call(a.secret, 'get_item', { kind, id })).value);
  }
});

const listSql = /WHERE deleted_at IS NULL ORDER BY updated_at DESC/;
async function measure<T>(fn: () => Promise<T>) {
  const spy = vi.spyOn(opened.db, 'prepare');
  try {
    const value = await fn();
    return { value, count: spy.mock.calls.length, sql: spy.mock.calls.map((call) => String(call[0])) };
  } finally { spy.mockRestore(); }
}

it.each(['skill', 'template'] as const)('lists own %s items with a query count independent of table size (PR #35 N-1)', async (kind) => {
  const prefix = kind === 'skill' ? 'sk' : 'tp';
  const make = async (n: number, author: string) => {
    const id = `${prefix}_${String(n).padStart(26, '0')}`;
    const created = kind === 'skill'
      ? await createSkill(opened.db, { id, repoOwner: 'owner', repoName: `size-${n}`, displayName: 'Skill', category: 'other', factsStatus: 'ok' }, author, isoNow(now))
      : await createTemplate(opened.db, { id, slug: `size-${n}`, kind: 'curated', category: 'other', nameEn: 'Name' }, author, isoNow(now));
    if (!created.ok) throw new Error('seed failed');
    return id;
  };
  const mine = [await make(1, `token:${a.id}`), await make(2, `token:${a.id}`), await make(3, `token:${a.id}`)];
  if (kind === 'template') {
    const media = await putMedia(opened.db, { sha256: 'b'.repeat(64), mime: 'image/png', bytes: 3, width: 1, height: 1, data: new Uint8Array([1, 2, 3]) }, isoNow(now));
    if (!media.ok) throw new Error('media failed');
    await opened.db.prepare("INSERT INTO template_media(template_id, slot, sha256) VALUES(?, 'desktop', ?)").bind(mine[1] ?? '', 'b'.repeat(64)).run();
  }
  const list = () => call(a.secret, 'list_items', { kind, status: 'mine' });
  const small = await measure(list);
  for (let n = 1000; n < 1300; n += 1) await make(n, 'owner');
  const large = await measure(list);
  expect(large.count).toBe(small.count);
  expect(small.count).toBeLessThan(8);
  for (const sql of [...small.sql, ...large.sql]) expect(sql).not.toMatch(listSql);
  expect(large.value.value).toEqual(small.value.value);
  expect(small.value.value.items.map((item: { id: string }) => item.id)).toEqual(mine);
  for (const item of small.value.value.items) expect(item).toEqual((await call(a.secret, 'get_item', { kind, id: item.id })).value);
});

it('reads page media only for the 40 templates on the page, in one query (PR #35 N-1)', async () => {
  for (let n = 1; n <= 41; n += 1) {
    const created = await createTemplate(opened.db, { id: `tp_${String(n).padStart(26, '0')}`, slug: `page-${n}`, kind: 'curated', category: 'other', nameEn: 'Name' }, `token:${a.id}`, isoNow(now));
    if (!created.ok) throw new Error('seed failed');
  }
  const real = opened.db.prepare.bind(opened.db);
  const mediaBinds: unknown[][] = [];
  const spy = vi.spyOn(opened.db, 'prepare').mockImplementation((sql: string) => {
    const statement = real(sql);
    if (!/FROM template_media .*json_each/.test(sql)) return statement;
    const bind = statement.bind.bind(statement);
    statement.bind = (...values) => { mediaBinds.push(values); return bind(...values); };
    return statement;
  });
  try {
    const page = (await call(a.secret, 'list_items', { kind: 'template', status: 'mine' })).value;
    expect(page.items).toHaveLength(40);
    expect(page.nextCursor).toBe(`tp_${String(40).padStart(26, '0')}`);
  } finally { spy.mockRestore(); }
  expect(mediaBinds).toHaveLength(1);
  expect(JSON.parse(String(mediaBinds[0]?.[0]))).toEqual(Array.from({ length: 40 }, (_, index) => `tp_${String(index + 1).padStart(26, '0')}`));
});
