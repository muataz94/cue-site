import { validateReleaseUrl } from '../../src/lib/cp/validate';
import { boundedFetch } from './http';

export type ReleaseResult = { ok: true; bytes: number } | { ok: false; code: 'validation_failed' | 'upstream_unavailable'; field?: 'not_found' | 'not_a_release_asset' };
const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

export async function fetchReleaseAssetSize(fetchFn: typeof fetch, downloadUrl: unknown, kind: 'own' | 'curated'): Promise<ReleaseResult> {
  const validated = validateReleaseUrl(downloadUrl, kind);
  if (!validated.ok) return { ok: false, code: 'validation_failed', field: 'not_a_release_asset' };
  const matched = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})\/releases\/download\/([\w.-]{1,64})\/([\w.-]{1,128})$/.exec(validated.value);
  if (matched === null) return { ok: false, code: 'validation_failed', field: 'not_a_release_asset' };
  const owner = matched[1];
  const repo = matched[2];
  const tag = matched[3];
  const asset = matched[4];
  if (owner === undefined || repo === undefined || tag === undefined || asset === undefined) return { ok: false, code: 'validation_failed', field: 'not_a_release_asset' };
  const fetched = await boundedFetch(fetchFn, `https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`, {
    maxBytes: 262144,
    timeoutMs: 5000,
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'cue-cp', 'X-GitHub-Api-Version': '2022-11-28' },
  });
  if (!fetched.ok) return { ok: false, code: 'upstream_unavailable' };
  if (fetched.status === 404) return { ok: false, code: 'validation_failed', field: 'not_found' };
  if (fetched.status !== 200) return { ok: false, code: 'upstream_unavailable' };
  let parsed: unknown;
  try { parsed = JSON.parse(fetched.text); } catch { return { ok: false, code: 'upstream_unavailable' }; }
  if (!plain(parsed) || !Array.isArray(parsed.assets)) return { ok: false, code: 'upstream_unavailable' };
  for (const value of parsed.assets) {
    if (plain(value) && value.name === asset) {
      return typeof value.size === 'number' && Number.isSafeInteger(value.size) && value.size >= 1 && value.size <= 2147483648
        ? { ok: true, bytes: value.size } : { ok: false, code: 'upstream_unavailable' };
    }
  }
  return { ok: false, code: 'validation_failed', field: 'not_found' };
}
