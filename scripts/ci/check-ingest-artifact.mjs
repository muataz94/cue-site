import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const allowedPaths = new Set(['data/items.json', 'data/heartbeat.txt']);
const allowedFiles = new Set(['items.json', 'heartbeat.txt']);
const categories = new Set(['ugc', 'product', 'portrait', 'asmr', 'wildlife', 'other']);
const itemKeys = [
  'id',
  'title',
  'prompt',
  'model',
  'category',
  'views',
  'publishedAt',
  'url',
  'thumb',
  'hidden',
];
const idPattern = /^[A-Za-z0-9_-]{11}$/u;
const heartbeatPattern = /^\d{4}-(?:0[1-9]|1[0-2])\n$/u;
const maxItemsBytes = 5 * 1024 * 1024;

function rejected(reason) {
  return { ok: false, reason };
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isItem(value) {
  if (!isRecord(value) || Object.keys(value).join(',') !== itemKeys.join(',')) return false;
  if (typeof value.id !== 'string' || !idPattern.test(value.id)) return false;
  return (
    typeof value.title === 'string' &&
    typeof value.prompt === 'string' &&
    (typeof value.model === 'string' || value.model === null) &&
    typeof value.category === 'string' &&
    categories.has(value.category) &&
    typeof value.views === 'number' &&
    Number.isSafeInteger(value.views) &&
    value.views >= 0 &&
    typeof value.publishedAt === 'string' &&
    Number.isFinite(Date.parse(value.publishedAt)) &&
    value.url === `https://www.youtube.com/watch?v=${value.id}` &&
    value.thumb === `https://i.ytimg.com/vi/${value.id}/hqdefault.jpg` &&
    typeof value.hidden === 'boolean'
  );
}

export function checkChangedPaths(paths) {
  if (paths.length === 0) return rejected('empty');
  const seen = new Set();
  for (const path of paths) {
    if (
      typeof path !== 'string' ||
      !allowedPaths.has(path) ||
      path.includes('\\') ||
      path.includes('..') ||
      path.startsWith('/') ||
      seen.has(path)
    ) {
      return rejected('unexpected-path');
    }
    seen.add(path);
  }
  return { ok: true };
}

export function checkItemsText(text) {
  if (typeof text !== 'string') return rejected('invalid-items');
  if (Buffer.byteLength(text, 'utf8') > maxItemsBytes) return rejected('items-too-large');
  if (!text.endsWith('\n') || text.endsWith('\n\n') || text.includes('\r')) {
    return rejected('invalid-items');
  }

  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return rejected('invalid-items');
  }
  if (!Array.isArray(value)) return rejected('invalid-items');

  const ids = new Set();
  for (const item of value) {
    if (!isItem(item) || ids.has(item.id)) return rejected('invalid-items');
    ids.add(item.id);
  }
  return { ok: true };
}

export function checkHeartbeatText(text) {
  return typeof text === 'string' && heartbeatPattern.test(text)
    ? { ok: true }
    : rejected('invalid-heartbeat');
}

export function checkArtifactDir(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return rejected('invalid-artifact');
  }
  if (entries.length === 0) return rejected('empty');

  const names = entries.map((entry) => entry.name).sort();
  for (const entry of entries) {
    if (!allowedFiles.has(entry.name) || !entry.isFile()) {
      return rejected('unexpected-path');
    }
    let text;
    try {
      text = readFileSync(resolve(dir, entry.name), 'utf8');
    } catch {
      return rejected('invalid-artifact');
    }
    const result =
      entry.name === 'items.json' ? checkItemsText(text) : checkHeartbeatText(text);
    if (!result.ok) return result;
  }
  return { ok: true, files: names };
}

function printResult(result) {
  if (result.ok) {
    console.log('ok');
    return 0;
  }
  console.log(result.reason);
  return 1;
}

function cliMain(args) {
  if (args[0] === '--paths') {
    const input = readFileSync(0, 'utf8').replace(/\r\n/gu, '\n');
    const paths = input.split('\n').filter((path) => path.length > 0);
    if (paths.length === 0) {
      console.log('unchanged');
      return 0;
    }
    const result = checkChangedPaths(paths);
    if (!result.ok) return printResult(result);
    console.log('changed');
    return 0;
  }
  if (args.length !== 1) return printResult(rejected('invalid-arguments'));
  return printResult(checkArtifactDir(args[0]));
}

const invokedPath = process.argv[1] === undefined ? '' : resolve(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = cliMain(process.argv.slice(2));
}
