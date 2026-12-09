import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../worker/cp-ui/app.js';
import { FakeDocument, byAttr, byTag, elements, oneByText } from './helpers/fake-dom';

beforeAll(() => { vi.stubGlobal('fetch', () => Promise.reject(new Error('network is not allowed in unit tests'))); });
afterEach(() => { vi.useRealTimers(); });

const NOW = Date.parse('2026-12-09T12:00:00Z');
// Built at runtime so no token-shaped literal sits in the source.
const SECRET = 'cue_codex_' + 'A'.repeat(43);
const token = (over: Record<string, unknown> = {}) => ({ id: 'tk_01HZX9ABCDEFGHJKMNPQRSTVWX', tool: 'codex', label: 'Laptop', prefix: 'cue_codex_AAAA', scope: 'read', enabled: true, createdAt: '2026-12-01T10:00:00Z', expiresAt: '2027-03-01T10:00:00Z', lastUsedAt: null, revokedAt: null, ...over });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function harness(reply: (url: string, init: RequestInit) => Response) {
  const doc = new FakeDocument();
  for (const name of ['nav', 'banner', 'status', 'main']) { const el = doc.createElement(name === 'main' ? 'main' : 'div'); el.setAttribute('id', name); doc.body.append(el); }
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const copied: string[] = [];
  const app = createApp({
    doc, now: () => NOW,
    fetchFn: async (url, init) => { calls.push({ url, init }); return reply(url, init); },
    timers: { set: (fn, ms) => setTimeout(fn, ms), clear: (handle) => { clearTimeout(Number(handle)); } },
    copyText: async (text: string) => { copied.push(text); return true; },
  });
  const main = doc.getElementById('main'); if (main === null) throw new Error('main missing');
  return { doc, app, calls, main, copied };
}
const body = (init: RequestInit | undefined): unknown => JSON.parse(String(init?.body));
const field = (root: ReturnType<typeof harness>['main'], name: string) => { const el = byAttr(root, 'name', name)[0]; if (el === undefined) throw new Error(`${name} missing`); return el; };
const holders = (h: ReturnType<typeof harness>) => elements(h.doc.body).filter((el) => el.value === SECRET || el.childNodes.some((node) => !('tagName' in node) && node.textContent.includes(SECRET)));

async function created() {
  let list = [token()];
  const h = harness((url, init) => init.method === 'POST' && url === '/api/admin/tokens' ? json({ token: token({ id: 'tk_01HZX9ABCDEFGHJKMNPQRSTVWY' }), secret: SECRET }, 201) : json({ tokens: list }));
  await h.app.route('#/ai-access');
  field(h.main, 'tool').value = 'codex'; field(h.main, 'tool').dispatch('change');
  field(h.main, 'label').value = 'Laptop'; field(h.main, 'label').dispatch('change');
  field(h.main, 'scope').value = 'read'; field(h.main, 'scope').dispatch('change');
  list = [token(), token({ id: 'tk_01HZX9ABCDEFGHJKMNPQRSTVWY' })];
  oneByText(h.main, 'Create token', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.main.textContent).toContain('New token'));
  return h;
}

it('offers exactly the four tools and the setup guide', async () => {
  const h = harness(() => json({ tokens: [] }));
  await h.app.route('#/ai-access');
  expect(byTag(h.main, 'h1')[0]?.textContent).toBe('AI access');
  expect(byTag(field(h.main, 'tool'), 'option').map((option) => [option.getAttribute('value'), option.textContent])).toEqual([['claude_code', 'Claude Code'], ['codex', 'Codex CLI'], ['opencode', 'OpenCode'], ['gemini_cli', 'Gemini CLI']]);
  expect(byTag(field(h.main, 'scope'), 'option').map((option) => option.textContent)).toEqual(['Read only', 'Read and propose']);
  expect(field(h.main, 'label').getAttribute('maxlength')).toBe('40');
  expect(oneByText(h.main, 'Setup guide for AI clients', 'a').getAttribute('href')).toBe('https://github.com/muataz94/cue-site/blob/main/docs/ai-access.md');
  expect(h.main.textContent).toContain('No tokens yet. Create one above to connect an AI client.');
  expect(h.calls.map((call) => call.url)).toEqual(['/api/admin/tokens']);
});

it('creates with exactly tool, label and scope and shows the secret in one read-only input only', async () => {
  const h = await created();
  const create = h.calls.find((call) => call.init.method === 'POST');
  expect(body(create?.init)).toEqual({ tool: 'codex', label: 'Laptop', scope: 'read' });
  await vi.waitFor(() => expect(h.calls.filter((call) => call.init.method === undefined || call.init.method === 'GET')).toHaveLength(2));
  const panel = byAttr(h.main, 'role', 'region')[0];
  expect(panel?.textContent).toContain('Shown once. Copy it now and store it in your client config; it cannot be shown again.');
  const holding = holders(h);
  expect(holding).toHaveLength(1);
  expect(holding[0]?.tagName).toBe('input');
  expect(holding[0]?.hasAttribute('readonly')).toBe(true);
  expect(byAttr(h.main, 'for', holding[0]?.getAttribute('id') ?? 'x')[0]?.textContent).toBe('Token (shown once)');
  expect(h.doc.getElementById('status')?.textContent ?? '').not.toContain(SECRET);
  expect(h.doc.getElementById('banner')?.textContent ?? '').not.toContain(SECRET);
  expect(h.copied).toEqual([]);
});

it('copies only on press and forgets the secret on I stored it', async () => {
  const h = await created();
  oneByText(h.main, 'Copy', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.doc.getElementById('status')?.textContent).toBe('Copied.'));
  expect(h.copied).toEqual([SECRET]);
  oneByText(h.main, 'I stored it', 'button').dispatch('click');
  expect(holders(h)).toHaveLength(0);
  expect(h.main.textContent).not.toContain('New token');
  oneByText(h.main, 'Disable', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls.at(-1)?.init.method).toBe('PATCH'));
  for (const call of h.calls) { expect(call.url).not.toContain(SECRET); expect(String(call.init.body ?? '')).not.toContain(SECRET); }
});

it('drops the secret from the DOM and the old input on a route change, and a fresh load never has it', async () => {
  const h = await created();
  const old = holders(h)[0]; if (old === undefined) throw new Error('secret input missing');
  await h.app.route('#/overview');
  expect(old.value).toBe('');
  expect(holders(h)).toHaveLength(0);
  await h.app.route('#/ai-access');
  expect(holders(h)).toHaveLength(0);
  expect(h.main.textContent).not.toContain('New token');
});

it('shows the per-tool limit under Tool, not as a banner', async () => {
  const h = harness((_url, init) => init.method === 'POST' ? json({ error: { code: 'conflict', fields: { tool: 'limit' } } }, 409) : json({ tokens: [] }));
  await h.app.route('#/ai-access');
  field(h.main, 'label').value = 'Laptop'; field(h.main, 'label').dispatch('change');
  oneByText(h.main, 'Create token', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.main.textContent).toContain('This tool already has 3 active tokens. Revoke one first.'));
  expect(h.doc.getElementById('banner')?.textContent ?? '').toBe('');
});

it('groups tokens by tool with state labels at a fixed now and hostile labels as text', async () => {
  const tokens = [
    token({ label: '<img src=x onerror=alert(1)>', lastUsedAt: '2026-12-08T09:30:00Z' }),
    token({ id: 'tk_2', enabled: false }),
    token({ id: 'tk_3', revokedAt: '2026-12-05T00:00:00Z' }),
    token({ id: 'tk_4', tool: 'claude_code', expiresAt: '2026-12-01T00:00:00Z', scope: 'draft' }),
  ];
  const h = harness(() => json({ tokens }));
  await h.app.route('#/ai-access');
  expect(byTag(h.main, 'h2').map((el) => el.textContent)).toEqual(expect.arrayContaining(['Codex CLI', 'Claude Code']));
  const rows = byTag(h.main, 'li');
  expect(rows.find((row) => row.getAttribute('data-id') === 'tk_01HZX9ABCDEFGHJKMNPQRSTVWX')?.textContent).toContain('<img src=x onerror=alert(1)>');
  expect(byTag(h.main, 'img')).toHaveLength(0);
  const text = (id: string) => rows.find((row) => row.getAttribute('data-id') === id)?.textContent ?? '';
  expect(text('tk_01HZX9ABCDEFGHJKMNPQRSTVWX')).toContain('Active');
  expect(text('tk_01HZX9ABCDEFGHJKMNPQRSTVWX')).toContain('2026-12-08 09:30 UTC');
  expect(text('tk_2')).toContain('Disabled');
  expect(text('tk_2')).toContain('Never');
  expect(text('tk_3')).toContain('Revoked');
  expect(text('tk_4')).toContain('Expired');
  expect(text('tk_4')).toContain('Read and propose');
  const buttons = (id: string) => byTag(rows.find((row) => row.getAttribute('data-id') === id) ?? h.main, 'button').map((el) => el.textContent);
  expect(buttons('tk_01HZX9ABCDEFGHJKMNPQRSTVWX')).toEqual(['Disable', 'Revoke']);
  expect(buttons('tk_2')).toEqual(['Enable', 'Revoke']);
  expect(buttons('tk_3')).toEqual([]);
  expect(buttons('tk_4')).toEqual(['Revoke']);
});

it('disables and enables with one press and revokes only after the 4 s confirm', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const h = harness((url, init) => init.method === 'PATCH' ? json({ token: token({ id: url.split('/')[4], enabled: JSON.parse(String(init.body)).enabled === true }) }) : url.endsWith('/revoke') ? json({ token: token({ id: url.split('/')[4], revokedAt: '2026-12-09T12:00:00Z' }) }) : json({ tokens: [token(), token({ id: 'tk_2', enabled: false })] }));
  await h.app.route('#/ai-access');
  const row = (id: string) => { const found = byTag(h.main, 'li').find((el) => el.getAttribute('data-id') === id); if (found === undefined) throw new Error(`missing token ${id}`); return found; };
  oneByText(row('tk_01HZX9ABCDEFGHJKMNPQRSTVWX'), 'Disable', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls).toHaveLength(2));
  expect(h.calls[1]?.url).toBe('/api/admin/tokens/tk_01HZX9ABCDEFGHJKMNPQRSTVWX');
  expect(body(h.calls[1]?.init)).toEqual({ enabled: false });
  oneByText(row('tk_2'), 'Enable', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls).toHaveLength(3));
  expect(body(h.calls[2]?.init)).toEqual({ enabled: true });
  await vi.waitFor(() => expect(byTag(row('tk_2'), 'button').map((el) => el.textContent)).toContain('Disable'));
  expect(byTag(h.main, 'li')).toHaveLength(2);
  oneByText(row('tk_2'), 'Revoke', 'button').dispatch('click');
  expect(h.calls).toHaveLength(3);
  vi.advanceTimersByTime(4001);
  expect(byTag(row('tk_2'), 'button').map((el) => el.textContent)).not.toContain('Confirm revoke');
  oneByText(row('tk_2'), 'Revoke', 'button').dispatch('click');
  vi.advanceTimersByTime(3999);
  oneByText(row('tk_2'), 'Confirm revoke', 'button').dispatch('click');
  await vi.waitFor(() => expect(h.calls).toHaveLength(4));
  expect(h.calls[3]?.url).toBe('/api/admin/tokens/tk_2/revoke');
  expect(h.calls[3]?.init.method).toBe('POST');
  await vi.waitFor(() => expect(row('tk_2').textContent).toContain('Revoked'));
  expect(byTag(h.main, 'li')).toHaveLength(2);
  expect(body(h.calls[3]?.init)).toEqual({});
});
