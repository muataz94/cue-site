import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type LockfilePackage = {
  version?: string;
  resolved?: string;
};

type Lockfile = {
  lockfileVersion: number;
  packages: Record<string, LockfilePackage>;
};

type PackageJson = {
  dependencies: Record<string, string>;
};

describe('package-lock.json', () => {
  const lockfile = JSON.parse(
    readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'),
  ) as Lockfile;

  it('uses lockfile version 3', () => {
    expect(lockfile.lockfileVersion).toBe(3);
  });

  it('resolves every package from the official npm registry', () => {
    const resolvedUrls = Object.values(lockfile.packages)
      .map((entry) => entry.resolved)
      .filter((url): url is string => url !== undefined);

    expect(resolvedUrls.length).toBeGreaterThan(0);
    expect(
      resolvedUrls.every((url) => url.startsWith('https://registry.npmjs.org/')),
    ).toBe(true);
  });

  it('pins the recently published XML parser to an exact reviewed version', () => {
    const packageJson = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as PackageJson;

    expect(packageJson.dependencies['fast-xml-parser']).toBe('5.12.1');
    expect(lockfile.packages['node_modules/fast-xml-parser'].version).toBe('5.12.1');
  });

  it('pins the sitemap integration (owner-approved plan item, Task 8) to an exact reviewed version', () => {
    const packageJson = JSON.parse(
      readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as PackageJson;

    expect(packageJson.dependencies['@astrojs/sitemap']).toBe('3.7.6');
    expect(lockfile.packages['node_modules/@astrojs/sitemap'].version).toBe('3.7.6');
  });

  it('adds no install script beyond the two that Astro already brought (esbuild, fsevents)', () => {
    const withScripts = Object.entries(lockfile.packages)
      .filter(([, entry]) => (entry as { hasInstallScript?: boolean }).hasInstallScript === true)
      .map(([name]) => name);
    expect(withScripts).toEqual(['node_modules/esbuild', 'node_modules/fsevents']);
  });
});
