import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';
import { createSkill, createTemplate, deleteSkill, updateSkill, updateTemplate } from '../src/db';
import { isoNow } from '../src/clock';
import { newId } from '../src/ids';
import { handleMcp } from '../src/mcp';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
let ctx: Awaited<ReturnType<typeof openCpApp>>;
let secret: string;
let tokenId: string;
let seed: number;
const now = 1_800_000_000_000;
const random = (length: number) => new Uint8Array(length).fill(++seed);
beforeEach(async () => {
  ctx = await openCpApp(); ctx.setNow(now); seed = 100;
  const created = await ctx.app.fetch(ctx.ownerRequest('POST', '/api/admin/tokens', { tool: 'codex', label: 'Client', scope: 'draft' }));
  expect(created.status).toBe(201);
  const body = await created.json(); secret = body.secret; tokenId = body.token.id;
});
afterEach(() => ctx.close());
type Kind = 'skill' | 'template';
async function mcp(name: string, args: unknown) {
  const response = await handleMcp(new Request('https://cue-ai.example.workers.dev/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  }), { db: ctx.db, clock: () => now, random, fetchFn: async () => { throw new Error('network disabled'); } });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toHaveProperty('result.content.0.text');
  expect(body.result.isError).not.toBe(true);
  return JSON.parse(body.result.content[0].text);
}
const createFields = (kind: Kind) => kind === 'skill'
  ? { repoOwner: 'owner', repoName: 'proposed', displayName: 'PROPOSAL_TEXT_SENTINEL' }
  : { slug: 'proposed', kind: 'curated', category: 'other', nameEn: 'PROPOSAL_TEXT_SENTINEL' };
const propose = async (kind: Kind) => (await mcp('propose_create', { kind, fields: createFields(kind) })).proposal;
const decide = (id: string, action = 'approve', body: unknown = {}) => ctx.app.fetch(ctx.ownerRequest('POST', `/api/admin/proposals/${id}/${action}`, body));
const table = (kind: Kind) => kind === 'skill' ? 'skills' : 'templates';
const snapshot = async (kind: Kind) => JSON.stringify((await ctx.db.prepare(`SELECT * FROM ${table(kind)} ORDER BY id`).all()).results);
async function entity(kind: Kind, extra: Record<string, unknown> = {}) {
  const id = newId(kind === 'skill' ? 'sk' : 'tp', now, random);
  const source = kind === 'skill' ? {
    id, repoOwner: 'owner', repoName: 'existing', displayName: 'Before', descriptionEn: 'English text', descriptionAr: 'Arabic text',
    category: 'other', licenseSpdx: 'MIT', factsStatus: 'ok', ...extra,
  } : { id, slug: 'existing', kind: 'curated', category: 'other', nameEn: 'Before', ...extra };
  const result = kind === 'skill' ? await createSkill(ctx.db, source, `token:${tokenId}`, isoNow(now)) : await createTemplate(ctx.db, source, `token:${tokenId}`, isoNow(now));
  expect(result.ok).toBe(true);
  return id;
}

it('guards proposal decisions with owner JWT, CSRF, strict keys and the note cap', async () => {
  const proposal = await propose('template');
  const path = `/api/admin/proposals/${proposal.id}/approve`;
  const noJwt = ctx.ownerRequest('POST', path, {}); noJwt.headers.delete('Cf-Access-Jwt-Assertion');
  expect((await ctx.app.fetch(noJwt)).status).toBe(401);
  const noCsrf = ctx.ownerRequest('POST', path, {}); noCsrf.headers.delete('X-Cue-CSRF');
  expect((await ctx.app.fetch(noCsrf)).status).toBe(403);
  for (const body of [{ extra: true }, { note: 'x'.repeat(501) }, { note: 1 }]) expect((await decide(proposal.id, 'approve', body)).status).toBe(400);
  expect((await ctx.db.prepare('SELECT status FROM proposals').first<{ status: string }>())?.status).toBe('pending');
});

it.each<Kind>(['skill', 'template'])('approves a %s create once as a token-owned draft, with safe note-length audit (A1)', async (kind) => {
  const proposal = await propose(kind);
  const note = 'NOTE_SENTINEL https://example.com/NOTE';
  const response = await decide(proposal.id, 'approve', { note });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.item).toMatchObject({ status: 'draft', rev: 1, createdBy: `token:${tokenId}` });
  if (kind === 'skill') expect(body.item).toMatchObject({ repoOwner: 'owner', repoName: 'proposed', repoId: null, factsStatus: 'pending' });
  expect((await ctx.db.prepare(`SELECT COUNT(*) AS n FROM ${table(kind)}`).first<{ n: number }>())?.n).toBe(1);
  const audit = await ctx.db.prepare("SELECT actor, detail FROM audit_log WHERE action = 'proposal_approve'").first<{ actor: string; detail: string }>();
  expect(audit?.actor).toBe('owner');
  expect(JSON.parse(audit?.detail ?? '{}')).toEqual({ id: proposal.id, kind, action: 'create', target_id: body.item.id, noteLength: note.length });
  expect(audit?.detail).not.toMatch(/NOTE_SENTINEL|PROPOSAL_TEXT_SENTINEL|https:/);
  const count = await ctx.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first();
  expect((await decide(proposal.id)).status).toBe(409);
  expect(await ctx.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).toEqual(count);
});

it('claims concurrent approvals once', async () => {
  const proposal = await propose('template');
  const responses = await Promise.all([decide(proposal.id), decide(proposal.id)]);
  expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
  expect((await ctx.db.prepare('SELECT COUNT(*) AS n FROM templates').first<{ n: number }>())?.n).toBe(1);
  expect((await ctx.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'proposal_approve'").first<{ n: number }>())?.n).toBe(1);
});

it.each<Kind>(['skill', 'template'])('reviews changed fields only and applies a %s update without approval promotion', async (kind) => {
  const id = await entity(kind);
  const key = kind === 'skill' ? 'displayName' : 'nameEn';
  const proposal = (await mcp('propose_update', { kind, id, base_rev: 1, fields: { [key]: 'Changed', category: 'other' } })).proposal;
  const review = await (await ctx.app.fetch(ctx.ownerRequest('GET', '/api/admin/review'))).json();
  expect(review).toHaveProperty('entities'); expect(review).toHaveProperty('changedSinceApproval');
  expect(review.proposals.find((row: { id: string }) => row.id === proposal.id).diff).toEqual([{ field: key, current: 'Before', proposed: 'Changed' }]);
  const response = await decide(proposal.id);
  expect(response.status).toBe(200);
  expect((await response.json()).item).toMatchObject({ [key]: 'Changed', rev: 2, status: 'draft' });
});

it('keeps existing approval when applying an owner edit, while create approvals remain drafts', async () => {
  const id = await entity('skill');
  await ctx.db.prepare("UPDATE skills SET status = 'approved' WHERE id = ?").bind(id).run();
  const proposal = (await mcp('propose_update', { kind: 'skill', id, base_rev: 1, fields: { displayName: 'Changed' } })).proposal;
  const response = await decide(proposal.id);
  expect(response.status).toBe(200);
  expect((await response.json()).item).toMatchObject({ status: 'approved', rev: 2 });
});

it.each<Kind>(['skill', 'template'])('marks a stale %s proposal conflict and preserves every entity byte', async (kind) => {
  const id = await entity(kind);
  const key = kind === 'skill' ? 'displayName' : 'nameEn';
  const proposal = (await mcp('propose_update', { kind, id, base_rev: 1, fields: { [key]: 'Changed' } })).proposal;
  const updated = kind === 'skill' ? await updateSkill(ctx.db, id, 1, { [key]: 'Owner edit' }, isoNow(now)) : await updateTemplate(ctx.db, id, 1, { [key]: 'Owner edit' }, isoNow(now));
  expect(updated.ok).toBe(true);
  const before = await snapshot(kind);
  const review = await (await ctx.app.fetch(ctx.ownerRequest('GET', '/api/admin/review'))).json();
  expect(review.proposals.find((row: { id: string }) => row.id === proposal.id).diff).toEqual([{ field: key, current: 'Owner edit', proposed: 'Changed' }]);
  const response = await decide(proposal.id);
  expect(response.status).toBe(409);
  expect(await response.json()).toHaveProperty('error.current_rev', 2);
  expect((await ctx.db.prepare('SELECT status FROM proposals WHERE id = ?').bind(proposal.id).first<{ status: string }>())?.status).toBe('conflict');
  expect(await snapshot(kind)).toBe(before);
});

it.each<Kind>(['skill', 'template'])('applies only a soft delete for an approved %s delete proposal', async (kind) => {
  const id = await entity(kind);
  const proposal = (await mcp('propose_delete', { kind, id, reason: 'REASON_SENTINEL' })).proposal;
  expect((await decide(proposal.id)).status).toBe(200);
  expect(await ctx.db.prepare(`SELECT deleted_at, rev FROM ${table(kind)} WHERE id = ?`).bind(id).first()).toMatchObject({ deleted_at: isoNow(now), rev: 2 });
});

it('rejects without an entity change, never stores note text, and cannot approve rejected or withdrawn proposals', async () => {
  const id = await entity('skill');
  const proposal = (await mcp('propose_update', { kind: 'skill', id, base_rev: 1, fields: { displayName: 'Changed' } })).proposal;
  const before = await snapshot('skill');
  expect((await decide(proposal.id, 'reject', { note: 'NOTE_SENTINEL' })).status).toBe(200);
  expect(await snapshot('skill')).toBe(before);
  expect((await ctx.db.prepare('SELECT status FROM proposals WHERE id = ?').bind(proposal.id).first<{ status: string }>())?.status).toBe('rejected');
  const audit = await ctx.db.prepare("SELECT detail FROM audit_log WHERE action = 'proposal_reject'").first<{ detail: string }>();
  expect(audit?.detail).not.toContain('NOTE_SENTINEL');
  expect(JSON.parse(audit?.detail ?? '{}')).toMatchObject({ noteLength: 13 });
  expect((await decide(proposal.id)).status).toBe(409);
  const withdrawn = await propose('template');
  await mcp('withdraw_proposal', { id: withdrawn.id });
  expect((await decide(withdrawn.id)).status).toBe(409);
});

it.each<Kind>(['skill', 'template'])('restores a %s create to pending when its identity is taken after proposal (A1)', async (kind) => {
  const proposal = await propose(kind);
  await entity(kind, kind === 'skill' ? { repoName: 'proposed' } : { slug: 'proposed' });
  const before = await snapshot(kind);
  expect((await decide(proposal.id)).status).toBe(409);
  expect(await snapshot(kind)).toBe(before);
  expect(await ctx.db.prepare('SELECT status, decided_at FROM proposals WHERE id = ?').bind(proposal.id).first()).toEqual({ status: 'pending', decided_at: null });
});

it('restores pending after an owner apply guard fails, with no entity change', async () => {
  const id = await entity('skill');
  await ctx.db.prepare("UPDATE skills SET status = 'approved' WHERE id = ?").bind(id).run();
  const proposal = (await mcp('propose_update', { kind: 'skill', id, base_rev: 1, fields: { descriptionEn: null } })).proposal;
  const before = await snapshot('skill');
  const response = await decide(proposal.id);
  expect(response.status).toBe(400);
  expect(await response.json()).toHaveProperty('error.code', 'validation_failed');
  expect(await snapshot('skill')).toBe(before);
  expect(await ctx.db.prepare('SELECT status, decided_at FROM proposals WHERE id = ?').bind(proposal.id).first()).toEqual({ status: 'pending', decided_at: null });
});

const reviewBody = async () => {
  const response = await ctx.app.fetch(ctx.ownerRequest('GET', '/api/admin/review'));
  expect(response.status).toBe(200);
  return response.json();
};
const padded = (prefix: string, index: number) => `${prefix}_${String(index).padStart(26, '0')}`;
const insertProposal = (index: number, kind: Kind, target: string | null, payload: string) => ctx.db.prepare(
  "INSERT INTO proposals(id, kind, target_id, action, base_rev, payload, reason, status, token_id, created_at) VALUES(?, ?, ?, ?, ?, ?, NULL, 'pending', ?, ?)",
).bind(padded('pr', index), kind, target, target === null ? 'create' : 'update', target === null ? null : 1, payload, tokenId, isoNow(now)).run();

it('loads review targets in bulk for 60 pending update proposals (PR #35 M-1)', async () => {
  for (let index = 1; index <= 30; index += 1) {
    const skillId = padded('sk', index);
    const templateId = padded('tp', index);
    expect((await createSkill(ctx.db, { id: skillId, repoOwner: 'owner', repoName: `bulk-${index}`, displayName: `Skill ${index}`, category: 'other', factsStatus: 'ok' }, 'owner', isoNow(now))).ok).toBe(true);
    expect((await createTemplate(ctx.db, { id: templateId, slug: `bulk-${index}`, kind: 'curated', category: 'other', nameEn: `Name ${index}` }, 'owner', isoNow(now))).ok).toBe(true);
    await insertProposal(index * 2, 'skill', skillId, '{"displayName":"X"}');
    await insertProposal(index * 2 + 1, 'template', templateId, '{"nameEn":"X"}');
  }
  const spy = vi.spyOn(ctx.db, 'prepare');
  const body = await reviewBody();
  const calls = spy.mock.calls.length;
  expect(body.proposals).toHaveLength(60);
  for (const proposal of body.proposals) {
    expect(proposal.diff).toHaveLength(1);
    expect(proposal.diff[0].proposed).toBe('X');
    expect(proposal.diff[0].current).toMatch(/^(Skill|Name) \d+$/);
  }
  expect(body.proposalsTruncated).toBe(false);
  expect(calls).toBeLessThan(15);
});

it('caps the review proposals at 200 and flags truncation (PR #35 M-1)', async () => {
  for (let index = 1; index <= 205; index += 1) await insertProposal(index, 'skill', null, '{"displayName":"X"}');
  const body = await reviewBody();
  expect(body.proposals).toHaveLength(200);
  expect(body.proposalsTruncated).toBe(true);
  expect(body.proposals[0].id).toBe(padded('pr', 1));
  expect(body.proposals[199].id).toBe(padded('pr', 200));
});

const revoke = async () => expect((await ctx.app.fetch(ctx.ownerRequest('POST', `/api/admin/tokens/${tokenId}/revoke`, {}))).status).toBe(200);
const approveAudits = async () => (await ctx.db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'proposal_approve'").first<{ n: number }>())?.n;

it('shows a proposal reason and token provenance in review, and tokenActive false after revoke (PR #35 L-1a)', async () => {
  const id = await entity('skill');
  const proposal = (await mcp('propose_delete', { kind: 'skill', id, reason: 'Duplicate entry' })).proposal;
  const find = async () => (await reviewBody()).proposals.find((row: { id: string }) => row.id === proposal.id);
  expect(await find()).toMatchObject({ reason: 'Duplicate entry', tokenId, tokenLabel: 'Client', tokenTool: 'codex', tokenActive: true });
  expect(Object.hasOwn(await find(), 'tokenExpiresAt')).toBe(true);
  await revoke();
  expect(await find()).toMatchObject({ reason: 'Duplicate entry', tokenId, tokenActive: false });
});

it.each<Kind>(['skill', 'template'])('refuses to approve a %s proposal from a revoked token but still rejects it (PR #35 L-1b, A2)', async (kind) => {
  const id = await entity(kind);
  const proposal = (await mcp('propose_update', { kind, id, base_rev: 1, fields: kind === 'skill' ? { displayName: 'After' } : { nameEn: 'After' } })).proposal;
  await revoke();
  const before = await snapshot(kind);
  const response = await decide(proposal.id);
  expect(response.status).toBe(409);
  expect((await response.json()).error.code).toBe('conflict');
  expect(await snapshot(kind)).toBe(before);
  expect((await ctx.db.prepare('SELECT status FROM proposals WHERE id = ?').bind(proposal.id).first<{ status: string }>())?.status).toBe('pending');
  expect(await approveAudits()).toBe(0);
  const rejected = await decide(proposal.id, 'reject');
  expect(rejected.status).toBe(200);
  expect((await ctx.db.prepare('SELECT status FROM proposals WHERE id = ?').bind(proposal.id).first<{ status: string }>())?.status).toBe('rejected');
});

it('still approves a proposal from a disabled, not revoked, token (PR #35 L-1c)', async () => {
  const id = await entity('skill');
  const proposal = (await mcp('propose_update', { kind: 'skill', id, base_rev: 1, fields: { displayName: 'After' } })).proposal;
  expect((await ctx.app.fetch(ctx.ownerRequest('PATCH', `/api/admin/tokens/${tokenId}`, { enabled: false }))).status).toBe(200);
  expect((await reviewBody()).proposals.find((row: { id: string }) => row.id === proposal.id)).toMatchObject({ tokenActive: false });
  expect((await decide(proposal.id)).status).toBe(200);
  expect(await approveAudits()).toBe(1);
});

const listSql = /WHERE deleted_at IS NULL ORDER BY updated_at DESC/;
async function measure<T>(fn: () => Promise<T>) {
  const spy = vi.spyOn(ctx.db, 'prepare');
  try {
    const value = await fn();
    return { value, count: spy.mock.calls.length, sql: spy.mock.calls.map((call) => String(call[0])) };
  } finally { spy.mockRestore(); }
}

it('reads review targets with a query count independent of table size (PR #35 N-1)', async () => {
  const skill = async (index: number) => {
    expect((await createSkill(ctx.db, { id: padded('sk', index), repoOwner: 'owner', repoName: `size-${index}`, displayName: `Skill ${index}`, category: 'other', factsStatus: 'ok' }, 'owner', isoNow(now))).ok).toBe(true);
    return padded('sk', index);
  };
  const template = async (index: number) => {
    expect((await createTemplate(ctx.db, { id: padded('tp', index), slug: `size-${index}`, kind: 'curated', category: 'other', nameEn: `Name ${index}` }, 'owner', isoNow(now))).ok).toBe(true);
    return padded('tp', index);
  };
  for (let index = 1; index <= 2; index += 1) {
    await insertProposal(index * 2, 'skill', await skill(index), '{"displayName":"X"}');
    await insertProposal(index * 2 + 1, 'template', await template(index), '{"nameEn":"X"}');
  }
  const gone = await skill(3);
  await insertProposal(6, 'skill', gone, '{"displayName":"X"}');
  expect((await deleteSkill(ctx.db, gone, 1, isoNow(now))).ok).toBe(true);
  const small = await measure(reviewBody);
  for (let index = 1000; index < 1300; index += 1) { await skill(index); await template(index); }
  const large = await measure(reviewBody);
  expect(large.count).toBe(small.count);
  expect(small.count).toBeLessThan(10);
  for (const sql of [...small.sql, ...large.sql]) expect(sql).not.toMatch(listSql);
  expect(small.value.proposals).toHaveLength(5);
  expect(small.value.proposals.find((row: { targetId: string }) => row.targetId === gone).diff).toEqual([{ field: 'displayName', current: null, proposed: 'X' }]);
  expect(large.value.proposals).toEqual(small.value.proposals);
});

it('keeps review working when a stored proposal target id is malformed (PR #35 N-1)', async () => {
  await insertProposal(1, 'skill', `sk_${'u'.repeat(26)}`, '{"displayName":"X"}');
  await insertProposal(2, 'template', `tp_${'I'.repeat(26)}`, '{"nameEn":"X"}');
  const body = await reviewBody();
  expect(body.proposals.map((row: { diff: unknown }) => row.diff)).toEqual([
    [{ field: 'displayName', current: null, proposed: 'X' }], [{ field: 'nameEn', current: null, proposed: 'X' }],
  ]);
});
