import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type LockfilePackage = {
  resolved?: string;
};

type Lockfile = {
  lockfileVersion: number;
  packages: Record<string, LockfilePackage>;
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
});
