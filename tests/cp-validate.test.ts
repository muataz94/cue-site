import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_CATEGORIES,
  parseGithubRepoUrl,
  validateHttpsUrl,
  validateInstallCommand,
  validateReleaseUrl,
  validateSpdx,
  validateTags,
  validateText,
  type ErrorCode,
  type Result,
} from '../src/lib/cp/validate';

const expectError = <T>(result: Result<T>, error: ErrorCode) => {
  expect(result).toEqual({ ok: false, error });
};

describe('validateText', () => {
  it('normalizes, cleans and trims text', () => {
    expect(validateText('  Cafe\u0301\u202E  ', { max: 80, singleLine: true })).toEqual({
      ok: true,
      value: 'Caf\u00E9',
    });
    expect(validateText('\u0645\u0631\u062D\u0628\u0627', { max: 80, singleLine: true })).toEqual({
      ok: true,
      value: '\u0645\u0631\u062D\u0628\u0627',
    });
  });

  it('rejects non-strings and empty text without throwing', () => {
    for (const value of [undefined, null, 42, {}, []]) {
      expectError(validateText(value as string, { max: 80, singleLine: true }), 'not_string');
    }
    expectError(validateText('', { max: 80, singleLine: true }), 'empty');
    expectError(validateText('   ', { max: 80, singleLine: true }), 'empty');
  });

  it('counts code points at the 80 and 280 character boundaries', () => {
    expect(validateText('\u{1F600}'.repeat(80), { max: 80, singleLine: true }).ok).toBe(true);
    expectError(validateText('\u{1F600}'.repeat(81), { max: 80, singleLine: true }), 'too_long');
    expect(validateText('a'.repeat(280), { max: 280, singleLine: false }).ok).toBe(true);
    expectError(validateText('a'.repeat(281), { max: 280, singleLine: false }), 'too_long');
  });

  it('rejects markup and line breaks in single-line names', () => {
    expectError(validateText('<b>Name</b>', { max: 80, singleLine: true }), 'forbidden_char');
    expectError(validateText('one\ntwo', { max: 80, singleLine: true }), 'too_many_lines');
  });

  it('allows three description lines and treats CRLF as one break', () => {
    expect(validateText('one\r\ntwo\r\nthree', { max: 280, singleLine: false })).toEqual({
      ok: true,
      value: 'one\ntwo\nthree',
    });
    expectError(validateText('one\ntwo\nthree\nfour', { max: 280, singleLine: false }), 'too_many_lines');
  });

  it('rejects a huge value quickly', () => {
    const started = performance.now();
    expectError(validateText('x'.repeat(100_000), { max: 80, singleLine: true }), 'too_long');
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe('validateHttpsUrl', () => {
  it('accepts https and lowercases the scheme and host', () => {
    expect(validateHttpsUrl('HTTPS://EXAMPLE.COM/Path')).toEqual({
      ok: true,
      value: 'https://example.com/Path',
    });
  });

  it('enforces the 300 character boundary', () => {
    const prefix = 'https://example.com/';
    const atMax = prefix + 'a'.repeat(300 - prefix.length);
    expect(validateHttpsUrl(atMax)).toEqual({ ok: true, value: atMax });
    expectError(validateHttpsUrl(`${atMax}a`), 'too_long');
  });

  it('rejects wrong types, empty values, whitespace and controls', () => {
    for (const value of [undefined, null, 42, {}, []]) {
      expectError(validateHttpsUrl(value as string), 'not_string');
    }
    expectError(validateHttpsUrl('  '), 'empty');
    expectError(validateHttpsUrl('https://example.com/a b'), 'forbidden_char');
    expectError(validateHttpsUrl('https://example.com/\u202E'), 'forbidden_char');
    expectError(validateHttpsUrl('https://example.com/\npath'), 'forbidden_char');
  });

  it('rejects non-https, userinfo and forbidden hosts', () => {
    expectError(validateHttpsUrl('http://example.com'), 'not_https');
    expectError(validateHttpsUrl('notaurl'), 'not_https');
    expectError(validateHttpsUrl('https://user:pass@example.com'), 'userinfo');
    expectError(validateHttpsUrl('https://localhost/path'), 'bad_host');
    expectError(validateHttpsUrl('https://LOCALHOST./path'), 'bad_host');
  });

  it('rejects IPv4, IPv6, decimal and hexadecimal IP hosts', () => {
    for (const url of [
      'https://127.0.0.1/path',
      'https://[::1]/path',
      'https://2130706433/path',
      'https://0x7f000001/path',
    ]) {
      expectError(validateHttpsUrl(url), 'ip_host');
    }
  });
});

describe('parseGithubRepoUrl', () => {
  it('parses GitHub URLs case-insensitively and preserves owner/repo case', () => {
    expect(parseGithubRepoUrl('HTTPS://GitHub.com/Muataz94/Cue-Templates.git')).toEqual({
      owner: 'Muataz94',
      repo: 'Cue-Templates',
    });
    expect(parseGithubRepoUrl('https://github.com/Owner/Repo/tree/main/src/')).toEqual({
      owner: 'Owner',
      repo: 'Repo',
    });
  });

  it('rejects the hostile URL set', () => {
    for (const url of [
      'http://github.com/owner/repo',
      'https://github.com.evil.example/owner/repo',
      'https://evil.example/github.com/owner/repo',
      'https://user@github.com/owner/repo',
      'https://github.com/%2e%2e/repo',
      'https://github.com/owner/repo/%2e%2e',
      'https://github.com/owner/./',
      'https://github.com/owner/../',
      'https://gist.github.com/owner/repo',
      'https://raw.githubusercontent.com/owner/repo/main/file',
      'https://127.0.0.1/owner/repo',
      'https://github.com/owner/repo?tab=readme',
      'https://github.com/owner/repo#readme',
      'https://github.com/owner/repo/issues',
      'https://github.com/owner/repo\u202E',
    ]) {
      expect(parseGithubRepoUrl(url)).toBeNull();
    }
  });

  it('rejects non-strings without throwing', () => {
    for (const value of [undefined, null, 42, {}, []]) {
      expect(parseGithubRepoUrl(value as string)).toBeNull();
    }
  });
});

describe('validateReleaseUrl', () => {
  const own = 'https://github.com/muataz94/cue-templates/releases/download/v1.0.0/site.zip';
  const other = 'https://github.com/Owner/Repo/releases/download/v2/file.tar.gz';

  it('accepts own releases case-insensitively', () => {
    expect(validateReleaseUrl(own, 'own')).toEqual({ ok: true, value: own });
    expect(validateReleaseUrl('HTTPS://GitHub.com/MUATAZ94/CUE-TEMPLATES/releases/download/v1/site.zip', 'own')).toEqual({
      ok: true,
      value: 'https://github.com/MUATAZ94/CUE-TEMPLATES/releases/download/v1/site.zip',
    });
  });

  it('accepts curated releases and repository roots', () => {
    expect(validateReleaseUrl(other, 'curated')).toEqual({ ok: true, value: other });
    expect(validateReleaseUrl('https://GitHub.com/Owner/Repo', 'curated')).toEqual({
      ok: true,
      value: 'https://github.com/Owner/Repo',
    });
  });

  it('rejects wrong ownership, bad paths and hostile URLs', () => {
    expectError(validateReleaseUrl(other, 'own'), 'bad_release_url');
    expectError(validateReleaseUrl('https://github.com/muataz94/cue-templates', 'own'), 'bad_release_url');
    expectError(validateReleaseUrl('https://github.com/Owner/Repo/issues', 'curated'), 'bad_release_url');
    expectError(validateReleaseUrl(`${own}?download=1`, 'own'), 'bad_release_url');
    expectError(validateReleaseUrl('https://github.com/Owner/Repo/releases/download/%2e%2e/file', 'curated'), 'bad_release_url');
    expectError(validateReleaseUrl('http://github.com/Owner/Repo', 'curated'), 'not_https');
    expectError(validateReleaseUrl('https://user@github.com/Owner/Repo', 'curated'), 'userinfo');
    expectError(validateReleaseUrl('https://github.com/Owner/Repo\u202E', 'curated'), 'forbidden_char');
  });
});

describe('validateTags', () => {
  it('accepts zero to eight unique slugs', () => {
    const tags = ['one', 'two-2', 'a'.repeat(24), 'four', 'five', 'six', 'seven', 'eight'];
    expect(validateTags([])).toEqual({ ok: true, value: [] });
    expect(validateTags(tags)).toEqual({ ok: true, value: tags });
  });

  it('rejects wrong types, excess tags, invalid slugs and duplicates', () => {
    for (const value of [undefined, null, 42, {}, 'tag']) {
      expectError(validateTags(value as string[]), 'not_array');
    }
    expectError(validateTags(Array.from({ length: 9 }, (_, index) => `tag-${index}`)), 'too_many_tags');
    for (const tag of ['-a', 'A', 'a_b', 'a'.repeat(25), '', 'a\u202E']) {
      expectError(validateTags([tag]), 'bad_tag');
    }
    expectError(validateTags(['same', 'same']), 'duplicate_tag');
  });
});

describe('validateSpdx', () => {
  const licenses = [
    'MIT',
    'Apache-2.0',
    'BSD-2-Clause',
    'BSD-3-Clause',
    'ISC',
    'MPL-2.0',
    'GPL-3.0',
    'CC-BY-4.0',
    'CC0-1.0',
    'Unlicense',
    'Proprietary-free-use',
  ];

  it('accepts only the fixed SPDX list', () => {
    for (const license of licenses) {
      expect(validateSpdx(license)).toEqual({ ok: true, value: license });
    }
    expectError(validateSpdx('AGPL-3.0'), 'unknown_license');
    expectError(validateSpdx('MIT\u202E'), 'forbidden_char');
  });

  it('rejects non-strings and empty values', () => {
    for (const value of [undefined, null, 42, {}, []]) {
      expectError(validateSpdx(value as string), 'not_string');
    }
    expectError(validateSpdx(''), 'empty');
  });
});

describe('validateInstallCommand', () => {
  it('accepts one printable ASCII line through 300 characters', () => {
    expect(validateInstallCommand('npm install cue')).toEqual({ ok: true, value: 'npm install cue' });
    expect(validateInstallCommand('x'.repeat(300))).toEqual({ ok: true, value: 'x'.repeat(300) });
  });

  it('rejects bad types, empty, long, multiline, non-ASCII and bidi input', () => {
    for (const value of [undefined, null, 42, {}, []]) {
      expectError(validateInstallCommand(value as string), 'not_string');
    }
    expectError(validateInstallCommand(''), 'empty');
    expectError(validateInstallCommand('x'.repeat(301)), 'too_long');
    expectError(validateInstallCommand('npm install\nrm -rf x'), 'forbidden_char');
    expectError(validateInstallCommand('npm install \u00E9'), 'forbidden_char');
    expectError(validateInstallCommand('npm install\u202E'), 'forbidden_char');
  });
});

describe('public contract and source guard', () => {
  it('exports the approved template categories', () => {
    expect(TEMPLATE_CATEGORIES).toEqual(['landing', 'portfolio', 'blog', 'store', 'dashboard', 'docs', 'other']);
  });

  it('never echoes rejected input in an error', () => {
    const secret = 'not-a-license-secret-value';
    const result = validateSpdx(secret);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).not.toContain(secret);
  });

  it('imports only clean-text and performs no I/O', () => {
    const source = readFileSync(new URL('../src/lib/cp/validate.ts', import.meta.url), 'utf8');
    expect([...source.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((match) => match[1])).toEqual(['../clean-text']);
    expect(source).not.toMatch(/\bfetch\s*\(/);
  });
});

describe('audit additions', () => {
  it('treats U+2028 and U+2029 as line breaks', () => {
    expect(validateText('a\u2028b', { max: 80, singleLine: true })).toEqual({ ok: false, error: 'too_many_lines' });
    expect(validateText('1\u20282\u20293\u20284', { max: 280, singleLine: false })).toEqual({ ok: false, error: 'too_many_lines' });
  });

  it('caps the normalised URL at 300 characters', () => {
    expect(validateHttpsUrl('https://example.com/' + '\u00e9'.repeat(100))).toEqual({ ok: false, error: 'too_long' });
  });

  it('rejects look-alike own repositories', () => {
    expect(validateReleaseUrl('https://github.com/muataz94/cue-templates-evil/releases/download/v1/x.zip', 'own')).toEqual({ ok: false, error: 'bad_release_url' });
    expect(validateReleaseUrl('https://github.com/muataz9/cue-templates/releases/download/v1/x.zip', 'own')).toEqual({ ok: false, error: 'bad_release_url' });
  });

  it('rejects octal, short and trailing-dot IPv4 and mapped IPv6', () => {
    for (const url of ['https://0177.0.0.1/', 'https://127.1/', 'https://127.0.0.1./', 'https://[::ffff:127.0.0.1]/']) {
      expect(validateHttpsUrl(url)).toEqual({ ok: false, error: 'ip_host' });
    }
  });

  it('rejects www.github.com in parseGithubRepoUrl', () => {
    expect(parseGithubRepoUrl('https://www.github.com/o/r')).toBeNull();
  });
});
