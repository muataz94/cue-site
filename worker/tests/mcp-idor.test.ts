import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { createSkill } from '../src/db';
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
