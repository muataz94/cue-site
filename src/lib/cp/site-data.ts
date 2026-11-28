import {
  TEMPLATE_CATEGORIES,
  parseGithubRepoUrl,
  validateHttpsUrl,
  validateInstallCommand,
  validateReleaseUrl,
  validateSpdx,
  validateTags,
  validateText,
  type ErrorCode,
  type Result,
} from './validate';

// Export contract for data/cp/site.json (Task 13b). Pure: no I/O, no globals beyond TextEncoder.
// Every string in a CpSite is untrusted and must be rendered as text only.

export const CP_SITE_MAX_BYTES = 2 * 1024 * 1024;

export const PROMPT_CATEGORIES = ['ugc', 'product', 'portrait', 'asmr', 'wildlife', 'other'] as const;
export type PromptCategory = (typeof PROMPT_CATEGORIES)[number];
export type CpLanguage = 'en_ar' | 'en' | 'ar';

export type CpPrompt = { id: string; category: PromptCategory | null; rev: number };

export type CpSkill = {
  id: string;
  repoOwner: string;
  repoName: string;
  displayName: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  category: string;
  tags: string[];
  licenseSpdx: string | null;
  stars: number | null;
  forks: number | null;
  pushedAt: string | null;
  archived: boolean;
  isFork: boolean;
  homepageUrl: string | null;
  installCommand: string | null;
  placeSkillsPage: boolean;
  placeHome: boolean;
  language: CpLanguage;
  pinned: boolean;
  sortOrder: number;
  rev: number;
};

export type CpMedia = { file: string; width: number; height: number };

export type CpTemplate = {
  id: string;
  slug: string;
  kind: 'own' | 'curated';
  nameEn: string | null;
  nameAr: string | null;
  descEn: string | null;
  descAr: string | null;
  category: (typeof TEMPLATE_CATEGORIES)[number];
  tags: string[];
  previewUrl: string;
  downloadUrl: string;
  downloadBytes: number | null;
  licenseSpdx: string;
  placeTemplatesPage: boolean;
  placeHome: boolean;
  placeCategory: boolean;
  placeSearch: boolean;
  language: CpLanguage;
  pinned: boolean;
  sortOrder: number;
  media: { desktop: CpMedia; phone: CpMedia | null };
  rev: number;
};

export type CpSite = {
  version: 1;
  youtube: { autoPublish: boolean };
  prompts: CpPrompt[];
  skills: CpSkill[];
  templates: CpTemplate[];
};

export type CpSiteErrorCode =
  | 'not_text'
  | 'too_large'
  | 'bad_encoding'
  | 'bad_json'
  | 'not_canonical'
  | 'bad_type'
  | 'unknown_key'
  | 'missing_key'
  | 'bad_version'
  | 'bad_id'
  | 'duplicate'
  | 'invalid_field'
  | 'rule_failed';

const MESSAGES: Record<CpSiteErrorCode, string> = {
  not_text: 'CP site data must be a string.',
  too_large: 'CP site data is larger than the size cap.',
  bad_encoding: 'CP site data must be LF-only UTF-8 text with one final LF and no BOM.',
  bad_json: 'CP site data is not valid JSON.',
  not_canonical: 'CP site data is not in canonical form.',
  bad_type: 'A value has the wrong type.',
  unknown_key: 'An object has a key that is not in the schema.',
  missing_key: 'A required key is missing.',
  bad_version: 'Unsupported CP site data version.',
  bad_id: 'An id has the wrong format.',
  duplicate: 'A value that must be unique appears twice.',
  invalid_field: 'A field failed validation.',
  rule_failed: 'A cross-field rule failed.',
};

export class CpSiteError extends Error {
  readonly code: CpSiteErrorCode;
  readonly path: string;
  declare readonly cause?: ErrorCode;

  constructor(code: CpSiteErrorCode, path: string, cause?: ErrorCode) {
    super(MESSAGES[code]);
    this.name = 'CpSiteError';
    this.code = code;
    this.path = path;
    if (cause !== undefined) {
      Object.defineProperty(this, 'cause', { value: cause, enumerable: true, writable: false, configurable: true });
    }
  }
}

const fail = (code: CpSiteErrorCode, path: string, cause?: ErrorCode): never => {
  throw new CpSiteError(code, path, cause);
};

const SITE_KEYS = ['version', 'youtube', 'prompts', 'skills', 'templates'] as const;
const YOUTUBE_KEYS = ['autoPublish'] as const;
const PROMPT_KEYS = ['id', 'category', 'rev'] as const;
const SKILL_KEYS = [
  'id',
  'repoOwner',
  'repoName',
  'displayName',
  'descriptionEn',
  'descriptionAr',
  'category',
  'tags',
  'licenseSpdx',
  'stars',
  'forks',
  'pushedAt',
  'archived',
  'isFork',
  'homepageUrl',
  'installCommand',
  'placeSkillsPage',
  'placeHome',
  'language',
  'pinned',
  'sortOrder',
  'rev',
] as const;
const TEMPLATE_KEYS = [
  'id',
  'slug',
  'kind',
  'nameEn',
  'nameAr',
  'descEn',
  'descAr',
  'category',
  'tags',
  'previewUrl',
  'downloadUrl',
  'downloadBytes',
  'licenseSpdx',
  'placeTemplatesPage',
  'placeHome',
  'placeCategory',
  'placeSearch',
  'language',
  'pinned',
  'sortOrder',
  'media',
  'rev',
] as const;
const MEDIA_KEYS = ['desktop', 'phone'] as const;
const SLOT_KEYS = ['file', 'width', 'height'] as const;

const LANGUAGES: readonly string[] = ['en_ar', 'en', 'ar'];
const KINDS: readonly string[] = ['own', 'curated'];
const PROMPT_ID = /^[A-Za-z0-9_-]{11}$/;
const SKILL_ID = /^sk_[0-9A-HJKMNP-TV-Z]{26}$/;
const TEMPLATE_ID = /^tp_[0-9A-HJKMNP-TV-Z]{26}$/;
const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const MEDIA_FILE = /^[0-9a-f]{64}\.(?:webp|png|jpg)$/;
const ISO_SECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const TAB_OR_LONE_SURROGATE = /\t|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const NAME = { max: 80, singleLine: true };
const DESCRIPTION = { max: 280, singleLine: false };
const MAX_DOWNLOAD_BYTES = 2147483648;

type Obj = Record<string, unknown>;

const join = (path: string, key: string) => (path === '' ? key : `${path}.${key}`);

const isPlainObject = (value: unknown): value is Obj => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const object = (value: unknown, path: string, keys: readonly string[]): Obj => {
  if (!isPlainObject(value)) return fail('bad_type', path);
  for (const key of Object.keys(value)) {
    if (!keys.includes(key)) fail('unknown_key', path);
  }
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) fail('missing_key', join(path, key));
  }
  return value;
};

const array = (value: unknown, path: string): unknown[] => {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) return fail('bad_type', path);
  if (Object.keys(value).length !== value.length) return fail('bad_type', path);
  for (let index = 0; index < value.length; index += 1) {
    if (!Object.prototype.hasOwnProperty.call(value, index)) fail('bad_type', path);
  }
  return value;
};

const boolean = (value: unknown, path: string): boolean => {
  if (typeof value !== 'boolean') return fail('bad_type', path);
  return value;
};

const integer = (value: unknown, path: string, min: number, max: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value) || Object.is(value, -0)) return fail('bad_type', path);
  if (!Number.isSafeInteger(value) || value < min || value > max) return fail('invalid_field', path);
  return value;
};

const nullableInteger = (value: unknown, path: string, min: number, max: number): number | null =>
  value === null ? null : integer(value, path, min, max);

const string = (value: unknown, path: string): string => {
  if (typeof value !== 'string') return fail('bad_type', path);
  return value;
};

const exact = (result: Result<unknown>, input: unknown, path: string): void => {
  if (!result.ok) fail('invalid_field', path, result.error);
  else if (result.value !== input) fail('invalid_field', path);
};

const text = (value: unknown, path: string, options: { max: number; singleLine: boolean }): string => {
  const input = string(value, path);
  if (TAB_OR_LONE_SURROGATE.test(input)) fail('invalid_field', path, 'forbidden_char');
  exact(validateText(input, options), input, path);
  return input;
};

const nullableText = (value: unknown, path: string, options: { max: number; singleLine: boolean }) =>
  value === null ? null : text(value, path, options);

const id = (value: unknown, path: string, pattern: RegExp): string => {
  const input = string(value, path);
  if (!pattern.test(input)) fail('bad_id', path);
  return input;
};

const oneOf = <T extends string>(value: unknown, path: string, allowed: readonly string[]): T => {
  const input = string(value, path);
  if (!allowed.includes(input)) fail('invalid_field', path);
  return input as T;
};

const tags = (value: unknown, path: string): string[] => {
  const input = array(value, path);
  const result = validateTags(input);
  if (!result.ok) return fail('invalid_field', path, result.error);
  return [...result.value];
};

const httpsUrl = (value: unknown, path: string): string => {
  const input = string(value, path);
  exact(validateHttpsUrl(input), input, path);
  return input;
};

const spdx = (value: unknown, path: string): string => {
  const input = string(value, path);
  exact(validateSpdx(input), input, path);
  return input;
};

const timestamp = (value: unknown, path: string): string | null => {
  if (value === null) return null;
  const input = string(value, path);
  if (!ISO_SECONDS.test(input)) fail('invalid_field', path);
  const time = new Date(input).getTime();
  if (Number.isNaN(time) || new Date(time).toISOString() !== `${input.slice(0, -1)}.000Z`) fail('invalid_field', path);
  return input;
};

const languageRule = (language: CpLanguage, pairs: Array<[unknown, unknown]>, path: string): void => {
  const needEn = language !== 'ar';
  const needAr = language !== 'en';
  for (const [en, ar] of pairs) {
    if ((en !== null) !== needEn || (ar !== null) !== needAr) fail('rule_failed', join(path, 'language'));
  }
};

const buildPrompt = (value: unknown, path: string): CpPrompt => {
  const input = object(value, path, PROMPT_KEYS);
  const promptId = id(input.id, join(path, 'id'), PROMPT_ID);
  const category =
    input.category === null ? null : oneOf<PromptCategory>(input.category, join(path, 'category'), PROMPT_CATEGORIES);
  const rev = integer(input.rev, join(path, 'rev'), 1, Number.MAX_SAFE_INTEGER);
  return { id: promptId, category, rev };
};

const buildSkill = (value: unknown, path: string): CpSkill => {
  const input = object(value, path, SKILL_KEYS);
  const at = (key: string) => join(path, key);
  const skillId = id(input.id, at('id'), SKILL_ID);
  const repoOwner = string(input.repoOwner, at('repoOwner'));
  const repoName = string(input.repoName, at('repoName'));
  const repo = parseGithubRepoUrl(`https://github.com/${repoOwner}/${repoName}`);
  if (repo === null || repo.owner !== repoOwner) fail('invalid_field', at('repoOwner'));
  if (repo === null || repo.repo !== repoName) fail('invalid_field', at('repoName'));
  const displayName = text(input.displayName, at('displayName'), NAME);
  const descriptionEn = nullableText(input.descriptionEn, at('descriptionEn'), DESCRIPTION);
  const descriptionAr = nullableText(input.descriptionAr, at('descriptionAr'), DESCRIPTION);
  const category = string(input.category, at('category'));
  const categoryResult = validateTags([category]);
  if (!categoryResult.ok) fail('invalid_field', at('category'), categoryResult.error);
  const skillTags = tags(input.tags, at('tags'));
  const licenseSpdx = input.licenseSpdx === null ? null : spdx(input.licenseSpdx, at('licenseSpdx'));
  const stars = nullableInteger(input.stars, at('stars'), 0, Number.MAX_SAFE_INTEGER);
  const forks = nullableInteger(input.forks, at('forks'), 0, Number.MAX_SAFE_INTEGER);
  const pushedAt = timestamp(input.pushedAt, at('pushedAt'));
  const archived = boolean(input.archived, at('archived'));
  const isFork = boolean(input.isFork, at('isFork'));
  const homepageUrl = input.homepageUrl === null ? null : httpsUrl(input.homepageUrl, at('homepageUrl'));
  let installCommand: string | null = null;
  if (input.installCommand !== null) {
    installCommand = string(input.installCommand, at('installCommand'));
    exact(validateInstallCommand(installCommand), installCommand, at('installCommand'));
  }
  const placeSkillsPage = boolean(input.placeSkillsPage, at('placeSkillsPage'));
  const placeHome = boolean(input.placeHome, at('placeHome'));
  const language = oneOf<CpLanguage>(input.language, at('language'), LANGUAGES);
  const pinned = boolean(input.pinned, at('pinned'));
  const sortOrder = integer(input.sortOrder, at('sortOrder'), 0, 9999);
  const rev = integer(input.rev, at('rev'), 1, Number.MAX_SAFE_INTEGER);
  languageRule(language, [[descriptionEn, descriptionAr]], path);
  return {
    id: skillId,
    repoOwner,
    repoName,
    displayName,
    descriptionEn,
    descriptionAr,
    category,
    tags: skillTags,
    licenseSpdx,
    stars,
    forks,
    pushedAt,
    archived,
    isFork,
    homepageUrl,
    installCommand,
    placeSkillsPage,
    placeHome,
    language,
    pinned,
    sortOrder,
    rev,
  };
};

const buildSlot = (value: unknown, path: string): CpMedia => {
  const input = object(value, path, SLOT_KEYS);
  const file = string(input.file, join(path, 'file'));
  if (!MEDIA_FILE.test(file)) fail('invalid_field', join(path, 'file'));
  const width = integer(input.width, join(path, 'width'), 1, 2560);
  const height = integer(input.height, join(path, 'height'), 1, 2560);
  return { file, width, height };
};

const buildTemplate = (value: unknown, path: string): CpTemplate => {
  const input = object(value, path, TEMPLATE_KEYS);
  const at = (key: string) => join(path, key);
  const templateId = id(input.id, at('id'), TEMPLATE_ID);
  const slug = string(input.slug, at('slug'));
  if (!SLUG.test(slug)) fail('invalid_field', at('slug'));
  const kind = oneOf<'own' | 'curated'>(input.kind, at('kind'), KINDS);
  const nameEn = nullableText(input.nameEn, at('nameEn'), NAME);
  const nameAr = nullableText(input.nameAr, at('nameAr'), NAME);
  const descEn = nullableText(input.descEn, at('descEn'), DESCRIPTION);
  const descAr = nullableText(input.descAr, at('descAr'), DESCRIPTION);
  const category = oneOf<CpTemplate['category']>(input.category, at('category'), TEMPLATE_CATEGORIES);
  const templateTags = tags(input.tags, at('tags'));
  const previewUrl = httpsUrl(input.previewUrl, at('previewUrl'));
  const downloadUrl = string(input.downloadUrl, at('downloadUrl'));
  exact(validateReleaseUrl(downloadUrl, kind), downloadUrl, at('downloadUrl'));
  const downloadBytes = nullableInteger(input.downloadBytes, at('downloadBytes'), 1, MAX_DOWNLOAD_BYTES);
  const licenseSpdx = spdx(input.licenseSpdx, at('licenseSpdx'));
  const placeTemplatesPage = boolean(input.placeTemplatesPage, at('placeTemplatesPage'));
  const placeHome = boolean(input.placeHome, at('placeHome'));
  const placeCategory = boolean(input.placeCategory, at('placeCategory'));
  const placeSearch = boolean(input.placeSearch, at('placeSearch'));
  const language = oneOf<CpLanguage>(input.language, at('language'), LANGUAGES);
  const pinned = boolean(input.pinned, at('pinned'));
  const sortOrder = integer(input.sortOrder, at('sortOrder'), 0, 9999);
  const mediaInput = object(input.media, at('media'), MEDIA_KEYS);
  const desktop = buildSlot(mediaInput.desktop, join(at('media'), 'desktop'));
  const phone = mediaInput.phone === null ? null : buildSlot(mediaInput.phone, join(at('media'), 'phone'));
  const rev = integer(input.rev, at('rev'), 1, Number.MAX_SAFE_INTEGER);

  languageRule(language, [[nameEn, nameAr], [descEn, descAr]], path);
  if (!placeTemplatesPage && !placeHome && !placeCategory && !placeSearch) fail('rule_failed', at('placeTemplatesPage'));
  const isFile = /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//i.test(downloadUrl);
  if (isFile !== (downloadBytes !== null)) fail('rule_failed', at('downloadBytes'));

  return {
    id: templateId,
    slug,
    kind,
    nameEn,
    nameAr,
    descEn,
    descAr,
    category,
    tags: templateTags,
    previewUrl,
    downloadUrl,
    downloadBytes,
    licenseSpdx,
    placeTemplatesPage,
    placeHome,
    placeCategory,
    placeSearch,
    language,
    pinned,
    sortOrder,
    media: { desktop, phone },
    rev,
  };
};

const unique = (seen: Set<string>, key: string, path: string): void => {
  if (seen.has(key)) fail('duplicate', path);
  seen.add(key);
};

const buildSite = (value: unknown): CpSite => {
  if (!isPlainObject(value)) return fail('bad_type', '');
  if (Object.prototype.hasOwnProperty.call(value, 'version') && value.version !== 1) fail('bad_version', 'version');
  const input = object(value, '', SITE_KEYS);
  const youtubeInput = object(input.youtube, 'youtube', YOUTUBE_KEYS);
  const autoPublish = boolean(youtubeInput.autoPublish, 'youtube.autoPublish');

  const promptIds = new Set<string>();
  const prompts = array(input.prompts, 'prompts').map((entry, index) => {
    const prompt = buildPrompt(entry, `prompts[${index}]`);
    unique(promptIds, prompt.id, `prompts[${index}].id`);
    return prompt;
  });

  const skillIds = new Set<string>();
  const skillRepos = new Set<string>();
  const skillRoutes = new Set<string>();
  const skills = array(input.skills, 'skills').map((entry, index) => {
    const skill = buildSkill(entry, `skills[${index}]`);
    const owner = skill.repoOwner.toLowerCase();
    const repo = skill.repoName.toLowerCase();
    unique(skillIds, skill.id, `skills[${index}].id`);
    unique(skillRepos, `${owner}/${repo}`, `skills[${index}].repoName`);
    unique(skillRoutes, `${owner}-${repo}`, `skills[${index}].repoName`);
    return skill;
  });

  const templateIds = new Set<string>();
  const templateSlugs = new Set<string>();
  const templates = array(input.templates, 'templates').map((entry, index) => {
    const template = buildTemplate(entry, `templates[${index}]`);
    unique(templateIds, template.id, `templates[${index}].id`);
    unique(templateSlugs, template.slug, `templates[${index}].slug`);
    return template;
  });

  return { version: 1, youtube: { autoPublish }, prompts, skills, templates };
};

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const byteLength = (value: string) => new TextEncoder().encode(value).length;

export function serializeCpSite(site: unknown): string {
  const built = buildSite(site);
  const sorted: CpSite = {
    version: built.version,
    youtube: built.youtube,
    prompts: [...built.prompts].sort(byId),
    skills: [...built.skills].sort(byId),
    templates: [...built.templates].sort(byId),
  };
  const output = `${JSON.stringify(sorted, null, 2)}\n`;
  if (output.length > CP_SITE_MAX_BYTES || byteLength(output) > CP_SITE_MAX_BYTES) fail('too_large', '');
  return output;
}

export function parseCpSite(text: unknown): CpSite {
  if (typeof text !== 'string') return fail('not_text', '');
  if (text.length > CP_SITE_MAX_BYTES || byteLength(text) > CP_SITE_MAX_BYTES) return fail('too_large', '');
  if (text.charCodeAt(0) === 0xfeff || text.includes('\r') || !text.endsWith('\n') || text.endsWith('\n\n')) {
    return fail('bad_encoding', '');
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return fail('bad_json', '');
  }
  const site = buildSite(value);
  if (serializeCpSite(site) !== text) fail('not_canonical', '');
  return site;
}

const deepFreeze = <T>(value: T): T => {
  if (value !== null && typeof value === 'object') {
    for (const inner of Object.values(value)) deepFreeze(inner);
    Object.freeze(value);
  }
  return value;
};

export const EMPTY_CP_SITE: CpSite = deepFreeze({
  version: 1,
  youtube: { autoPublish: false },
  prompts: [],
  skills: [],
  templates: [],
});
