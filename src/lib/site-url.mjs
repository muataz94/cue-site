// @ts-check
// The site's public origin. The real address is set by the SITE_URL build variable
// (Task 10, Cloudflare); until then every absolute URL uses this placeholder, which
// must never be deployed or indexed. Shared by astro.config.mjs and the tests.

export const DEFAULT_SITE_URL = 'https://cue.example';

/**
 * Normalise SITE_URL to a bare https origin without a trailing slash.
 * An empty or missing value gives DEFAULT_SITE_URL. Anything else that is not a
 * plain https origin (path, query, fragment, credentials) throws.
 * @param {string | undefined} value
 * @returns {string}
 */
export function siteUrl(value) {
  const raw = value === undefined || value.trim() === '' ? DEFAULT_SITE_URL : value.trim();
  if (!raw.startsWith('https://')) throw new Error('SITE_URL must start with https://');
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.pathname !== '/' || url.search !== '' || url.hash !== '' || raw.includes('?') || raw.includes('#')) {
    throw new Error('SITE_URL must be a bare https origin');
  }
  return url.origin;
}
