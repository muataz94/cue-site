import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => { vi.stubGlobal('fetch', () => Promise.reject(new Error('network is not allowed in unit tests'))); });

const path = join(process.cwd(), 'docs', 'ai-access.md');

it('documents the AI client setup in ASCII with placeholders only', () => {
  expect(existsSync(path)).toBe(true);
  const text = readFileSync(path, 'utf8');
  expect(text).toMatch(/^[\x00-\x7F]*$/);
  expect(text).not.toContain('\r');
  expect(text).toContain('https://cue-ai.muatazthaaer.workers.dev/mcp');
  for (const name of ['Claude Code', 'Codex CLI', 'OpenCode', 'Gemini CLI']) expect(text).toContain(name);
  expect(text.match(/\[verify\]/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
  expect(text).toContain('CUE_TOKEN');
  expect(text).toContain('<your token>');
  expect(text).not.toMatch(/cue_(claude_code|codex|opencode|gemini_cli)_[A-Za-z0-9_-]{43}/);
  for (const tool of ['list_items', 'get_item', 'import_skill', 'propose_create', 'propose_update', 'propose_delete', 'list_my_proposals', 'withdraw_proposal']) expect(text).toContain(tool);
});

it('explains direct skill imports awaiting owner review (docs)', () => {
  const text = readFileSync(path, 'utf8');
  expect(text).toContain('`import_skill` creates the skill directly');
  expect(text).toContain('pending_review');
});
