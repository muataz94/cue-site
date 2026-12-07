import { beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { validateText } from '../../src/lib/cp/validate';
import { createSkill, createTemplate } from '../src/db';
import { isoNow } from '../src/clock';
import { newId } from '../src/ids';
import { handleMcp } from '../src/mcp';
import { createToken } from '../src/tokens';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('rejects unknown create fields without echoing their names', async () => {
  const opened = await openCpApp();
  const response = await opened.app.fetch(opened.ownerRequest('POST', '/api/admin/skills', {
    repoOwner: 'owner', repoName: 'repo', displayName: 'Name', descriptionEn: null, descriptionAr: null,
    category: 'other', tags: [], licenseSpdx: null, homepageUrl: null, installCommand: null,
    placeSkillsPage: true, placeHome: false, language: 'en_ar', pinned: false, sortOrder: 1000,
    factsStatus: 'ok',
  }));
  expect(response.status).toBe(400);
  expect(await response.text()).not.toContain('factsStatus');
  opened.close();
});

async function tokenContext() {
  const opened = openTestD1(); applyMigrations(opened.db);
  const now = 1_800_000_000_000;
  let seed = 0;
  const random = (length: number) => new Uint8Array(length).fill(++seed);
  const clock = () => now;
  const created = await createToken(opened.db, clock, random, { tool: 'codex', label: 'Client', scope: 'draft' });
  if (!created.ok) throw new Error('create failed');
  const id = newId('sk', now, random);
  const seeded = await createSkill(opened.db, { id, repoOwner: 'owner', repoName: 'existing', displayName: 'Name' }, `token:${created.value.token.id}`, isoNow(now));
  if (!seeded.ok) throw new Error('seed failed');
  const call = async (name: string, args: unknown) => {
    const response = await handleMcp(new Request('https://cue-ai.example.workers.dev/mcp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${created.value.secret}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    }), { db: opened.db, clock, random, fetchFn: async () => { throw new Error('network disabled'); } });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveProperty('result.content.0.text');
    return { ...body.result, value: JSON.parse(body.result.content[0].text) };
  };
  return { ...opened, id, call };
}

it.each(['status', 'placeHome', 'place_home', 'language', 'pinned', 'sortOrder', 'showFrom', 'hideAfter', 'autoPublish', 'media', 'installCommand', 'homepageUrl', 'repoOwner', 'repoName', 'id', 'repoId', 'factsStatus', 'needsCheck', 'createdBy'])(
  'refuses token update field %s without any proposal or entity change', async (key) => {
    const ctx = await tokenContext();
    try {
      const before = (await ctx.db.prepare('SELECT * FROM skills').all()).results;
      const result = await ctx.call('propose_update', { kind: 'skill', id: ctx.id, base_rev: 1, fields: { [key]: 'hostile' } });
      expect(result).toMatchObject({ isError: true, value: { error: 'validation_failed', fields: { [key]: 'unknown_key' } } });
      expect((await ctx.db.prepare('SELECT COUNT(*) AS n FROM proposals').first<{ n: number }>())?.n).toBe(0);
      expect((await ctx.db.prepare('SELECT * FROM skills').all()).results).toEqual(before);
    } finally { ctx.close(); }
  },
);

it.each(['repoOwner', 'repoName', 'displayName'])('requires %s on skill creation (A1)', async (key) => {
  const ctx = await tokenContext();
  try {
    const fields: Record<string, unknown> = { repoOwner: 'owner', repoName: 'new', displayName: 'Name' };
    delete fields[key];
    expect(await ctx.call('propose_create', { kind: 'skill', fields })).toMatchObject({ isError: true, value: { error: 'validation_failed', fields: { [key]: 'required' } } });
  } finally { ctx.close(); }
});

it.each([
  ['repoOwner', 'https://github.com/a'], ['repoOwner', 'a/b'], ['repoName', 'b.git'], ['repoName', 'b?x=1'], ['repoOwner', 'a'.repeat(40)],
])('rejects non-round-trip %s %s on skill creation (A1)', async (key, value) => {
  const ctx = await tokenContext();
  try {
    const result = await ctx.call('propose_create', { kind: 'skill', fields: { repoOwner: 'owner', repoName: 'new', displayName: 'Name', [key]: value } });
    expect(result).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
    expect(Object.values(result.value.fields)).toContain('invalid');
    expect((await ctx.db.prepare('SELECT COUNT(*) AS n FROM proposals').first<{ n: number }>())?.n).toBe(0);
  } finally { ctx.close(); }
});

it('refuses existing repository names and repository fields on templates (A1)', async () => {
  const ctx = await tokenContext();
  try {
    const taken = await ctx.call('propose_create', { kind: 'skill', fields: { repoOwner: 'OWNER', repoName: 'Existing', displayName: 'Name' } });
    expect(taken).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
    expect(Object.values(taken.value.fields)).toContain('taken');
    for (const key of ['repoOwner', 'repoName']) expect(await ctx.call('propose_create', { kind: 'template', fields: { slug: 'sample', kind: 'curated', category: 'other', [key]: 'owner' } })).toMatchObject({ isError: true, value: { fields: { [key]: 'unknown_key' } } });
  } finally { ctx.close(); }
});

it.each([
  { displayName: '<script>' }, { displayName: 'x'.repeat(81) }, { descriptionEn: 'x'.repeat(281) },
  { tags: ['duplicate', 'duplicate'] }, { category: 'Bad Category' },
])('uses the owner skill validators for proposed content %j', async (fields) => {
  const ctx = await tokenContext();
  try {
    expect(await ctx.call('propose_update', { kind: 'skill', id: ctx.id, base_rev: 1, fields })).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
  } finally { ctx.close(); }
});

it('keeps owner status mass assignment forbidden', async () => {
  const ctx = await openCpApp();
  try {
    const created = await (await ctx.app.fetch(ctx.ownerRequest('POST', '/api/admin/skills', { repoOwner: 'owner', repoName: 'repo', displayName: 'Name' }))).json();
    for (const body of [{ status: 'approved' }, { rev: 1, fields: { status: 'approved' } }]) expect((await ctx.app.fetch(ctx.ownerRequest('PATCH', `/api/admin/skills/${created.item.id}`, body))).status).toBe(400);
  } finally { ctx.close(); }
});

const proposalCount = async (db: { prepare: (sql: string) => { first: <T>() => T | null | Promise<T | null> } }) => (await db.prepare('SELECT COUNT(*) AS n FROM proposals').first<{ n: number }>())?.n;

it('refuses prototype keys in proposal fields and tool arguments (PR #35 L-4)', async () => {
  const ctx = await tokenContext();
  try {
    for (const fields of [JSON.parse('{"__proto__":{"status":"approved"},"displayName":"X"}'), { constructor: 'x' }]) {
      const result = await ctx.call('propose_update', { kind: 'skill', id: ctx.id, base_rev: 1, fields });
      expect(result).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
      expect(Object.values(result.value.fields)).toEqual(['unknown_key']);
    }
    const args = JSON.parse('{"__proto__":{"status":"live"},"kind":"skill","status":"mine"}');
    expect(Object.hasOwn(args, '__proto__')).toBe(true);
    const listed = await ctx.call('list_items', args);
    expect(listed).toMatchObject({ isError: true, value: { error: 'validation_failed' } });
    expect(Object.values(listed.value.fields)).toEqual(['unknown_key']);
    expect(await proposalCount(ctx.db)).toBe(0);
    expect(({} as Record<string, unknown>).status).toBeUndefined();
  } finally { ctx.close(); }
});

it.each([
  'javascript:alert(1)', 'data:text/html,x', '//evil.example/x', 'http://example.com/', 'https://user:pw@example.com/', 'https://127.0.0.1/', 'https://localhost/',
])('refuses hostile template previewUrl %s (PR #35 L-4)', async (previewUrl) => {
  const ctx = await tokenContext();
  try {
    const result = await ctx.call('propose_create', { kind: 'template', fields: { slug: 'sample', kind: 'curated', category: 'other', previewUrl } });
    expect(result).toMatchObject({ isError: true, value: { error: 'validation_failed', fields: { previewUrl: 'invalid' } } });
    expect(await proposalCount(ctx.db)).toBe(0);
  } finally { ctx.close(); }
});

it('refuses a curated template downloadUrl outside GitHub releases (PR #35 L-4)', async () => {
  const ctx = await tokenContext();
  try {
    const result = await ctx.call('propose_create', { kind: 'template', fields: { slug: 'sample', kind: 'curated', category: 'other', downloadUrl: 'https://evil.example/x.zip' } });
    expect(result).toMatchObject({ isError: true, value: { error: 'validation_failed', fields: { downloadUrl: 'invalid' } } });
    expect(await proposalCount(ctx.db)).toBe(0);
  } finally { ctx.close(); }
});

it.each(['\u202Eevil', 'a\u200Bb', '<b>x</b>'])('refuses or normalises hidden or markup display name %j exactly like validateText (PR #35 L-4)', async (displayName) => {
  const ctx = await tokenContext();
  try {
    const expected = validateText(displayName, { max: 80, singleLine: true });
    if (displayName === '<b>x</b>') expect(expected.ok).toBe(false);
    const result = await ctx.call('propose_update', { kind: 'skill', id: ctx.id, base_rev: 1, fields: { displayName } });
    if (expected.ok) {
      expect(result.isError).not.toBe(true);
      expect(result.value.proposal.fields.displayName).toBe(expected.value);
    } else {
      expect(result).toMatchObject({ isError: true, value: { error: 'validation_failed', fields: { displayName: 'invalid' } } });
      expect(await proposalCount(ctx.db)).toBe(0);
    }
  } finally { ctx.close(); }
});

async function ownerAndToken() {
  const ctx = await openCpApp();
  const now = 1_800_000_000_000;
  ctx.setNow(now);
  let seed = 100;
  const random = (length: number) => new Uint8Array(length).fill(++seed);
  const created = await (await ctx.app.fetch(ctx.ownerRequest('POST', '/api/admin/tokens', { tool: 'codex', label: 'Client', scope: 'draft' }))).json();
  const call = async (name: string, args: unknown) => {
    const response = await handleMcp(new Request('https://cue-ai.example.workers.dev/mcp', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${created.secret}` },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
    }), { db: ctx.db, clock: () => now, random, fetchFn: async () => { throw new Error('network disabled'); } });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toHaveProperty('result.content.0.text');
    return { ...body.result, value: JSON.parse(body.result.content[0].text) };
  };
  let count = 0;
  const entity = async (kind: 'skill' | 'template', author: string) => {
    count += 1;
    const id = `${kind === 'skill' ? 'sk' : 'tp'}_${String(count).padStart(26, '0')}`;
    const result = kind === 'skill'
      ? await createSkill(ctx.db, { id, repoOwner: 'owner', repoName: `parity-${count}`, displayName: 'Name', category: 'other', factsStatus: 'ok' }, author, isoNow(now))
      : await createTemplate(ctx.db, { id, slug: `parity-${count}`, kind: 'curated', category: 'other', nameEn: 'Name' }, author, isoNow(now));
    if (!result.ok) throw new Error('seed failed');
    return id;
  };
  return { ctx, author: `token:${String(created.token.id)}`, call, entity };
}

it.each([
  ['skill', 'displayName', 80], ['skill', 'descriptionEn', 280], ['template', 'nameEn', 80], ['template', 'descEn', 280],
] as const)('matches the owner PATCH limit for %s %s at %i code points (PR #35 L-5)', async (kind, field, max) => {
  const { ctx, author, call, entity } = await ownerAndToken();
  try {
    for (const unit of ['x', '\u{1F600}']) {
      for (const length of [max, max + 1]) {
        const value = unit.repeat(length);
        const ownerId = await entity(kind, 'owner');
        const owner = await ctx.app.fetch(ctx.ownerRequest('PATCH', `/api/admin/${kind}s/${ownerId}`, { rev: 1, fields: { [field]: value } }));
        const token = await call('propose_update', { kind, id: await entity(kind, author), base_rev: 1, fields: { [field]: value } });
        expect([200, 400]).toContain(owner.status);
        expect(token.isError !== true, `${unit} x ${length}`).toBe(owner.status === 200);
        if (unit === 'x') expect(owner.status).toBe(length === max ? 200 : 400);
      }
    }
  } finally { ctx.close(); }
});

it('matches the owner template create slug limit at 64 characters (PR #35 L-5)', async () => {
  const { ctx, call } = await ownerAndToken();
  try {
    for (const length of [64, 65]) {
      const slug = 'a'.repeat(length);
      const owner = await ctx.app.fetch(ctx.ownerRequest('POST', '/api/admin/templates', { slug, kind: 'curated', category: 'other' }));
      const token = await call('propose_create', { kind: 'template', fields: { slug, kind: 'curated', category: 'other' } });
      expect(token.isError !== true).toBe(owner.status === 201 || owner.status === 200);
      expect(owner.status === 400).toBe(length === 65);
    }
  } finally { ctx.close(); }
});
