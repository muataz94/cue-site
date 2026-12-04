import { createHash } from 'node:crypto';
import {
  closeSync,
  constants,
  fstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Anchored, exact path forms. Nothing else may change in the bot pull request (threat 10).
const allowedPathPattern =
  /^(?:data\/items\.json|data\/heartbeat\.txt|data\/cp\/site\.json|public\/media\/cp\/[0-9a-f]{64}\.(?:webp|png|jpg))$/u;
const mediaNamePattern = /^([0-9a-f]{64})\.(webp|png|jpg)$/u;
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
const maxSiteBytes = 2 * 1024 * 1024;
const maxMediaBytes = 409600;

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
    if (typeof path !== 'string' || !allowedPathPattern.test(path) || seen.has(path)) {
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

// ---- CP site.json: a plain JS mirror of parseCpSite (src/lib/cp/site-data.ts and validate.ts) ----
// The publish job runs no npm and no tsx, so it cannot import the TypeScript validator. tests/check-ingest-artifact.test.ts
// runs one hostile corpus through both and requires this checker to reject every case parseCpSite rejects.

const siteKeys = ['version', 'youtube', 'prompts', 'skills', 'templates'];
const promptKeys = ['id', 'category', 'rev'];
const skillKeys = [
  'id', 'repoOwner', 'repoName', 'displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags', 'licenseSpdx',
  'stars', 'forks', 'pushedAt', 'archived', 'isFork', 'homepageUrl', 'installCommand', 'placeSkillsPage', 'placeHome',
  'language', 'pinned', 'sortOrder', 'rev',
];
const templateKeys = [
  'id', 'slug', 'kind', 'nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'previewUrl', 'downloadUrl',
  'downloadBytes', 'licenseSpdx', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'language',
  'pinned', 'sortOrder', 'media', 'rev',
];
const mediaKeys = ['desktop', 'phone'];
const slotKeys = ['file', 'width', 'height'];
const templateCategories = ['landing', 'portfolio', 'blog', 'store', 'dashboard', 'docs', 'other'];
const languages = ['en_ar', 'en', 'ar'];
const licenses = new Set([
  'MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MPL-2.0', 'GPL-3.0', 'CC-BY-4.0', 'CC0-1.0',
  'Unlicense', 'Proprietary-free-use',
]);
const promptIdPattern = /^[A-Za-z0-9_-]{11}$/u;
const skillIdPattern = /^sk_[0-9A-HJKMNP-TV-Z]{26}$/u;
const templateIdPattern = /^tp_[0-9A-HJKMNP-TV-Z]{26}$/u;
const slugPattern = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/u;
const tagPattern = /^[a-z0-9][a-z0-9-]{0,23}$/u;
const isoSeconds = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u;
const invisible = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/u;
const forbiddenUrl = /[\s\u0000-\u001F\u007F-\u009F\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/u;
const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const githubRepoPattern =
  /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:\/tree\/[^?#]{1,200})?\/?$/i;
const releasePattern =
  /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})\/releases\/download\/[\w.-]{1,64}\/[\w.-]{1,128}$/i;
const repositoryPattern = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})\/?$/i;

const isPlain = (value) =>
  isRecord(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const hasKeys = (value, keys) => isPlain(value) && Object.keys(value).join(',') === keys.join(',');
const isInt = (value, min, max) =>
  typeof value === 'number' && Number.isSafeInteger(value) && !Object.is(value, -0) && value >= min && value <= max;
const codePoints = (value) => [...value].length;

function validText(value, max, singleLine) {
  if (typeof value !== 'string') return false;
  if (value.includes('\t') || loneSurrogate.test(value)) return false;
  if (value.normalize('NFC') !== value || /[\r\u2028\u2029]/u.test(value) || invisible.test(value)) return false;
  if (value.length === 0 || value !== value.trim() || codePoints(value) > max) return false;
  const lines = value.split('\n').length;
  if (singleLine ? lines > 1 : lines > 3) return false;
  return !(singleLine && /[<>]/u.test(value));
}

const nullableText = (value, max, singleLine) => value === null || validText(value, max, singleLine);

function validHttpsUrl(value) {
  if (typeof value !== 'string' || value.trim().length === 0 || codePoints(value) > 300 || forbiddenUrl.test(value)) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) return false;
  const hostname = url.hostname.toLowerCase();
  const bare = hostname.endsWith('.') ? hostname.slice(0, -1) : hostname;
  if (bare === 'localhost' || bare.endsWith('.localhost')) return false;
  if (hostname.startsWith('[') || /^\d{1,3}(?:\.\d{1,3}){3}$/u.test(hostname)) return false;
  return url.href.length <= 300 && url.href === value;
}

function parseGithubRepo(value) {
  if (typeof value !== 'string' || codePoints(value) > 300 || forbiddenUrl.test(value)) return null;
  if (/%2e/i.test(value) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(value)) return null;
  const match = githubRepoPattern.exec(value);
  if (!match || match[2] === '.' || match[2] === '..') return null;
  return { owner: match[1], repo: match[2] };
}

function validRelease(value, kind) {
  if (!validHttpsUrl(value) || new URL(value).hostname !== 'github.com') return false;
  const release = releasePattern.exec(value);
  if (release && release[2] !== '.' && release[2] !== '..') {
    return kind === 'curated' || (release[1].toLowerCase() === 'muataz94' && release[2].toLowerCase() === 'cue-templates');
  }
  const repository = repositoryPattern.exec(value);
  return kind === 'curated' && repository !== null && repository[2] !== '.' && repository[2] !== '..';
}

function validTags(value) {
  if (!Array.isArray(value) || value.length > 8) return false;
  const seen = new Set();
  for (const tag of value) {
    if (typeof tag !== 'string' || !tagPattern.test(tag) || seen.has(tag)) return false;
    seen.add(tag);
  }
  return true;
}

function validTimestamp(value) {
  if (value === null) return true;
  if (typeof value !== 'string' || !isoSeconds.test(value)) return false;
  const time = new Date(value).getTime();
  return !Number.isNaN(time) && new Date(time).toISOString() === `${value.slice(0, -1)}.000Z`;
}

const languageRule = (language, pairs) =>
  pairs.every(([en, ar]) => (en !== null) === (language !== 'ar') && (ar !== null) === (language !== 'en'));

const ascending = (list) => list.every((entry, index) => index === 0 || list[index - 1].id < entry.id);

function validSlot(slot) {
  return (
    hasKeys(slot, slotKeys) && typeof slot.file === 'string' && mediaNamePattern.test(slot.file) &&
    isInt(slot.width, 1, 2560) && isInt(slot.height, 1, 2560)
  );
}

function validPrompt(prompt) {
  return (
    hasKeys(prompt, promptKeys) && typeof prompt.id === 'string' && promptIdPattern.test(prompt.id) &&
    (prompt.category === null || categories.has(prompt.category)) && isInt(prompt.rev, 1, Number.MAX_SAFE_INTEGER)
  );
}

function validSkill(skill) {
  if (!hasKeys(skill, skillKeys)) return false;
  if (typeof skill.id !== 'string' || !skillIdPattern.test(skill.id)) return false;
  if (typeof skill.repoOwner !== 'string' || typeof skill.repoName !== 'string') return false;
  const repo = parseGithubRepo(`https://github.com/${skill.repoOwner}/${skill.repoName}`);
  if (repo === null || repo.owner !== skill.repoOwner || repo.repo !== skill.repoName) return false;
  if (!validText(skill.displayName, 80, true) || !nullableText(skill.descriptionEn, 280, false) || !nullableText(skill.descriptionAr, 280, false)) return false;
  if (typeof skill.category !== 'string' || !tagPattern.test(skill.category) || !validTags(skill.tags)) return false;
  if (skill.licenseSpdx !== null && !(typeof skill.licenseSpdx === 'string' && licenses.has(skill.licenseSpdx))) return false;
  for (const key of ['stars', 'forks']) if (skill[key] !== null && !isInt(skill[key], 0, Number.MAX_SAFE_INTEGER)) return false;
  if (!validTimestamp(skill.pushedAt) || typeof skill.archived !== 'boolean' || typeof skill.isFork !== 'boolean') return false;
  if (skill.homepageUrl !== null && !validHttpsUrl(skill.homepageUrl)) return false;
  if (skill.installCommand !== null) {
    const command = skill.installCommand;
    if (typeof command !== 'string' || command.length === 0 || codePoints(command) > 300 || !/^[\x20-\x7E]+$/u.test(command)) return false;
  }
  for (const key of ['placeSkillsPage', 'placeHome', 'pinned']) if (typeof skill[key] !== 'boolean') return false;
  if (!languages.includes(skill.language) || !isInt(skill.sortOrder, 0, 9999) || !isInt(skill.rev, 1, Number.MAX_SAFE_INTEGER)) return false;
  return languageRule(skill.language, [[skill.descriptionEn, skill.descriptionAr]]);
}

function validTemplate(template) {
  if (!hasKeys(template, templateKeys)) return false;
  if (typeof template.id !== 'string' || !templateIdPattern.test(template.id)) return false;
  if (typeof template.slug !== 'string' || !slugPattern.test(template.slug)) return false;
  if (template.kind !== 'own' && template.kind !== 'curated') return false;
  for (const key of ['nameEn', 'nameAr']) if (!nullableText(template[key], 80, true)) return false;
  for (const key of ['descEn', 'descAr']) if (!nullableText(template[key], 280, false)) return false;
  if (!templateCategories.includes(template.category) || !validTags(template.tags)) return false;
  if (!validHttpsUrl(template.previewUrl) || !validRelease(template.downloadUrl, template.kind)) return false;
  if (template.downloadBytes !== null && !isInt(template.downloadBytes, 1, 2147483648)) return false;
  if (typeof template.licenseSpdx !== 'string' || !licenses.has(template.licenseSpdx)) return false;
  const places = ['placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch'];
  for (const key of [...places, 'pinned']) if (typeof template[key] !== 'boolean') return false;
  if (!languages.includes(template.language) || !isInt(template.sortOrder, 0, 9999) || !isInt(template.rev, 1, Number.MAX_SAFE_INTEGER)) return false;
  if (!hasKeys(template.media, mediaKeys) || !validSlot(template.media.desktop)) return false;
  if (template.media.phone !== null && !validSlot(template.media.phone)) return false;
  if (!languageRule(template.language, [[template.nameEn, template.nameAr], [template.descEn, template.descAr]])) return false;
  if (!places.some((key) => template[key])) return false;
  const isFile = /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(template.downloadUrl);
  return isFile === (template.downloadBytes !== null);
}

export function checkCpSiteText(text) {
  if (typeof text !== 'string') return rejected('invalid-cp');
  if (text.length > maxSiteBytes || Buffer.byteLength(text, 'utf8') > maxSiteBytes) return rejected('cp-too-large');
  if (text.charCodeAt(0) === 0xfeff || text.includes('\r') || !text.endsWith('\n') || text.endsWith('\n\n')) {
    return rejected('invalid-cp');
  }
  let site;
  try {
    site = JSON.parse(text);
  } catch {
    return rejected('invalid-cp');
  }
  if (!hasKeys(site, siteKeys) || site.version !== 1) return rejected('invalid-cp');
  if (!hasKeys(site.youtube, ['autoPublish']) || typeof site.youtube.autoPublish !== 'boolean') return rejected('invalid-cp');
  for (const key of ['prompts', 'skills', 'templates']) if (!Array.isArray(site[key])) return rejected('invalid-cp');
  if (!site.prompts.every(validPrompt) || !site.skills.every(validSkill) || !site.templates.every(validTemplate)) {
    return rejected('invalid-cp');
  }
  // Strictly ascending ids give both the canonical order and uniqueness.
  if (!ascending(site.prompts) || !ascending(site.skills) || !ascending(site.templates)) return rejected('invalid-cp');
  const repos = new Set();
  const routes = new Set();
  for (const skill of site.skills) {
    const repoKey = `${skill.repoOwner.toLowerCase()}/${skill.repoName.toLowerCase()}`;
    const routeKey = `${skill.repoOwner.toLowerCase()}-${skill.repoName.toLowerCase()}`;
    if (repos.has(repoKey) || routes.has(routeKey)) return rejected('invalid-cp');
    repos.add(repoKey);
    routes.add(routeKey);
  }
  const slugs = new Set();
  for (const template of site.templates) {
    if (slugs.has(template.slug)) return rejected('invalid-cp');
    slugs.add(template.slug);
  }
  // Canonical bytes: the same text serializeCpSite would write for this value.
  if (`${JSON.stringify(site, null, 2)}\n` !== text) return rejected('invalid-cp');
  return { ok: true };
}

// ---- CP media: a plain JS mirror of worker/src/image-meta.ts ----

const markup = ['<svg', '<script', '<html', '<!doctype', '<iframe'];
const u16be = (bytes, offset) => (bytes[offset] ?? 0) * 256 + (bytes[offset + 1] ?? 0);
const u32be = (bytes, offset) =>
  (bytes[offset] ?? 0) * 16777216 + (bytes[offset + 1] ?? 0) * 65536 + (bytes[offset + 2] ?? 0) * 256 + (bytes[offset + 3] ?? 0);
const u32le = (bytes, offset) =>
  (bytes[offset] ?? 0) + (bytes[offset + 1] ?? 0) * 256 + (bytes[offset + 2] ?? 0) * 65536 + (bytes[offset + 3] ?? 0) * 16777216;
const ascii = (bytes, offset, value) => [...value].every((char, index) => bytes[offset + index] === char.charCodeAt(0));
const sized = (ext, width, height) =>
  width < 1 || height < 1 || width > 2560 || height > 2560 ? null : { ext, width, height };

function sniffPng(bytes) {
  if (bytes.length < 45 || u32be(bytes, 8) !== 13 || !ascii(bytes, 12, 'IHDR')) return null;
  let iend = -1;
  for (let index = 8; index <= bytes.length - 12; index += 1) {
    if (u32be(bytes, index) === 0 && ascii(bytes, index + 4, 'IEND')) iend = index;
  }
  return iend === bytes.length - 12 ? sized('png', u32be(bytes, 16), u32be(bytes, 20)) : null;
}

function sniffJpeg(bytes) {
  let eoi = -1;
  for (let index = 2; index < bytes.length - 1; index += 1) if (bytes[index] === 255 && bytes[index + 1] === 217) eoi = index;
  if (eoi !== bytes.length - 2) return null;
  let offset = 2;
  while (offset < eoi) {
    if (bytes[offset] !== 255) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === undefined) return null;
    const length = u16be(bytes, offset + 2);
    if (length < 2 || offset + 2 + length > bytes.length) return null;
    if (marker >= 192 && marker <= 207 && marker !== 196 && marker !== 200 && marker !== 204) {
      return sized('jpg', u16be(bytes, offset + 7), u16be(bytes, offset + 5));
    }
    offset += 2 + length;
  }
  return null;
}

function sniffWebp(bytes) {
  if (bytes.length < 20 || u32le(bytes, 4) !== bytes.length - 8) return null;
  if (ascii(bytes, 12, 'VP8X')) {
    if (bytes.length < 30 || ((bytes[20] ?? 0) & 2) !== 0) return null;
    const width = 1 + (bytes[24] ?? 0) + ((bytes[25] ?? 0) << 8) + ((bytes[26] ?? 0) << 16);
    const height = 1 + (bytes[27] ?? 0) + ((bytes[28] ?? 0) << 8) + ((bytes[29] ?? 0) << 16);
    return sized('webp', width, height);
  }
  if (ascii(bytes, 12, 'VP8L')) {
    if (bytes.length < 25 || bytes[20] !== 47) return null;
    const width = 1 + (bytes[21] ?? 0) + (((bytes[22] ?? 0) & 63) << 8);
    const height = 1 + (((bytes[22] ?? 0) & 192) >> 6) + ((bytes[23] ?? 0) << 2) + (((bytes[24] ?? 0) & 15) << 10);
    return sized('webp', width, height);
  }
  if (ascii(bytes, 12, 'VP8 ')) {
    if (bytes.length < 30 || bytes[23] !== 157 || bytes[24] !== 1 || bytes[25] !== 42) return null;
    return sized('webp', ((bytes[26] ?? 0) | ((bytes[27] ?? 0) << 8)) & 16383, ((bytes[28] ?? 0) | ((bytes[29] ?? 0) << 8)) & 16383);
  }
  return null;
}

// Returns { ext, width, height } for a clean png, jpeg or webp, else null.
function sniffMedia(bytes) {
  if (bytes.length < 1 || bytes.length > maxMediaBytes) return null;
  const lowered = Buffer.from(bytes).toString('latin1').toLowerCase();
  if (markup.some((pattern) => lowered.includes(pattern))) return null;
  if (bytes.length >= 8 && bytes[0] === 137 && ascii(bytes, 1, 'PNG') && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10) {
    return sniffPng(bytes);
  }
  if (bytes[0] === 255 && bytes[1] === 216) return sniffJpeg(bytes);
  if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) return sniffWebp(bytes);
  return null;
}

function referencedMedia(siteText) {
  const site = JSON.parse(siteText);
  const files = new Map();
  for (const template of site.templates) {
    for (const slot of [template.media.desktop, template.media.phone]) {
      if (slot !== null) files.set(slot.file, slot);
    }
  }
  return files;
}

// Opens `path` once and does every check on that handle (no stat-then-read race, no symlink followed where the
// platform has O_NOFOLLOW). Returns { bytes } for a regular file of at most `maxBytes`, { tooLarge: true } for a
// bigger one, and null for anything else (missing, not a regular file, a symlink, unreadable).
export function readRegularFile(path, maxBytes) {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  } catch {
    return null;
  }
  try {
    const info = fstatSync(fd);
    if (!info.isFile()) return null;
    if (info.size > maxBytes) return { tooLarge: true };
    // Bounded read from the same handle: a file that grows after fstat is still caught.
    const buffer = Buffer.alloc(maxBytes + 1);
    let length = 0;
    for (;;) {
      const read = readSync(fd, buffer, length, buffer.length - length, null);
      if (read === 0) break;
      length += read;
      if (length > maxBytes) return { tooLarge: true };
    }
    return { bytes: buffer.subarray(0, length) };
  } catch {
    return null;
  } finally {
    closeSync(fd);
  }
}

function checkCpPart(directory) {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return rejected('invalid-artifact');
  }
  let hasSite = false;
  let hasMedia = false;
  for (const entry of entries) {
    if (entry.name === 'site.json' && entry.isFile()) hasSite = true;
    else if (entry.name === 'media' && entry.isDirectory()) hasMedia = true;
    else return rejected('unexpected-path');
  }
  if (!hasSite) return rejected('invalid-cp');

  const sitePath = join(directory, 'site.json');
  const siteFile = readRegularFile(sitePath, maxSiteBytes);
  if (siteFile === null) return rejected('invalid-artifact');
  if ('tooLarge' in siteFile) return rejected('cp-too-large');
  const siteText = siteFile.bytes.toString('utf8');
  const site = checkCpSiteText(siteText);
  if (!site.ok) return site;
  const wanted = referencedMedia(siteText);

  let mediaEntries = [];
  if (hasMedia) {
    try {
      mediaEntries = readdirSync(join(directory, 'media'), { withFileTypes: true });
    } catch {
      return rejected('invalid-artifact');
    }
  }
  for (const entry of mediaEntries) {
    if (!entry.isFile() || !mediaNamePattern.test(entry.name)) return rejected('unexpected-path');
  }
  const present = new Set(mediaEntries.map((entry) => entry.name));
  if (present.size !== wanted.size || [...wanted.keys()].some((name) => !present.has(name))) return rejected('invalid-cp');

  for (const [name, slot] of wanted) {
    const path = join(directory, 'media', name);
    const match = mediaNamePattern.exec(name);
    if (match === null) return rejected('invalid-cp');
    const mediaFile = readRegularFile(path, maxMediaBytes);
    if (mediaFile === null || 'tooLarge' in mediaFile) return rejected('invalid-cp');
    const bytes = mediaFile.bytes;
    if (createHash('sha256').update(bytes).digest('hex') !== match[1]) return rejected('invalid-cp');
    const sniffed = sniffMedia(bytes);
    if (sniffed === null || sniffed.ext !== match[2] || sniffed.width !== slot.width || sniffed.height !== slot.height) {
      return rejected('invalid-cp');
    }
  }
  return { ok: true };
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
    if (entry.name === 'cp' && entry.isDirectory()) {
      const result = checkCpPart(resolve(dir, 'cp'));
      if (!result.ok) return result;
      continue;
    }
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

function readIfPresent(path) {
  try {
    return readFileSync(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function visibleCount(items, site) {
  const seed = site.youtube.autoPublish === false && site.prompts.length === 0 && site.skills.length === 0 && site.templates.length === 0;
  const approved = new Set(site.prompts.map((prompt) => prompt.id));
  return items.filter((item) => item.hidden === false && (seed || site.youtube.autoPublish || approved.has(item.id))).length;
}

// Validates the artifact, copies it into the checkout at `root`, and writes the changed paths (NUL separated, sorted)
// to `listFile`. Nothing is written when the artifact or public/media/cp is not acceptable.
export function applyArtifact(artifactDir, root, listFile) {
  const checked = checkArtifactDir(artifactDir);
  if (!checked.ok) return checked;
  const absolute = (relative) => join(root, ...relative.split('/'));

  const plan = [];
  for (const name of ['items.json', 'heartbeat.txt']) {
    const bytes = readIfPresent(join(artifactDir, name));
    if (bytes !== null) plan.push({ relative: `data/${name}`, bytes });
  }
  const removals = [];
  if (checked.files.includes('cp')) {
    plan.push({ relative: 'data/cp/site.json', bytes: readFileSync(join(artifactDir, 'cp', 'site.json')) });
    const wanted = new Set();
    const mediaDirectory = join(artifactDir, 'cp', 'media');
    let artifactMedia = [];
    try {
      artifactMedia = readdirSync(mediaDirectory);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    for (const name of artifactMedia) {
      wanted.add(name);
      plan.push({ relative: `public/media/cp/${name}`, bytes: readFileSync(join(mediaDirectory, name)) });
    }
    let existing = [];
    try {
      existing = readdirSync(absolute('public/media/cp'), { withFileTypes: true });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    for (const entry of existing) {
      if (!entry.isFile() || !mediaNamePattern.test(entry.name)) return rejected('unexpected-path');
      if (!wanted.has(entry.name)) removals.push(`public/media/cp/${entry.name}`);
    }
  }

  const changed = [...removals];
  for (const { relative, bytes } of plan) {
    const current = readIfPresent(absolute(relative));
    if (current === null || !current.equals(bytes)) changed.push(relative);
  }
  changed.sort();
  if (changed.length > 0) {
    const allowed = checkChangedPaths(changed);
    if (!allowed.ok) return allowed;
  }

  try {
    const next = (relative) => plan.find((entry) => entry.relative === relative)?.bytes ?? readIfPresent(absolute(relative));
    const mainItems = readRegularFile(absolute('data/items.json'), maxItemsBytes);
    const mainSite = readRegularFile(absolute('data/cp/site.json'), maxSiteBytes);
    if (mainItems === null || mainItems.tooLarge || mainSite === null || mainSite.tooLarge) return rejected('would-empty-site');
    const todayItems = JSON.parse(mainItems.bytes.toString('utf8'));
    const todaySite = JSON.parse(mainSite.bytes.toString('utf8'));
    const nextItems = JSON.parse(next('data/items.json').toString('utf8'));
    const nextSite = JSON.parse(next('data/cp/site.json').toString('utf8'));
    if (visibleCount(todayItems, todaySite) > 0 && visibleCount(nextItems, nextSite) === 0) return rejected('would-empty-site');
  } catch {
    return rejected('would-empty-site');
  }

  for (const { relative, bytes } of plan) {
    if (!changed.includes(relative)) continue;
    mkdirSync(dirname(absolute(relative)), { recursive: true });
    writeFileSync(absolute(relative), bytes);
  }
  for (const relative of removals) rmSync(absolute(relative));
  writeFileSync(listFile, changed.map((path) => `${path}\0`).join(''));
  return { ok: true, changed };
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
  if (args[0] === '--apply') {
    if (args.length !== 3) return printResult(rejected('invalid-arguments'));
    try {
      return printResult(applyArtifact(resolve(args[1]), process.cwd(), resolve(args[2])));
    } catch {
      return printResult(rejected('apply-failed'));
    }
  }
  if (args.length !== 1) return printResult(rejected('invalid-arguments'));
  return printResult(checkArtifactDir(args[0]));
}

const invokedPath = process.argv[1] === undefined ? '' : resolve(process.argv[1]);
if (invokedPath === fileURLToPath(import.meta.url)) {
  process.exitCode = cliMain(process.argv.slice(2));
}
