import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type PackageJson = {
  engines?: {
    node?: string;
  };
};

describe('package.json', () => {
  const packageJson = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  ) as PackageJson;

  it('restricts engines.node to Node 22', () => {
    expect(packageJson.engines?.node).toBe('>=22.23.4 <23');
  });
});
