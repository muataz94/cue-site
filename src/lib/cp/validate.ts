import { cleanText } from '../clean-text';

export type ErrorCode =
  | 'not_string'
  | 'not_array'
  | 'empty'
  | 'too_long'
  | 'too_many_lines'
  | 'forbidden_char'
  | 'not_https'
  | 'bad_host'
  | 'userinfo'
  | 'ip_host'
  | 'bad_path'
  | 'too_many_tags'
  | 'bad_tag'
  | 'duplicate_tag'
  | 'unknown_license'
  | 'bad_release_url';

export type Result<T> = { ok: true; value: T } | { ok: false; error: ErrorCode };

export const TEMPLATE_CATEGORIES = ['landing', 'portfolio', 'blog', 'store', 'dashboard', 'docs', 'other'] as const;

const forbiddenControls = /[\u0000-\u001F\u007F-\u009F\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/u;
const forbiddenUrlCharacters = /[\s\u0000-\u001F\u007F-\u009F\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/u;
const githubRepoPattern = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:\/tree\/[^?#]{1,200})?\/?$/i;
const releasePattern = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})\/releases\/download\/[\w.-]{1,64}\/[\w.-]{1,128}$/i;
const repositoryPattern = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})\/?$/i;
const tagPattern = /^[a-z0-9][a-z0-9-]{0,23}$/;
const licenses = new Set([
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
]);

const fail = <T>(error: ErrorCode): Result<T> => ({ ok: false, error });
const codePointLength = (value: string) => [...value].length;
const invalidRepoName = (value: string) => value === '.' || value === '..';

export function validateText(
  value: unknown,
  options: { max: number; singleLine: boolean },
): Result<string> {
  if (typeof value !== 'string') return fail('not_string');
  const cleaned = cleanText(value.normalize('NFC').replace(/\r\n?|[\u2028\u2029]/g, '\n')).trim();
  if (cleaned.length === 0) return fail('empty');
  if (codePointLength(cleaned) > options.max) return fail('too_long');
  const lines = cleaned.split('\n').length;
  if ((options.singleLine && lines > 1) || (!options.singleLine && lines > 3)) return fail('too_many_lines');
  if (options.singleLine && /[<>]/.test(cleaned)) return fail('forbidden_char');
  return { ok: true, value: cleaned };
}

export function validateHttpsUrl(value: unknown): Result<string> {
  if (typeof value !== 'string') return fail('not_string');
  if (value.trim().length === 0) return fail('empty');
  if (codePointLength(value) > 300) return fail('too_long');
  if (forbiddenUrlCharacters.test(value)) return fail('forbidden_char');

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return fail('not_https');
  }
  if (url.protocol !== 'https:') return fail('not_https');
  if (url.username || url.password) return fail('userinfo');
  if (!url.hostname) return fail('bad_host');

  const hostname = url.hostname.toLowerCase();
  const bareHostname = hostname.endsWith('.') ? hostname.slice(0, -1) : hostname;
  if (bareHostname === 'localhost' || bareHostname.endsWith('.localhost')) return fail('bad_host');
  if (hostname.startsWith('[') || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return fail('ip_host');
  if (url.href.length > 300) return fail('too_long');
  return { ok: true, value: url.href };
}

export function parseGithubRepoUrl(value: unknown): { owner: string; repo: string } | null {
  if (typeof value !== 'string' || codePointLength(value) > 300 || forbiddenUrlCharacters.test(value)) return null;
  if (/%2e/i.test(value) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(value)) return null;
  const match = githubRepoPattern.exec(value);
  if (!match || invalidRepoName(match[2])) return null;
  return { owner: match[1], repo: match[2] };
}

export function validateReleaseUrl(value: unknown, kind: 'own' | 'curated'): Result<string> {
  const validated = validateHttpsUrl(value);
  if (!validated.ok) return validated;
  const url = new URL(validated.value);
  if (url.hostname !== 'github.com') return fail('bad_host');

  const release = releasePattern.exec(validated.value);
  if (release && !invalidRepoName(release[2])) {
    if (
      kind === 'curated' ||
      (release[1].toLowerCase() === 'muataz94' && release[2].toLowerCase() === 'cue-templates')
    ) {
      return validated;
    }
    return fail('bad_release_url');
  }

  const repository = repositoryPattern.exec(validated.value);
  if (kind === 'curated' && repository && !invalidRepoName(repository[2])) return validated;
  return fail('bad_release_url');
}

export function validateTags(value: unknown): Result<string[]> {
  if (!Array.isArray(value)) return fail('not_array');
  if (value.length > 8) return fail('too_many_tags');
  const seen = new Set<string>();
  for (const tag of value) {
    if (typeof tag !== 'string' || !tagPattern.test(tag)) return fail('bad_tag');
    if (seen.has(tag)) return fail('duplicate_tag');
    seen.add(tag);
  }
  return { ok: true, value: [...value] };
}

export function validateSpdx(value: unknown): Result<string> {
  if (typeof value !== 'string') return fail('not_string');
  if (value.length === 0) return fail('empty');
  if (forbiddenControls.test(value)) return fail('forbidden_char');
  if (!licenses.has(value)) return fail('unknown_license');
  return { ok: true, value };
}

export function validateInstallCommand(value: unknown): Result<string> {
  if (typeof value !== 'string') return fail('not_string');
  if (value.length === 0) return fail('empty');
  if (codePointLength(value) > 300) return fail('too_long');
  if (!/^[\x20-\x7E]+$/.test(value)) return fail('forbidden_char');
  return { ok: true, value };
}
