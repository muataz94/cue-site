import { readFileSync, readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';

// Cloudflare D1 caps every LIKE or GLOB pattern at 50 bytes and fails the whole query with
// "LIKE or GLOB pattern too complex: SQLITE_ERROR [code: 7500]". node:sqlite does not enforce
// that limit, so the SQL text is scanned here instead.
const D1_PATTERN_MAX_BYTES = 50;

const files = (dir: URL, suffix: string): [string, string][] => readdirSync(dir, { recursive: true })
  .map(String)
  .filter((name) => name.endsWith(suffix))
  .sort()
  .map((name) => [name.replaceAll('\\', '/'), readFileSync(new URL(name, dir), 'utf8')]);

const lineOf = (text: string, index: number): number => text.slice(0, index).split('\n').length;

// A literal pattern is measured; a bound or computed pattern cannot be measured, so it is a problem too.
// Whole-line // and -- comments are blanked first (line numbers kept).
const patternProblems = (name: string, source: string): string[] => {
  const text = source.replace(/^\s*(?:\/\/|--).*$/gm, '');
  const problems: string[] = [];
  for (const match of text.matchAll(/\b(LIKE|GLOB)\s+(?:'((?:''|[^'])*)'|\\'((?:\\[^']|[^'\\])*)\\')/gi)) {
    const pattern = match[2] !== undefined ? match[2].replaceAll("''", "'") : match[3].replace(/\\(.)/g, '$1');
    const bytes = Buffer.byteLength(pattern, 'utf8');
    if (bytes > D1_PATTERN_MAX_BYTES) problems.push(`${name}:${lineOf(text, match.index)} ${match[1]} ${bytes} bytes`);
  }
  for (const match of text.matchAll(/\b(LIKE|GLOB)\s+(?!\\?')/g)) {
    problems.push(`${name}:${lineOf(text, match.index)} ${match[1]} non-literal pattern`);
  }
  return problems;
};

describe('D1 LIKE/GLOB pattern limit', () => {
  it('keeps every migration pattern within 50 bytes', () => {
    const migrations = files(new URL('../migrations/', import.meta.url), '.sql');
    expect(migrations.length).toBeGreaterThan(0);
    expect(migrations.flatMap(([name, text]) => patternProblems(`migrations/${name}`, text))).toEqual([]);
  });

  it('keeps every Worker SQL pattern literal and within 50 bytes', () => {
    const sources = files(new URL('../src/', import.meta.url), '.ts');
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.flatMap(([name, text]) => patternProblems(`src/${name}`, text))).toEqual([]);
  });

  it('detects long, bound and computed patterns and allows exactly 50 bytes', () => {
    const timestamp = '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z';
    expect(patternProblems('a.sql', `CHECK(at GLOB '${timestamp}')`)).toEqual(['a.sql:1 GLOB 75 bytes']);
    expect(patternProblems('a.sql', `x\nCHECK(a LIKE '${'x'.repeat(51)}')`)).toEqual(['a.sql:2 LIKE 51 bytes']);
    expect(patternProblems('a.sql', `CHECK(a NOT GLOB '${'x'.repeat(50)}')`)).toEqual([]);
    expect(patternProblems('a.sql', `CHECK(a GLOB '${"''".repeat(50)}')`)).toEqual([]);
    expect(patternProblems('a.sql', `CHECK(a GLOB '${"''".repeat(51)}')`)).toEqual(['a.sql:1 GLOB 51 bytes']);
    expect(patternProblems('a.sql', `CHECK(a GLOB '${'\u0627'.repeat(26)}')`)).toEqual(['a.sql:1 GLOB 52 bytes']);
    expect(patternProblems('a.ts', `const q = 'SELECT 1 WHERE a GLOB \\'${'x'.repeat(51)}\\'';`)).toEqual(['a.ts:1 GLOB 51 bytes']);
    expect(patternProblems('a.ts', "const q = 'SELECT 1 WHERE a LIKE ?';")).toEqual(['a.ts:1 LIKE non-literal pattern']);
    expect(patternProblems('a.sql', 'CHECK(a GLOB b)')).toEqual(['a.sql:1 GLOB non-literal pattern']);
    expect(patternProblems('a.sql', 'CHECK(a GLOB lower(b))')).toEqual(['a.sql:1 GLOB non-literal pattern']);
    expect(patternProblems('a.ts', '// the column GLOB (0001_init.sql)')).toEqual([]);
  });
});

describe('split timestamp GLOB checks', () => {
  const setting = (value: string) => (db: ReturnType<typeof openTestD1>['db']) =>
    db.prepare('INSERT INTO settings(key, value, updated_at) VALUES(?, ?, ?)').bind('test.key', '1', value).run();
  const prompt = (value: string) => (db: ReturnType<typeof openTestD1>['db']) =>
    db.prepare("INSERT INTO prompts(video_id, title, has_prompt, category, published_at, first_seen_at, updated_at) VALUES('Abcdefghijk', 'Title', 0, 'ugc', ?, '2026-11-28T10:00:00Z', '2026-11-28T10:00:00Z')")
      .bind(value).run();

  it.each([
    ['Z form', setting('2026-11-28T10:00:00Z')],
    ['Z form upper bounds', setting('9999-19-39T29:59:59Z')],
    ['offset form', prompt('2026-11-26T13:00:49+00:00')],
    ['fraction form', prompt('2026-11-26T13:00:49.123Z')],
  ])('accepts the %s', (_name, write) => {
    const test = openTestD1();
    applyMigrations(test.db);
    expect(() => write(test.db)).not.toThrow();
    test.close();
  });

  it.each([
    '2026-11-28T10:00:00', '2026-11-28T10:00:00ZZ', 'x2026-11-28T10:00:00Z', '2026-11-28 10:00:00Z',
    '2026-1-28T10:00:00Z', '2026-21-28T10:00:00Z', '2026-11-48T10:00:00Z', '2026-11-28T30:00:00Z',
    '2026-11-28T10:60:00Z', '2026-11-28T10:00:60Z', '2026-11-28T10:00:00z',
  ])('rejects updated_at %j', (value) => {
    const test = openTestD1();
    applyMigrations(test.db);
    expect(() => setting(value)(test.db)).toThrow(/CHECK constraint failed/);
    test.close();
  });

  it.each(['2026-11-26T13:00:4', '2026-11-26T13:00:4x+00:00', '2026-11-26 13:00:49+00:00', `2026-11-26T13:00:49${'0'.repeat(14)}`])(
    'rejects published_at %j',
    (value) => {
      const test = openTestD1();
      applyMigrations(test.db);
      expect(() => prompt(value)(test.db)).toThrow(/CHECK constraint failed/);
      test.close();
    },
  );
});
