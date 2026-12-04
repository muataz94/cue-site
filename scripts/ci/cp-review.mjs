import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const NON_URL_KEYS = Object.freeze({
  top: new Set(['version', 'youtube', 'prompts', 'skills', 'templates']),
  youtube: new Set(['autoPublish']),
  prompts: new Set(['id', 'category', 'rev']),
  skills: new Set(['id', 'displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags', 'licenseSpdx', 'stars', 'forks', 'pushedAt', 'archived', 'isFork', 'placeSkillsPage', 'placeHome', 'language', 'pinned', 'sortOrder', 'rev']),
  templates: new Set(['id', 'slug', 'kind', 'nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'downloadBytes', 'licenseSpdx', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'language', 'pinned', 'sortOrder', 'rev']),
});

// Non-URL keys whose JSON type may change, only null <-> number|string: dates, counts, ordering and category.
export const TYPE_FLEX_KEYS = Object.freeze(new Set(['stars', 'forks', 'pushedAt', 'downloadBytes', 'sortOrder', 'rev', 'category']));

const kinds = ['prompts', 'skills', 'templates'];
const topKeys = ['version', 'youtube', ...kinds];
// Every scheme:// match contains //, so the scheme part is dropped: it made the scan quadratic (D-1).
const textUrl = /\/\/|\bwww\./i;
const mediaPath = /(?:^|[\s"'(])(?:[\w.-]+\/)+[\w.-]+\.(?:avif|gif|jpe?g|png|svg|webp|mp4|webm)(?:$|[?#\s"')])/i;
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const nonEmpty = (value) => value !== null && value !== '' && value !== undefined;

function parseSite(text) {
  let site;
  try { site = JSON.parse(text); } catch { return { error: 'parse_failed' }; }
  if (!isObject(site) || topKeys.some((key) => !(key in site)) || Object.keys(site).some((key) => !NON_URL_KEYS.top.has(key))) return { error: 'unknown_shape' };
  if (!isObject(site.youtube) || Object.keys(site.youtube).some((key) => !NON_URL_KEYS.youtube.has(key))) return { error: 'unknown_shape' };
  for (const kind of kinds) if (!Array.isArray(site[kind])) return { error: 'unknown_shape' };
  return { site };
}

function entities(site, kind) {
  const found = new Map();
  for (const entity of site[kind]) {
    if (!isObject(entity) || typeof entity.id !== 'string') return { error: 'unknown_shape' };
    if (found.has(entity.id)) return { error: 'duplicate_id' };
    found.set(entity.id, entity);
  }
  return { found };
}

function hasTextUrl(value) {
  if (typeof value === 'string') return textUrl.test(value) || mediaPath.test(value);
  if (Array.isArray(value)) return value.some(hasTextUrl);
  if (isObject(value)) return Object.values(value).some(hasTextUrl);
  return false;
}

function urlChanged(kind, base, head) {
  for (const [key, value] of Object.entries(head)) {
    if (NON_URL_KEYS[kind].has(key)) continue;
    const before = base !== undefined && Object.hasOwn(base, key) ? base[key] : undefined;
    if (JSON.stringify(before) !== JSON.stringify(value) && nonEmpty(value)) return true;
  }
  return false;
}

const typeOf = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);
const flexOk = (a, b) => (a === 'null' || b === 'null') && ['null', 'number', 'string'].includes(a) && ['null', 'number', 'string'].includes(b);

// Per field: a URL counts only in a new or changed non-URL value; a type change outside TYPE_FLEX_KEYS fails closed.
function textReasons(kind, base, head) {
  const found = [];
  for (const [key, value] of Object.entries(head)) {
    if (!NON_URL_KEYS[kind].has(key)) continue;
    const had = base !== undefined && Object.hasOwn(base, key);
    if (had && JSON.stringify(base[key]) === JSON.stringify(value)) continue;
    if (had && typeOf(base[key]) !== typeOf(value) && !(TYPE_FLEX_KEYS.has(key) && flexOk(typeOf(base[key]), typeOf(value)))) found.push('unknown_shape');
    if (hasTextUrl(value)) found.push('url_in_text');
  }
  return found;
}

function visible(items, site) {
  const approved = new Set(site.prompts.map((prompt) => prompt.id));
  return items.filter((item) => isObject(item) && item.hidden === false && (site.youtube.autoPublish || approved.has(String(item.id)))).length;
}

export function reviewReasons({ baseSiteText, headSiteText, baseItemsText, headItemsText }) {
  if (baseSiteText === headSiteText && baseItemsText === headItemsText) return [];
  const baseParsed = parseSite(baseSiteText);
  const headParsed = parseSite(headSiteText);
  const reasons = new Set();
  if (baseParsed.site?.youtube?.autoPublish !== headParsed.site?.youtube?.autoPublish) reasons.add('gate_changed');
  for (const parsed of [baseParsed, headParsed]) if (parsed.error) reasons.add(parsed.error);
  if (reasons.size) return [...reasons].sort();
  for (const kind of kinds) {
    const baseEntities = entities(baseParsed.site, kind);
    const headEntities = entities(headParsed.site, kind);
    for (const listed of [baseEntities, headEntities]) if (listed.error) reasons.add(listed.error);
    if (reasons.size) return [...reasons].sort();
    for (const [id, head] of headEntities.found) {
      const base = baseEntities.found.get(id);
      if (urlChanged(kind, base, head)) reasons.add(base === undefined ? 'url_added' : 'url_changed');
      for (const reason of textReasons(kind, base, head)) reasons.add(reason);
    }
  }
  let baseItems;
  let headItems;
  try { baseItems = JSON.parse(baseItemsText); headItems = JSON.parse(headItemsText); } catch { reasons.add('items_unreadable'); }
  if (!Array.isArray(baseItems) || !Array.isArray(headItems)) reasons.add('items_unreadable');
  if (!reasons.has('items_unreadable')) {
    const today = visible(baseItems, baseParsed.site);
    const next = visible(headItems, headParsed.site);
    if (today >= 4 && next < Math.ceil(today / 2)) reasons.add('shrink');
  }
  return [...reasons].sort();
}

function readText(path, optional = false) {
  let fd;
  try { fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); } catch (error) {
    if (optional && error?.code === 'ENOENT') return undefined;
    return null;
  }
  try {
    const info = fstatSync(fd);
    if (!info.isFile()) return null;
    const bytes = Buffer.alloc(info.size);
    if (readSync(fd, bytes, 0, bytes.length, 0) !== bytes.length) return null;
    return bytes.toString('utf8');
  } catch { return null; } finally { closeSync(fd); }
}

export function cliMain(args = process.argv.slice(2), log = console) {
  if (args.length !== 3) return 2;
  const [baseSite, baseItems, artifact] = args;
  const baseSiteText = readText(baseSite);
  const baseItemsText = readText(baseItems);
  const headSiteText = readText(join(artifact, 'cp', 'site.json'), true);
  const headItemsText = readText(join(artifact, 'items.json'), true);
  let reasons;
  try {
    reasons = baseSiteText === null || baseItemsText === null || headSiteText === null || headItemsText === null
      ? ['parse_failed']
      : reviewReasons({ baseSiteText, headSiteText: headSiteText ?? baseSiteText, baseItemsText, headItemsText: headItemsText ?? baseItemsText });
  } catch { reasons = ['internal_error']; }
  for (const reason of reasons) log.error(`REVIEW cp-review: ${reason}`);
  log.log(reasons.length === 0 ? 'auto' : 'review');
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = cliMain();
