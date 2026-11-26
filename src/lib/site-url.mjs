// @ts-check
// The site's public origin. SITE_URL remains a test-only override; Workers Builds
// must deploy this exact origin. Shared by astro.config.mjs and the tests.

export const DEFAULT_SITE_URL = 'https://cue.muatazthaaer.workers.dev';
export const PLACEHOLDER_SITE_URL = 'https://cue.example';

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

/**
 * Refuse to deploy a test or placeholder origin from Cloudflare Workers Builds.
 * Local builds and tests may still use SITE_URL overrides.
 * @param {string} site
 * @param {{ WORKERS_CI?: string }} env
 * @returns {string}
 */
export function assertDeploySite(site, env) {
  if (
    env.WORKERS_CI === '1' &&
    (site === PLACEHOLDER_SITE_URL || site !== DEFAULT_SITE_URL)
  ) {
    throw new Error('SITE_URL not deployable');
  }
  return site;
}
