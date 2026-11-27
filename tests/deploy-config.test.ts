import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  DEFAULT_SITE_URL,
  PLACEHOLDER_SITE_URL,
  assertDeploySite,
} from '../src/lib/site-url.mjs';
import { parseRedirectsFile } from './helpers/static-rules';

// A full Astro build can be slow on Windows under load. This timeout applies only to the build hook.
const BUILD_TIMEOUT_MS = 120_000;
// Spawned Astro config imports can be slow on Windows.
const ASTRO_CONFIG_IMPORT_TIMEOUT_MS = 30_000;

const repositoryRoot = dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const fromRoot = (...parts: string[]) => join(repositoryRoot, ...parts);
const read = (...parts: string[]) => readFileSync(fromRoot(...parts), 'utf8');

function expectLfFile(text: string): void {
  expect(text).not.toContain('\r');
  expect(text.endsWith('\n')).toBe(true);
  expect(text.endsWith('\n\n')).toBe(false);
}

beforeAll(() => {
  const astroCli = fileURLToPath(new URL('../node_modules/astro/bin/astro.mjs', import.meta.url));
  const build = spawnSync(process.execPath, [astroCli, 'build'], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  expect(build.status, `${build.stdout}\n${build.stderr}`).toBe(0);
}, BUILD_TIMEOUT_MS);

describe('Cloudflare deploy configuration', () => {
  it('uses the exact static Worker configuration', () => {
    const source = read('wrangler.jsonc');
    expectLfFile(source);
    const config = JSON.parse(source) as Record<string, unknown>;
    expect(Object.keys(config)).toEqual([
      'name',
      'compatibility_date',
      'workers_dev',
      'preview_urls',
      'assets',
      'previews',
    ]);
    expect(config).toEqual({
      name: 'cue',
      compatibility_date: '2026-11-26',
      workers_dev: true,
      preview_urls: true,
      assets: {
        directory: './dist',
        html_handling: 'auto-trailing-slash',
        not_found_handling: '404-page',
      },
      previews: {},
    });
    expect(config.compatibility_date).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    expect(String(config.compatibility_date) <= new Date().toISOString().slice(0, 10)).toBe(true);
    for (const key of ['main', 'routes', 'vars', 'binding', 'run_worker_first', 'account_id']) {
      expect(config).not.toHaveProperty(key);
      expect(config.assets).not.toHaveProperty(key);
    }
    expect(config.previews).toEqual({});
    for (const key of ['assets', 'routes', 'vars']) {
      expect(config.previews).not.toHaveProperty(key);
    }
  });

  it('selects a Node 22 release allowed by package engines', () => {
    const nodeVersion = read('.node-version');
    expect(nodeVersion).toBe('22\n');
    expectLfFile(nodeVersion);
    const packageJson = JSON.parse(read('package.json')) as {
      engines?: { node?: string };
    };
    expect(packageJson.engines?.node).toBe('>=22.23.4 <23');
    expect(Number.parseInt(nodeVersion, 10)).toBe(22);
  });

  it('copies the single root redirect and its destination exists', () => {
    const publicRedirects = read('public', '_redirects');
    expectLfFile(publicRedirects);
    expect(publicRedirects).toBe(
      '# Root goes to the English home (owner decision 74).\n/ /en/ 301\n',
    );
    expect(parseRedirectsFile(publicRedirects)).toEqual([
      { from: '/', to: '/en/', code: 301 },
    ]);
    expect(parseRedirectsFile('# comment\r\n/a /b\r\n')).toEqual([
      { from: '/a', to: '/b', code: 302 },
    ]);
    expect(read('dist', '_redirects')).toBe(publicRedirects);
    for (const rule of parseRedirectsFile(publicRedirects)) {
      expect(existsSync(fromRoot('dist', rule.to.slice(1), 'index.html'))).toBe(true);
    }
  });
});

describe('deploy origin guard', () => {
  it('commits the real workers.dev origin and keeps the placeholder explicit', () => {
    expect(DEFAULT_SITE_URL).toBe('https://cue.muatazthaaer.workers.dev');
    expect(DEFAULT_SITE_URL).toMatch(/^https:\/\/cue\.[a-z0-9-]+\.workers\.dev$/u);
    expect(PLACEHOLDER_SITE_URL).toBe('https://cue.example');
    expect(DEFAULT_SITE_URL).not.toBe(PLACEHOLDER_SITE_URL);
  });

  it('allows local/test origins but requires the exact origin in Workers Builds', () => {
    const other = 'https://other.workers.dev';
    expect(assertDeploySite(DEFAULT_SITE_URL, {})).toBe(DEFAULT_SITE_URL);
    expect(assertDeploySite(other, { WORKERS_CI: '0' })).toBe(other);
    expect(assertDeploySite(DEFAULT_SITE_URL, { WORKERS_CI: '1' })).toBe(DEFAULT_SITE_URL);
    expect(() => assertDeploySite(PLACEHOLDER_SITE_URL, { WORKERS_CI: '1' })).toThrow(
      'SITE_URL not deployable',
    );
    expect(() => assertDeploySite(other, { WORKERS_CI: '1' })).toThrow(
      'SITE_URL not deployable',
    );
  });

  it('wires the guard into the Astro config so a Workers build cannot ship another origin', () => {
    const configUrl = new URL('../astro.config.mjs', import.meta.url).href;
    const loadConfig = (env: NodeJS.ProcessEnv) =>
      spawnSync(
        process.execPath,
        ['--input-type=module', '--eval', `await import(${JSON.stringify(configUrl)});`],
        { cwd: repositoryRoot, encoding: 'utf8', env },
      );
    const baseEnv: NodeJS.ProcessEnv = { ...process.env };
    delete baseEnv.SITE_URL;
    delete baseEnv.WORKERS_CI;
    const real = loadConfig({ ...baseEnv, WORKERS_CI: '1' });
    expect(real.status, `${real.stdout}\n${real.stderr}`).toBe(0);
    for (const override of [PLACEHOLDER_SITE_URL, 'https://other.workers.dev']) {
      const blocked = loadConfig({ ...baseEnv, WORKERS_CI: '1', SITE_URL: override });
      expect(blocked.status, override).not.toBe(0);
      expect(blocked.stderr, override).toContain('SITE_URL not deployable');
    }
    const local = loadConfig({ ...baseEnv, SITE_URL: PLACEHOLDER_SITE_URL });
    expect(local.status, `${local.stdout}\n${local.stderr}`).toBe(0);
  }, ASTRO_CONFIG_IMPORT_TIMEOUT_MS);

  it('rejects the placeholder independently of the default assignment', () => {
    const source = read('src', 'lib', 'site-url.mjs').replace(
      "export const DEFAULT_SITE_URL = 'https://cue.muatazthaaer.workers.dev';",
      "export const DEFAULT_SITE_URL = 'https://cue.example';",
    );
    const probe = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `${source}\ntry { assertDeploySite(PLACEHOLDER_SITE_URL, { WORKERS_CI: '1' }); process.exit(1); } catch (error) { if (error.message !== 'SITE_URL not deployable') process.exit(2); }`,
      ],
      { cwd: repositoryRoot, encoding: 'utf8' },
    );
    expect(probe.status, `${probe.stdout}\n${probe.stderr}`).toBe(0);
  });
});
