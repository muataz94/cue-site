import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const defaultDataDirectory = new URL('../data/', import.meta.url);

export function heartbeatText(now: Date): string {
  const year = now.getUTCFullYear().toString().padStart(4, '0');
  const month = (now.getUTCMonth() + 1).toString().padStart(2, '0');
  return `${year}-${month}\n`;
}

export function cliMain(
  now: Date = new Date(),
  dataDir: URL = defaultDataDirectory,
): number {
  const path = fileURLToPath(new URL('heartbeat.txt', dataDir));
  const expected = heartbeatText(now);

  try {
    try {
      if (readFileSync(path, 'utf8') === expected) {
        console.log('heartbeat: no change');
        return 0;
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }

    writeFileSync(path, expected, 'utf8');
    console.log('heartbeat: updated');
    return 0;
  } catch {
    console.error('ERROR heartbeat: write-failed');
    return 1;
  }
}

const invokedPath = process.argv[1] === undefined ? '' : resolve(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = cliMain();
}
