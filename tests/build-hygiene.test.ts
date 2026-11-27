import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

// Task 12 characterisation suite: the build already ships no source maps,
// environment files or secret-shaped text; these checks keep it that way.

// A full Astro build can be slow on Windows under load. This timeout applies only to the build hook.
const BUILD_TIMEOUT_MS = 120_000;

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const distRoot = join(repositoryRoot, 'dist');
const textExtensions = new Set(['.html', '.js', '.css', '.xml', '.txt', '.json', '.svg']);
const textNames = new Set(['_headers', '_redirects']);
const secretPatterns: RegExp[] = [
  /ghp_[A-Za-z0-9]{36}/u,
  /github_pat_[A-Za-z0-9_]{20,}/u,
  /AKIA[0-9A-Z]{16}/u,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/u,
];

function filesBelow(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? filesBelow(path) : [path];
  });
}

const isText = (file: string): boolean =>
  textExtensions.has(extname(file).toLowerCase()) || textNames.has(basename(file));

beforeAll(() => {
  const astroCli = join(repositoryRoot, 'node_modules', 'astro', 'bin', 'astro.mjs');
  const args = [astroCli, 'build'];
  const build = spawnSync(process.execPath, args, {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  const details = [
    'site build must succeed before build hygiene checks',
    `spawn: ${JSON.stringify([process.execPath, ...args])}`,
    `node: ${process.version}`,
    `error: ${build.error?.message ?? 'none'}`,
    `stdout: ${build.stdout}`,
    `stderr: ${build.stderr}`,
  ].join('\n');
  expect(build.status, details).toBe(0);
}, BUILD_TIMEOUT_MS);

describe('build hygiene', () => {
  it('ships no source map file and no environment file', () => {
    const files = filesBelow(distRoot);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const name = relative(distRoot, file);
      expect(file.toLowerCase().endsWith('.map'), name).toBe(false);
      expect(basename(file).toLowerCase().startsWith('.env'), name).toBe(false);
    }
  });

  it('has no sourceMappingURL comment in any script or stylesheet', () => {
    for (const file of filesBelow(distRoot)) {
      if (!['.js', '.css'].includes(extname(file).toLowerCase())) continue;
      expect(readFileSync(file, 'utf8'), relative(distRoot, file)).not.toContain('sourceMappingURL');
    }
  });

  it('has no secret-shaped text in any text file', () => {
    let checked = 0;
    for (const file of filesBelow(distRoot)) {
      if (!isText(file)) continue;
      checked += 1;
      const text = readFileSync(file, 'utf8');
      for (const pattern of secretPatterns) {
        // Report only the file and rule, never the matched text.
        expect(pattern.test(text), `${relative(distRoot, file)} ${String(pattern)}`).toBe(false);
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('keeps the Astro settings that stop inlining and source maps', () => {
    const config = readFileSync(join(repositoryRoot, 'astro.config.mjs'), 'utf8');
    expect(config).toContain("inlineStylesheets: 'never'");
    expect(config).toContain('assetsInlineLimit: 0');
    expect(config).toContain('sourcemap: false');
  });
});
