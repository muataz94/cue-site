import { readFileSync, readdirSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('keeps Worker production files ASCII, LF and credential free', () => {
  const root = new URL('../src/', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((name) => String(name).endsWith('.ts'));
  for (const name of files) {
    const source = readFileSync(new URL(String(name), root), 'utf8');
    expect(source).not.toContain('\r');
    expect(source).not.toMatch(/[^\x00-\x7f]/);
    expect(source).not.toMatch(/console\.|GITHUB_TOKEN|github_pat_|ghp_|Bearer /);
    expect(source).not.toMatch(/most (?:used|copied)/i);
    if (!['cp.ts', 'ai.ts', 'db.ts', 'clock.ts'].includes(String(name).replaceAll('\\', '/'))) {
      expect(source).not.toMatch(/Date\.now|new Date\(|crypto\.getRandomValues/);
    }
  }
});
