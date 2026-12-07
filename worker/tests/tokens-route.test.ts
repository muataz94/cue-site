import { beforeAll, expect, it, vi } from 'vitest';
import { openCpApp } from '../../tests/helpers/cp-app';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
const PATH = '/api/admin/tokens';

it('creates no-store tokens behind owner JWT and CSRF, never lists a secret or hash', async () => {
  const ctx = await openCpApp();
  try {
    expect((await ctx.app.fetch(new Request(`https://cue-cp.example.workers.dev${PATH}`))).status).toBe(401);
    const missingCsrf = ctx.ownerRequest('POST', PATH, { tool: 'codex', label: 'Client', scope: 'read' });
    missingCsrf.headers.delete('X-Cue-CSRF');
    expect((await ctx.app.fetch(missingCsrf)).status).toBe(403);
    const created = await ctx.app.fetch(ctx.ownerRequest('POST', PATH, { tool: 'codex', label: 'Client', scope: 'read' }));
    expect(created.status).toBe(201);
    expect(created.headers.get('Cache-Control')).toBe('no-store');
    const body = await created.json();
    expect(body.secret).toMatch(/^cue_codex_[A-Za-z0-9_-]{43}$/);
    expect(body.token).not.toHaveProperty('hash');
    const listed = await ctx.app.fetch(ctx.ownerRequest('GET', PATH));
    expect(listed.status).toBe(200);
    const text = await listed.text();
    expect(text).not.toContain(body.secret);
    expect(text).not.toContain(body.secret.slice(-43));
    expect(JSON.parse(text)).toEqual({ tokens: [body.token] });
    const id = body.token.id;
    expect((await ctx.app.fetch(ctx.ownerRequest('PATCH', `${PATH}/${id}`, { enabled: false }))).status).toBe(200);
    expect((await ctx.app.fetch(ctx.ownerRequest('PATCH', `${PATH}/${id}`, { enabled: 1 }))).status).toBe(400);
    expect((await ctx.app.fetch(ctx.ownerRequest('POST', `${PATH}/${id}/revoke`, {}))).status).toBe(200);
    const audit = await ctx.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first();
    expect((await ctx.app.fetch(ctx.ownerRequest('POST', `${PATH}/${id}/revoke`, {}))).status).toBe(200);
    expect(await ctx.db.prepare('SELECT COUNT(*) AS n FROM audit_log').first()).toEqual(audit);
    expect((await ctx.app.fetch(ctx.ownerRequest('PATCH', `${PATH}/${id}`, { enabled: true }))).status).toBe(409);
  } finally { ctx.close(); }
});

it('rejects unknown keys, legacy tools, excess active tokens and oversized bodies', async () => {
  const ctx = await openCpApp();
  try {
    for (const tool of ['claude', 'chatgpt', 'gemini']) {
      const response = await ctx.app.fetch(ctx.ownerRequest('POST', PATH, { tool, label: 'Client', scope: 'read' }));
      expect(response.status).toBe(400);
      expect(await response.json()).toHaveProperty('error.fields.tool', 'invalid');
    }
    expect((await ctx.app.fetch(ctx.ownerRequest('POST', PATH, { tool: 'codex', label: 'Client', scope: 'read', extra: true }))).status).toBe(400);
    expect((await ctx.app.fetch(ctx.ownerRequest('POST', PATH, { label: 'x'.repeat(65537) }))).status).toBe(413);
    for (let index = 0; index < 3; index += 1) expect((await ctx.app.fetch(ctx.ownerRequest('POST', PATH, { tool: 'codex', label: 'Client', scope: 'read' }))).status).toBe(201);
    const fourth = await ctx.app.fetch(ctx.ownerRequest('POST', PATH, { tool: 'codex', label: 'Client', scope: 'read' }));
    expect(fourth.status).toBe(409);
    expect(await fourth.json()).toHaveProperty('error.fields.tool', 'limit');
  } finally { ctx.close(); }
});
