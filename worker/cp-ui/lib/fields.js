// @ts-check
// Owner-editable CP fields, mirrored from admin-items.ts.

const KEYS = Object.freeze({
  prompt: ['categoryOverride'],
  skill: ['displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags', 'licenseSpdx', 'homepageUrl', 'installCommand', 'placeSkillsPage', 'placeHome', 'language', 'pinned', 'sortOrder', 'needsCheck'],
  template: ['slug', 'kind', 'nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'previewUrl', 'downloadUrl', 'downloadBytes', 'licenseSpdx', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'language', 'showFrom', 'hideAfter', 'pinned', 'sortOrder', 'needsCheck'],
});
export const PROMPT_CATEGORIES = Object.freeze(['ugc', 'product', 'portrait', 'asmr', 'wildlife', 'other']);
export const TEMPLATE_CATEGORIES = Object.freeze(['landing', 'portfolio', 'blog', 'store', 'dashboard', 'docs', 'other']);
export const LANGUAGES = Object.freeze(['en_ar', 'en', 'ar']);
export const LICENSES = Object.freeze(['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MPL-2.0', 'GPL-3.0', 'CC-BY-4.0', 'CC0-1.0', 'Unlicense', 'Proprietary-free-use']);
const CHECKBOXES = new Set(['placeSkillsPage', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'pinned']);
const TEXTAREAS = new Set(['descriptionEn', 'descriptionAr', 'descEn', 'descAr', 'installCommand']);
const NUMBERS = new Set(['downloadBytes', 'sortOrder']);
const URLS = new Set(['homepageUrl', 'previewUrl', 'downloadUrl']);
const DATES = new Set(['showFrom', 'hideAfter']);
/** @type {Readonly<Record<string, string>>} */
const LABELS = Object.freeze({ nameEn: 'Name (English)', nameAr: 'Name (Arabic)', descEn: 'Description (English)', descAr: 'Description (Arabic)', descriptionEn: 'Description (English)', descriptionAr: 'Description (Arabic)', placeTemplatesPage: 'Show on the Templates page', placeSkillsPage: 'Show on the Skills page', placeHome: 'Show on the Home page', placeCategory: 'Show on the Category page', placeSearch: 'Search results (no effect until site search exists)', showFrom: 'Show from (UTC)', hideAfter: 'Hide after (UTC)', previewUrl: 'Preview URL', downloadUrl: 'Download URL', downloadBytes: 'Download size (bytes)', homepageUrl: 'Homepage URL', licenseSpdx: 'Licence' });
/** @type {Readonly<Record<string, string>>} */
export const OPTION_LABELS = Object.freeze({ '': '(none)', en_ar: 'English and Arabic', en: 'English only', ar: 'Arabic only' });
// Mirrors the slug rule in worker/src/db.ts (not exported; parity reads the literal from the file).
export const TEMPLATE_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

/** @param {string} kind */
export function descriptors(kind) {
  const keys = kind === 'prompt' ? KEYS.prompt : kind === 'skill' ? KEYS.skill : kind === 'template' ? KEYS.template : [];
  return keys.map((key) => ({
    key, label: Object.hasOwn(LABELS, key) ? LABELS[key] ?? key : key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase()),
    type: CHECKBOXES.has(key) ? 'checkbox' : TEXTAREAS.has(key) ? 'textarea' : NUMBERS.has(key) ? 'number' : URLS.has(key) ? 'url' : DATES.has(key) ? 'datetime' : key === 'tags' || key === 'needsCheck' ? 'tags' : ['categoryOverride', 'kind', 'language', 'licenseSpdx'].includes(key) || (key === 'category' && kind === 'template') ? 'select' : 'text',
    ...(key.endsWith('Ar') ? { ar: true } : {}),
    ...(key === 'slug' || key === 'kind' || key === 'category' ? { requiredHint: true } : {}),
    ...(key === 'descriptionEn' || key === 'descriptionAr' || key === 'descEn' || key === 'descAr' ? { maxlength: 280, rows: 3 } : {}),
    ...(key === 'nameEn' || key === 'nameAr' || key === 'displayName' ? { maxlength: 80 } : {}),
    ...(key === 'installCommand' ? { maxlength: 300 } : {}),
    ...(key === 'categoryOverride' ? { options: ['', ...PROMPT_CATEGORIES] } : {}),
    ...(key === 'category' && kind === 'template' ? { options: TEMPLATE_CATEGORIES } : {}),
    ...(key === 'language' ? { options: LANGUAGES } : {}),
    ...(key === 'kind' ? { options: ['own', 'curated'] } : {}),
    ...(key === 'licenseSpdx' ? { options: ['', ...LICENSES] } : {}),
  }));
}

/** @param {Record<string, unknown>} original @param {Record<string, unknown>} current @param {readonly string[]} keys */
export function changedFields(original, current, keys) {
  /** @type {Record<string, unknown>} */
  const changed = {};
  for (const key of keys) if (JSON.stringify(original[key]) !== JSON.stringify(current[key])) changed[key] = current[key];
  return changed;
}

/** @param {string} text */
export const tagsFromText = (text) => text.split(/[,\n]/).map((part) => part.trim()).filter(Boolean);
/** @param {readonly string[]} tags */
export const tagsToText = (tags) => tags.join(', ');

// Mirrors parseGithubRepoUrl in src/lib/cp/validate.ts for a browser-side hint.
const GITHUB_REPO = /^https:\/\/github\.com\/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:\/tree\/[^?#]{1,200})?\/?$/i;
/** @param {string} value */
export const validGithubRepoUrl = (value) => [...value].length <= 300 && !/[\s\u0000-\u001F\u007F-\u009F\u200B\uFEFF\u202A-\u202E\u2066-\u2069]/u.test(value)
  && !/%2e/i.test(value) && !/(?:^|\/)\.{1,2}(?:\/|$)/.test(value) && GITHUB_REPO.test(value);

const NULLABLE = Object.freeze({
  skill: new Set(['descriptionEn', 'descriptionAr', 'licenseSpdx', 'homepageUrl', 'installCommand']),
  template: new Set(['nameAr', 'descEn', 'descAr', 'previewUrl', 'downloadUrl', 'downloadBytes', 'licenseSpdx', 'showFrom', 'hideAfter']),
});
const REQUIRED = Object.freeze({
  skill: new Set(['displayName', 'category']),
  template: new Set(['slug', 'kind', 'category', 'nameEn']),
});
/** @param {'skill' | 'template'} kind @param {Record<string, unknown>} item @param {Record<string, unknown>} draft */
export function prepareSave(kind, item, draft) {
  const copy = { ...draft };
  for (const key of NULLABLE[kind]) if (typeof copy[key] === 'string' && copy[key].trim() === '') copy[key] = null;
  const fields = changedFields(item, copy, descriptors(kind).map((field) => field.key));
  /** @type {Record<string, string>} */
  const errors = {};
  for (const [key, value] of Object.entries(fields)) {
    if (REQUIRED[kind].has(key) && (value === null || typeof value === 'string' && value.trim() === '')) errors[key] = 'required';
    if (key === 'sortOrder') {
      if (value === null) errors[key] = 'required';
      else if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 9999) errors[key] = 'invalid';
    }
    if (key === 'downloadBytes' && value !== null && (typeof value !== 'number' || !Number.isInteger(value) || value < 1)) errors[key] = 'invalid';
  }
  return { fields, errors };
}
