import { canTransition, type Actor, type Status } from './state';
import { TEMPLATE_CATEGORIES, validateHttpsUrl, validateInstallCommand, validateReleaseUrl, validateSpdx, validateTags, validateText } from '../../src/lib/cp/validate';
import { CpSiteError, PROMPT_CATEGORIES, serializeCpSite, type CpPrompt, type CpSkill, type CpTemplate } from '../../src/lib/cp/site-data';

export type D1Value = string | number | null | Uint8Array;
export type D1Result<T> = { success: true; results: T[]; meta: { changes: number; last_row_id: number } };
export interface D1PreparedStatement {
  bind(...values: D1Value[]): D1PreparedStatement;
  first<T>(): T | null | Promise<T | null>;
  all<T>(): D1Result<T> | Promise<D1Result<T>>;
  run(): D1Result<never> | Promise<D1Result<never>>;
}
export interface D1Database {
  prepare(sql: string): D1PreparedStatement;
  batch<T>(statements: D1PreparedStatement[]): D1Result<T>[] | Promise<D1Result<T>[]>;
  exec(sql: string): void | Promise<void>;
}

export type DbErrorCode =
  | 'not_found'
  | 'conflict'
  | 'validation_failed'
  | 'duplicate'
  | 'transition_not_allowed'
  | 'guard_failed';
export type DbResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: DbErrorCode; field?: string; currentRev?: number };

export type PromptRow = {
  videoId: string;
  title: string;
  hasPrompt: boolean;
  promptSha256: string | null;
  approvedSha256: string | null;
  category: (typeof PROMPT_CATEGORIES)[number];
  categoryOverride: (typeof PROMPT_CATEGORIES)[number] | null;
  publishedAt: string;
  status: Status;
  rev: number;
  publishedRev: number | null;
  firstSeenAt: string;
  updatedAt: string;
};

export type SkillRow = {
  id: string;
  status: Status;
  rev: number;
  publishedRev: number | null;
  createdBy: string;
  needsCheck: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  repoId: number | null;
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
  factsStatus: 'ok' | 'pending' | 'rate_limited' | 'not_found';
  factsFetchedAt: string | null;
  placeSkillsPage: boolean;
  placeHome: boolean;
  language: 'en_ar' | 'en' | 'ar';
  pinned: boolean;
  sortOrder: number;
};

export type TemplateRow = {
  id: string;
  status: Status;
  rev: number;
  publishedRev: number | null;
  createdBy: string;
  needsCheck: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  slug: string;
  kind: 'own' | 'curated';
  nameEn: string | null;
  nameAr: string | null;
  descEn: string | null;
  descAr: string | null;
  category: (typeof TEMPLATE_CATEGORIES)[number];
  tags: string[];
  previewUrl: string | null;
  downloadUrl: string | null;
  downloadBytes: number | null;
  licenseSpdx: string | null;
  placeTemplatesPage: boolean;
  placeHome: boolean;
  placeCategory: boolean;
  placeSearch: boolean;
  language: 'en_ar' | 'en' | 'ar';
  showFrom: string | null;
  hideAfter: string | null;
  pinned: boolean;
  sortOrder: number;
};

export type MediaMeta = {
  sha256: string;
  mime: 'image/webp' | 'image/png' | 'image/jpeg';
  bytes: number;
  width: number;
  height: number;
  createdAt: string;
};

export type Settings = {
  youtubeAutoPublish: boolean;
  skillsAutoPublish: boolean;
  templatesAutoPublish: boolean;
  youtubeReapproveOnEdit: boolean;
  aiDrafting: 'workers_ai' | 'off';
};

const SQL = {
  settings: 'SELECT key, value FROM settings ORDER BY key',
  settingUpdate: 'UPDATE settings SET value = ?, updated_at = ? WHERE key = ?',
  promptInsert: 'INSERT INTO prompts(video_id, title, has_prompt, prompt_sha256, approved_sha256, category, category_override, published_at, status, rev, published_rev, first_seen_at, updated_at) VALUES(?, ?, ?, ?, NULL, ?, NULL, ?, \'draft\', 1, NULL, ?, ?)',
  promptGet: 'SELECT * FROM prompts WHERE video_id = ?',
  promptList: 'SELECT * FROM prompts ORDER BY updated_at DESC, video_id DESC',
  promptUpdate: 'UPDATE prompts SET title = ?, has_prompt = ?, prompt_sha256 = ?, approved_sha256 = ?, category = ?, category_override = ?, published_at = ?, status = ?, rev = ?, published_rev = ?, first_seen_at = ?, updated_at = ? WHERE video_id = ? AND rev = ?',
  skillInsert: 'INSERT INTO skills(id, status, rev, published_rev, created_by, needs_check, created_at, updated_at, deleted_at, repo_id, repo_owner, repo_name, display_name, description_en, description_ar, category, tags, license_spdx, stars, forks, pushed_at, archived, is_fork, homepage_url, install_command, facts_status, facts_fetched_at, place_skills_page, place_home, language, pinned, sort_order) VALUES(?, \'draft\', 1, NULL, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  skillGet: 'SELECT * FROM skills WHERE id = ? AND deleted_at IS NULL',
  skillList: 'SELECT * FROM skills WHERE deleted_at IS NULL ORDER BY updated_at DESC, id DESC',
  skillUpdate: 'UPDATE skills SET status = ?, rev = ?, published_rev = ?, created_by = ?, needs_check = ?, created_at = ?, updated_at = ?, repo_id = ?, repo_owner = ?, repo_name = ?, display_name = ?, description_en = ?, description_ar = ?, category = ?, tags = ?, license_spdx = ?, stars = ?, forks = ?, pushed_at = ?, archived = ?, is_fork = ?, homepage_url = ?, install_command = ?, facts_status = ?, facts_fetched_at = ?, place_skills_page = ?, place_home = ?, language = ?, pinned = ?, sort_order = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  skillDelete: 'UPDATE skills SET deleted_at = ?, updated_at = ?, rev = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  templateInsert: 'INSERT INTO templates(id, status, rev, published_rev, created_by, needs_check, created_at, updated_at, deleted_at, slug, kind, name_en, name_ar, desc_en, desc_ar, category, tags, preview_url, download_url, download_bytes, license_spdx, place_templates_page, place_home, place_category, place_search, language, show_from, hide_after, pinned, sort_order) VALUES(?, \'draft\', 1, NULL, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  templateGet: 'SELECT * FROM templates WHERE id = ? AND deleted_at IS NULL',
  templateList: 'SELECT * FROM templates WHERE deleted_at IS NULL ORDER BY updated_at DESC, id DESC',
  templateUpdate: 'UPDATE templates SET status = ?, rev = ?, published_rev = ?, created_by = ?, needs_check = ?, created_at = ?, updated_at = ?, slug = ?, kind = ?, name_en = ?, name_ar = ?, desc_en = ?, desc_ar = ?, category = ?, tags = ?, preview_url = ?, download_url = ?, download_bytes = ?, license_spdx = ?, place_templates_page = ?, place_home = ?, place_category = ?, place_search = ?, language = ?, show_from = ?, hide_after = ?, pinned = ?, sort_order = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  templateDelete: 'UPDATE templates SET deleted_at = ?, updated_at = ?, rev = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  mediaGet: 'SELECT sha256, mime, bytes, width, height, created_at, data FROM media WHERE sha256 = ?',
  mediaInsert: 'INSERT INTO media(sha256, mime, bytes, width, height, data, created_at) VALUES(?, ?, ?, ?, ?, ?, ?)',
  templateMedia: 'SELECT tm.slot, m.sha256, m.mime, m.bytes, m.width, m.height, m.created_at FROM template_media tm JOIN media m ON m.sha256 = tm.sha256 WHERE tm.template_id = ? ORDER BY tm.slot',
  templateMediaPut: 'INSERT INTO template_media(template_id, slot, sha256) SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM templates WHERE id = ? AND rev = ? AND deleted_at IS NULL) ON CONFLICT(template_id, slot) DO UPDATE SET sha256 = excluded.sha256',
  templateMediaDelete: 'DELETE FROM template_media WHERE template_id = ? AND slot = ? AND EXISTS (SELECT 1 FROM templates WHERE id = ? AND rev = ? AND deleted_at IS NULL)',
  skillByAuthor: 'SELECT * FROM skills WHERE created_by = ? AND deleted_at IS NULL AND (? IS NULL OR id > ?) ORDER BY id LIMIT ?',
  templateByAuthor: 'SELECT * FROM templates WHERE created_by = ? AND deleted_at IS NULL AND (? IS NULL OR id > ?) ORDER BY id LIMIT ?',
  skillByIds: 'SELECT * FROM skills WHERE id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL ORDER BY id',
  templateByIds: 'SELECT * FROM templates WHERE id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL ORDER BY id',
  templateMediaByIds: 'SELECT tm.template_id, tm.slot, m.sha256, m.mime, m.bytes, m.width, m.height, m.created_at FROM template_media tm JOIN media m ON m.sha256 = tm.sha256 WHERE tm.template_id IN (SELECT value FROM json_each(?)) ORDER BY tm.template_id, tm.slot',
} as const;

const ok = <T>(value: T): DbResult<T> => ({ ok: true, value });
const bad = (code: DbErrorCode, field?: string, currentRev?: number): DbResult<never> => ({
  ok: false,
  code,
  ...(field === undefined ? {} : { field }),
  ...(currentRev === undefined ? {} : { currentRev }),
});

const sqlFailure = (error: unknown): DbResult<never> => {
  const message = error instanceof Error ? error.message : '';
  if (/UNIQUE constraint failed/i.test(message)) return bad('duplicate');
  if (/(?:CHECK|NOT NULL|FOREIGN KEY) constraint failed/i.test(message)) return bad('validation_failed');
  throw new Error('internal');
};

const bool = (value: unknown): boolean => value === 1;
const jsonStrings = (value: unknown): string[] => JSON.parse(String(value)) as string[];
const value = (input: boolean | string | number | null): D1Value => typeof input === 'boolean' ? Number(input) : input;
const json = (input: string[]): string => JSON.stringify(input);

const promptRow = (row: Record<string, unknown>): PromptRow => ({
  videoId: String(row.video_id),
  title: String(row.title),
  hasPrompt: bool(row.has_prompt),
  promptSha256: row.prompt_sha256 === null ? null : String(row.prompt_sha256),
  approvedSha256: row.approved_sha256 === null ? null : String(row.approved_sha256),
  category: String(row.category) as PromptRow['category'],
  categoryOverride: row.category_override === null ? null : String(row.category_override) as PromptRow['categoryOverride'],
  publishedAt: String(row.published_at),
  status: String(row.status) as Status,
  rev: Number(row.rev),
  publishedRev: row.published_rev === null ? null : Number(row.published_rev),
  firstSeenAt: String(row.first_seen_at),
  updatedAt: String(row.updated_at),
});

const skillRow = (row: Record<string, unknown>): SkillRow => ({
  id: String(row.id), status: String(row.status) as Status, rev: Number(row.rev),
  publishedRev: row.published_rev === null ? null : Number(row.published_rev), createdBy: String(row.created_by),
  needsCheck: jsonStrings(row.needs_check), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  deletedAt: row.deleted_at === null ? null : String(row.deleted_at), repoId: row.repo_id === null ? null : Number(row.repo_id),
  repoOwner: String(row.repo_owner), repoName: String(row.repo_name), displayName: String(row.display_name),
  descriptionEn: row.description_en === null ? null : String(row.description_en),
  descriptionAr: row.description_ar === null ? null : String(row.description_ar), category: String(row.category),
  tags: jsonStrings(row.tags), licenseSpdx: row.license_spdx === null ? null : String(row.license_spdx),
  stars: row.stars === null ? null : Number(row.stars), forks: row.forks === null ? null : Number(row.forks),
  pushedAt: row.pushed_at === null ? null : String(row.pushed_at), archived: bool(row.archived), isFork: bool(row.is_fork),
  homepageUrl: row.homepage_url === null ? null : String(row.homepage_url),
  installCommand: row.install_command === null ? null : String(row.install_command),
  factsStatus: String(row.facts_status) as SkillRow['factsStatus'],
  factsFetchedAt: row.facts_fetched_at === null ? null : String(row.facts_fetched_at),
  placeSkillsPage: bool(row.place_skills_page), placeHome: bool(row.place_home),
  language: String(row.language) as SkillRow['language'], pinned: bool(row.pinned), sortOrder: Number(row.sort_order),
});

const templateRow = (row: Record<string, unknown>): TemplateRow => ({
  id: String(row.id), status: String(row.status) as Status, rev: Number(row.rev),
  publishedRev: row.published_rev === null ? null : Number(row.published_rev), createdBy: String(row.created_by),
  needsCheck: jsonStrings(row.needs_check), createdAt: String(row.created_at), updatedAt: String(row.updated_at),
  deletedAt: row.deleted_at === null ? null : String(row.deleted_at), slug: String(row.slug),
  kind: String(row.kind) as TemplateRow['kind'], nameEn: row.name_en === null ? null : String(row.name_en),
  nameAr: row.name_ar === null ? null : String(row.name_ar), descEn: row.desc_en === null ? null : String(row.desc_en),
  descAr: row.desc_ar === null ? null : String(row.desc_ar), category: String(row.category) as TemplateRow['category'],
  tags: jsonStrings(row.tags), previewUrl: row.preview_url === null ? null : String(row.preview_url),
  downloadUrl: row.download_url === null ? null : String(row.download_url),
  downloadBytes: row.download_bytes === null ? null : Number(row.download_bytes),
  licenseSpdx: row.license_spdx === null ? null : String(row.license_spdx),
  placeTemplatesPage: bool(row.place_templates_page), placeHome: bool(row.place_home),
  placeCategory: bool(row.place_category), placeSearch: bool(row.place_search),
  language: String(row.language) as TemplateRow['language'], showFrom: row.show_from === null ? null : String(row.show_from),
  hideAfter: row.hide_after === null ? null : String(row.hide_after), pinned: bool(row.pinned), sortOrder: Number(row.sort_order),
});

const mediaMeta = (row: Record<string, unknown>): MediaMeta => ({
  sha256: String(row.sha256), mime: String(row.mime) as MediaMeta['mime'], bytes: Number(row.bytes),
  width: Number(row.width), height: Number(row.height), createdAt: String(row.created_at),
});

const timestamp = (input: unknown): input is string => {
  if (typeof input !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(input)) return false;
  const parsed = new Date(input);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString() === input.replace('Z', '.000Z');
};
const integer = (input: unknown, min: number, max = Number.MAX_SAFE_INTEGER): input is number =>
  typeof input === 'number' && Number.isSafeInteger(input) && !Object.is(input, -0) && input >= min && input <= max;
const own = (input: object, key: string): boolean => Object.prototype.hasOwnProperty.call(input, key);
const plain = (input: unknown): input is Record<string, unknown> => {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return false;
  const proto = Object.getPrototypeOf(input);
  return proto === Object.prototype || proto === null;
};
const cleanedText = (input: unknown, max: number, singleLine: boolean): string | null => {
  const result = validateText(input, { max, singleLine });
  return result.ok ? result.value : null;
};
const cleanedTags = (input: unknown): string[] | null => {
  const result = validateTags(input);
  return result.ok ? result.value : null;
};
const cleanedSpdx = (input: unknown): string | null => {
  const result = validateSpdx(input);
  return result.ok ? result.value : null;
};
const cleanedUrl = (input: unknown): string | null => {
  const result = validateHttpsUrl(input);
  return result.ok ? result.value : null;
};
const cleanedInstall = (input: unknown): string | null => {
  const result = validateInstallCommand(input);
  return result.ok ? result.value : null;
};

const skillNeeds = new Set(['description_en', 'description_ar', 'category', 'tags', 'install_command']);
const templateNeeds = new Set(['name_en', 'name_ar', 'desc_en', 'desc_ar', 'category', 'tags']);
const needs = (input: unknown, allowed: Set<string>): string[] | null => {
  if (!Array.isArray(input) || input.some((entry) => typeof entry !== 'string' || !allowed.has(entry))) return null;
  if (new Set(input).size !== input.length) return null;
  return [...input];
};

const createdBy = (input: unknown): input is string =>
  input === 'owner' || (typeof input === 'string' && /^token:tk_[0-9A-HJKMNP-TV-Z]{26}$/.test(input));
const skillId = (input: unknown): input is string => typeof input === 'string' && /^sk_[0-9A-HJKMNP-TV-Z]{26}$/.test(input);
const templateId = (input: unknown): input is string => typeof input === 'string' && /^tp_[0-9A-HJKMNP-TV-Z]{26}$/.test(input);
const videoId = (input: unknown): input is string => typeof input === 'string' && /^[A-Za-z0-9_-]{11}$/.test(input);
const sha = (input: unknown): input is string => typeof input === 'string' && /^[0-9a-f]{64}$/.test(input);
const repoOwner = (input: unknown): input is string => typeof input === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(input);
const repoName = (input: unknown): input is string =>
  typeof input === 'string' && /^[A-Za-z0-9._-]{1,100}$/.test(input) && input !== '.' && input !== '..';
const slug = (input: unknown): input is string =>
  typeof input === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(input);
const language = (input: unknown): input is SkillRow['language'] => input === 'en_ar' || input === 'en' || input === 'ar';
const promptCategory = (input: unknown): input is PromptRow['category'] =>
  typeof input === 'string' && PROMPT_CATEGORIES.includes(input as PromptRow['category']);
const templateCategory = (input: unknown): input is TemplateRow['category'] =>
  typeof input === 'string' && TEMPLATE_CATEGORIES.includes(input as TemplateRow['category']);

const filtered = <T extends { status: Status; updatedAt: string } & ({ id: string } | { videoId: string })>(
  rows: T[],
  options: { status?: unknown; after?: { updatedAt: unknown; id: unknown }; limit?: unknown } = {},
): DbResult<T[]> => {
  const limit = options.limit === undefined ? 50 : options.limit;
  if (!integer(limit, 1, 50)) return bad('validation_failed', 'limit');
  if (options.status !== undefined && typeof options.status !== 'string') return bad('validation_failed', 'status');
  if (options.after !== undefined && (!plain(options.after) || typeof options.after.updatedAt !== 'string' || typeof options.after.id !== 'string')) {
    return bad('validation_failed', 'after');
  }
  const selected = rows.filter((row) => {
    const id = 'id' in row ? row.id : row.videoId;
    if (options.status !== undefined && row.status !== options.status) return false;
    if (options.after !== undefined && !(row.updatedAt < (options.after.updatedAt as string) ||
      (row.updatedAt === options.after.updatedAt && id < (options.after.id as string)))) return false;
    return true;
  });
  return ok(selected.slice(0, limit));
};

export const toCpPrompt = (row: PromptRow): CpPrompt => ({ id: row.videoId, category: row.categoryOverride, rev: row.rev });

export const toCpSkill = (row: SkillRow): CpSkill => ({
  id: row.id, repoOwner: row.repoOwner, repoName: row.repoName, displayName: row.displayName,
  descriptionEn: row.descriptionEn, descriptionAr: row.descriptionAr, category: row.category, tags: [...row.tags],
  licenseSpdx: row.licenseSpdx, stars: row.stars, forks: row.forks, pushedAt: row.pushedAt,
  archived: row.archived, isFork: row.isFork, homepageUrl: row.homepageUrl, installCommand: row.installCommand,
  placeSkillsPage: row.placeSkillsPage, placeHome: row.placeHome, language: row.language,
  pinned: row.pinned, sortOrder: row.sortOrder, rev: row.rev,
});

const extension = (mime: MediaMeta['mime']): 'webp' | 'png' | 'jpg' =>
  mime === 'image/webp' ? 'webp' : mime === 'image/png' ? 'png' : 'jpg';

export const toCpTemplate = (
  row: TemplateRow,
  media: { desktop: MediaMeta | null; phone: MediaMeta | null },
): CpTemplate => ({
  id: row.id, slug: row.slug, kind: row.kind, nameEn: row.nameEn, nameAr: row.nameAr, descEn: row.descEn,
  descAr: row.descAr, category: row.category, tags: [...row.tags], previewUrl: row.previewUrl as string,
  downloadUrl: row.downloadUrl as string, downloadBytes: row.downloadBytes, licenseSpdx: row.licenseSpdx as string,
  placeTemplatesPage: row.placeTemplatesPage, placeHome: row.placeHome, placeCategory: row.placeCategory,
  placeSearch: row.placeSearch, language: row.language, pinned: row.pinned, sortOrder: row.sortOrder,
  media: {
    desktop: media.desktop === null ? null as never : {
      file: `${media.desktop.sha256}.${extension(media.desktop.mime)}`, width: media.desktop.width, height: media.desktop.height,
    },
    phone: media.phone === null ? null : {
      file: `${media.phone.sha256}.${extension(media.phone.mime)}`, width: media.phone.width, height: media.phone.height,
    },
  },
  rev: row.rev,
});

const keysOnly = (input: Record<string, unknown>, allowed: readonly string[]): boolean =>
  Object.keys(input).every((key) => allowed.includes(key));

const settingKeys = new Set([
  'youtube.auto_publish', 'skills.auto_publish', 'templates.auto_publish', 'youtube.reapprove_on_edit', 'ai.drafting',
]);

export async function getSettings(db: D1Database): Promise<DbResult<Settings>> {
  try {
    const rows = (await db.prepare(SQL.settings).all<{ key: string; value: string }>()).results;
    const settings = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return ok({
      youtubeAutoPublish: settings['youtube.auto_publish'] === '1',
      skillsAutoPublish: settings['skills.auto_publish'] === '1',
      templatesAutoPublish: settings['templates.auto_publish'] === '1',
      youtubeReapproveOnEdit: settings['youtube.reapprove_on_edit'] === '1',
      aiDrafting: settings['ai.drafting'] === 'off' ? 'off' : 'workers_ai',
    });
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function setSetting(db: D1Database, key: unknown, setting: unknown, now: unknown): Promise<DbResult<Settings>> {
  if (typeof key !== 'string' || !settingKeys.has(key)) return bad('validation_failed', 'key');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const valid = key === 'ai.drafting'
    ? setting === 'workers_ai' || setting === 'off'
    : setting === '0' || setting === '1';
  if (!valid) return bad('validation_failed', 'value');
  try {
    const result = await db.prepare(SQL.settingUpdate).bind(setting as string, now, key).run();
    if (result.meta.changes !== 1) return bad('not_found');
    return getSettings(db);
  } catch (error) {
    return sqlFailure(error);
  }
}

const promptCreateKeys = ['videoId', 'title', 'hasPrompt', 'promptSha256', 'category', 'publishedAt'] as const;

export async function createPrompt(
  db: D1Database,
  source: unknown,
  now: unknown,
): Promise<DbResult<PromptRow>> {
  if (!plain(source) || !keysOnly(source, promptCreateKeys)) return bad('validation_failed');
  if (!videoId(source.videoId)) return bad('validation_failed', 'videoId');
  if (typeof source.title !== 'string' || [...source.title].length < 1 || [...source.title].length > 200) {
    return bad('validation_failed', 'title');
  }
  if (typeof source.hasPrompt !== 'boolean') return bad('validation_failed', 'hasPrompt');
  if (source.promptSha256 !== null && !sha(source.promptSha256)) return bad('validation_failed', 'promptSha256');
  if (source.hasPrompt !== (source.promptSha256 !== null)) return bad('validation_failed', 'promptSha256');
  if (!promptCategory(source.category)) return bad('validation_failed', 'category');
  if (typeof source.publishedAt !== 'string' || source.publishedAt.length < 20 || source.publishedAt.length > 32 ||
    Number.isNaN(new Date(source.publishedAt).valueOf())) return bad('validation_failed', 'publishedAt');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  try {
    await db.prepare(SQL.promptInsert).bind(
      source.videoId, source.title, Number(source.hasPrompt), source.promptSha256 as string | null,
      source.category, source.publishedAt, now, now,
    ).run();
    return getPrompt(db, source.videoId);
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function getPrompt(db: D1Database, id: unknown): Promise<DbResult<PromptRow>> {
  if (!videoId(id)) return bad('not_found');
  try {
    const row = await db.prepare(SQL.promptGet).bind(id).first<Record<string, unknown>>();
    return row === null ? bad('not_found') : ok(promptRow(row));
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function listPrompts(
  db: D1Database,
  options: { status?: unknown; after?: { updatedAt: unknown; id: unknown }; limit?: unknown } = {},
): Promise<DbResult<PromptRow[]>> {
  try {
    const rows = (await db.prepare(SQL.promptList).all<Record<string, unknown>>()).results.map(promptRow);
    return filtered(rows, options);
  } catch (error) {
    return sqlFailure(error);
  }
}

const skillCreateKeys = [
  'id', 'repoOwner', 'repoName', 'displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags', 'licenseSpdx',
  'stars', 'forks', 'pushedAt', 'archived', 'isFork', 'homepageUrl', 'installCommand', 'placeSkillsPage', 'placeHome',
  'language', 'pinned', 'sortOrder', 'repoId', 'factsStatus', 'factsFetchedAt', 'needsCheck',
] as const;

const normalizedSkill = (source: Record<string, unknown>): DbResult<Omit<SkillRow,
  'status' | 'rev' | 'publishedRev' | 'createdBy' | 'createdAt' | 'updatedAt' | 'deletedAt'>> => {
  if (!keysOnly(source, skillCreateKeys)) return bad('validation_failed');
  if (!skillId(source.id)) return bad('validation_failed', 'id');
  if (!repoOwner(source.repoOwner)) return bad('validation_failed', 'repoOwner');
  if (!repoName(source.repoName)) return bad('validation_failed', 'repoName');
  const displayName = cleanedText(source.displayName, 80, true);
  if (displayName === null) return bad('validation_failed', 'displayName');
  const descriptionEn = source.descriptionEn === undefined || source.descriptionEn === null
    ? null : cleanedText(source.descriptionEn, 280, false);
  if (source.descriptionEn !== undefined && source.descriptionEn !== null && descriptionEn === null) {
    return bad('validation_failed', 'descriptionEn');
  }
  const descriptionAr = source.descriptionAr === undefined || source.descriptionAr === null
    ? null : cleanedText(source.descriptionAr, 280, false);
  if (source.descriptionAr !== undefined && source.descriptionAr !== null && descriptionAr === null) {
    return bad('validation_failed', 'descriptionAr');
  }
  const category = source.category === undefined ? 'other' : source.category;
  const categoryResult = validateTags([category]);
  if (!categoryResult.ok) return bad('validation_failed', 'category');
  const skillTags = cleanedTags(source.tags === undefined ? [] : source.tags);
  if (skillTags === null) return bad('validation_failed', 'tags');
  const licenseSpdx = source.licenseSpdx === undefined || source.licenseSpdx === null
    ? null : cleanedSpdx(source.licenseSpdx);
  if (source.licenseSpdx !== undefined && source.licenseSpdx !== null && licenseSpdx === null) {
    return bad('validation_failed', 'licenseSpdx');
  }
  const stars = source.stars === undefined || source.stars === null ? null : source.stars;
  const forks = source.forks === undefined || source.forks === null ? null : source.forks;
  const repoIdValue = source.repoId === undefined || source.repoId === null ? null : source.repoId;
  if (stars !== null && !integer(stars, 0)) return bad('validation_failed', 'stars');
  if (forks !== null && !integer(forks, 0)) return bad('validation_failed', 'forks');
  if (repoIdValue !== null && !integer(repoIdValue, 1)) return bad('validation_failed', 'repoId');
  const pushedAt = source.pushedAt === undefined || source.pushedAt === null ? null : source.pushedAt;
  const factsFetchedAt = source.factsFetchedAt === undefined || source.factsFetchedAt === null ? null : source.factsFetchedAt;
  if (pushedAt !== null && !timestamp(pushedAt)) return bad('validation_failed', 'pushedAt');
  if (factsFetchedAt !== null && !timestamp(factsFetchedAt)) return bad('validation_failed', 'factsFetchedAt');
  const archived = source.archived === undefined ? false : source.archived;
  const isFork = source.isFork === undefined ? false : source.isFork;
  if (typeof archived !== 'boolean') return bad('validation_failed', 'archived');
  if (typeof isFork !== 'boolean') return bad('validation_failed', 'isFork');
  const homepageUrl = source.homepageUrl === undefined || source.homepageUrl === null ? null : cleanedUrl(source.homepageUrl);
  if (source.homepageUrl !== undefined && source.homepageUrl !== null && homepageUrl === null) {
    return bad('validation_failed', 'homepageUrl');
  }
  const installCommand = source.installCommand === undefined || source.installCommand === null
    ? null : cleanedInstall(source.installCommand);
  if (source.installCommand !== undefined && source.installCommand !== null && installCommand === null) {
    return bad('validation_failed', 'installCommand');
  }
  const factsStatus = source.factsStatus === undefined ? 'pending' : source.factsStatus;
  if (factsStatus !== 'ok' && factsStatus !== 'pending' && factsStatus !== 'rate_limited' && factsStatus !== 'not_found') {
    return bad('validation_failed', 'factsStatus');
  }
  const placeSkillsPage = source.placeSkillsPage === undefined ? true : source.placeSkillsPage;
  const placeHome = source.placeHome === undefined ? false : source.placeHome;
  const skillLanguage = source.language === undefined ? 'en_ar' : source.language;
  const pinned = source.pinned === undefined ? false : source.pinned;
  const sortOrder = source.sortOrder === undefined ? 1000 : source.sortOrder;
  if (typeof placeSkillsPage !== 'boolean') return bad('validation_failed', 'placeSkillsPage');
  if (typeof placeHome !== 'boolean') return bad('validation_failed', 'placeHome');
  if (!language(skillLanguage)) return bad('validation_failed', 'language');
  if (typeof pinned !== 'boolean') return bad('validation_failed', 'pinned');
  if (!integer(sortOrder, 0, 9999)) return bad('validation_failed', 'sortOrder');
  const needsCheck = needs(source.needsCheck === undefined ? [] : source.needsCheck, skillNeeds);
  if (needsCheck === null) return bad('validation_failed', 'needsCheck');
  return ok({
    id: source.id, needsCheck, repoId: repoIdValue as number | null, repoOwner: source.repoOwner,
    repoName: source.repoName, displayName, descriptionEn, descriptionAr, category: category as string,
    tags: skillTags, licenseSpdx, stars: stars as number | null, forks: forks as number | null,
    pushedAt: pushedAt as string | null, archived, isFork, homepageUrl, installCommand,
    factsStatus, factsFetchedAt: factsFetchedAt as string | null, placeSkillsPage, placeHome,
    language: skillLanguage, pinned, sortOrder,
  });
};

export async function createSkill(
  db: D1Database,
  source: unknown,
  author: unknown,
  now: unknown,
): Promise<DbResult<SkillRow>> {
  if (!plain(source)) return bad('validation_failed');
  const normalized = normalizedSkill(source);
  if (!normalized.ok) return normalized;
  if (!createdBy(author)) return bad('validation_failed', 'createdBy');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const row = normalized.value;
  try {
    await db.prepare(SQL.skillInsert).bind(
      row.id, author, json(row.needsCheck), now, now, row.repoId, row.repoOwner, row.repoName, row.displayName,
      row.descriptionEn, row.descriptionAr, row.category, json(row.tags), row.licenseSpdx, row.stars, row.forks,
      row.pushedAt, Number(row.archived), Number(row.isFork), row.homepageUrl, row.installCommand, row.factsStatus,
      row.factsFetchedAt, Number(row.placeSkillsPage), Number(row.placeHome), row.language, Number(row.pinned), row.sortOrder,
    ).run();
    return getSkill(db, row.id);
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function getSkill(db: D1Database, id: unknown): Promise<DbResult<SkillRow>> {
  if (!skillId(id)) return bad('not_found');
  try {
    const row = await db.prepare(SQL.skillGet).bind(id).first<Record<string, unknown>>();
    return row === null ? bad('not_found') : ok(skillRow(row));
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function listSkills(
  db: D1Database,
  options: { status?: unknown; after?: { updatedAt: unknown; id: unknown }; limit?: unknown } = {},
): Promise<DbResult<SkillRow[]>> {
  try {
    const rows = (await db.prepare(SQL.skillList).all<Record<string, unknown>>()).results.map(skillRow);
    return filtered(rows, options);
  } catch (error) {
    return sqlFailure(error);
  }
}

const templateCreateKeys = [
  'id', 'slug', 'kind', 'nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'previewUrl', 'downloadUrl',
  'downloadBytes', 'licenseSpdx', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'language',
  'showFrom', 'hideAfter', 'pinned', 'sortOrder', 'needsCheck',
] as const;

const normalizedTemplate = (source: Record<string, unknown>): DbResult<Omit<TemplateRow,
  'status' | 'rev' | 'publishedRev' | 'createdBy' | 'createdAt' | 'updatedAt' | 'deletedAt'>> => {
  if (!keysOnly(source, templateCreateKeys)) return bad('validation_failed');
  if (!templateId(source.id)) return bad('validation_failed', 'id');
  if (!slug(source.slug)) return bad('validation_failed', 'slug');
  if (source.kind !== 'own' && source.kind !== 'curated') return bad('validation_failed', 'kind');
  if (!templateCategory(source.category)) return bad('validation_failed', 'category');
  const textValue = (key: 'nameEn' | 'nameAr' | 'descEn' | 'descAr', max: number, single: boolean) =>
    source[key] === undefined || source[key] === null ? null : cleanedText(source[key], max, single);
  const nameEn = textValue('nameEn', 80, true);
  const nameAr = textValue('nameAr', 80, true);
  const descEn = textValue('descEn', 280, false);
  const descAr = textValue('descAr', 280, false);
  for (const [key, result] of [['nameEn', nameEn], ['nameAr', nameAr], ['descEn', descEn], ['descAr', descAr]] as const) {
    if (source[key] !== undefined && source[key] !== null && result === null) return bad('validation_failed', key);
  }
  const templateTags = cleanedTags(source.tags === undefined ? [] : source.tags);
  if (templateTags === null) return bad('validation_failed', 'tags');
  const previewUrl = source.previewUrl === undefined || source.previewUrl === null ? null : cleanedUrl(source.previewUrl);
  if (source.previewUrl !== undefined && source.previewUrl !== null && previewUrl === null) return bad('validation_failed', 'previewUrl');
  let downloadUrl: string | null = null;
  if (source.downloadUrl !== undefined && source.downloadUrl !== null) {
    const result = validateReleaseUrl(source.downloadUrl, source.kind);
    if (!result.ok) return bad('validation_failed', 'downloadUrl');
    downloadUrl = result.value;
  }
  const downloadBytes = source.downloadBytes === undefined || source.downloadBytes === null ? null : source.downloadBytes;
  if (downloadBytes !== null && !integer(downloadBytes, 1, 2147483648)) return bad('validation_failed', 'downloadBytes');
  const licenseSpdx = source.licenseSpdx === undefined || source.licenseSpdx === null
    ? null : cleanedSpdx(source.licenseSpdx);
  if (source.licenseSpdx !== undefined && source.licenseSpdx !== null && licenseSpdx === null) return bad('validation_failed', 'licenseSpdx');
  const placeTemplatesPage = source.placeTemplatesPage === undefined ? true : source.placeTemplatesPage;
  const placeHome = source.placeHome === undefined ? false : source.placeHome;
  const placeCategory = source.placeCategory === undefined ? true : source.placeCategory;
  const placeSearch = source.placeSearch === undefined ? true : source.placeSearch;
  for (const [key, flag] of [['placeTemplatesPage', placeTemplatesPage], ['placeHome', placeHome], ['placeCategory', placeCategory], ['placeSearch', placeSearch]] as const) {
    if (typeof flag !== 'boolean') return bad('validation_failed', key);
  }
  const templateLanguage = source.language === undefined ? 'en_ar' : source.language;
  if (!language(templateLanguage)) return bad('validation_failed', 'language');
  const showFrom = source.showFrom === undefined || source.showFrom === null ? null : source.showFrom;
  const hideAfter = source.hideAfter === undefined || source.hideAfter === null ? null : source.hideAfter;
  if (showFrom !== null && !timestamp(showFrom)) return bad('validation_failed', 'showFrom');
  if (hideAfter !== null && !timestamp(hideAfter)) return bad('validation_failed', 'hideAfter');
  if (showFrom !== null && hideAfter !== null && hideAfter <= showFrom) return bad('validation_failed', 'hideAfter');
  const pinned = source.pinned === undefined ? false : source.pinned;
  const sortOrder = source.sortOrder === undefined ? 1000 : source.sortOrder;
  if (typeof pinned !== 'boolean') return bad('validation_failed', 'pinned');
  if (!integer(sortOrder, 0, 9999)) return bad('validation_failed', 'sortOrder');
  const needsCheck = needs(source.needsCheck === undefined ? [] : source.needsCheck, templateNeeds);
  if (needsCheck === null) return bad('validation_failed', 'needsCheck');
  return ok({
    id: source.id, needsCheck, slug: source.slug, kind: source.kind, nameEn, nameAr, descEn, descAr,
    category: source.category, tags: templateTags, previewUrl, downloadUrl, downloadBytes: downloadBytes as number | null,
    licenseSpdx, placeTemplatesPage: placeTemplatesPage as boolean, placeHome: placeHome as boolean,
    placeCategory: placeCategory as boolean, placeSearch: placeSearch as boolean, language: templateLanguage,
    showFrom: showFrom as string | null, hideAfter: hideAfter as string | null, pinned, sortOrder,
  });
};

export async function createTemplate(
  db: D1Database,
  source: unknown,
  author: unknown,
  now: unknown,
): Promise<DbResult<TemplateRow>> {
  if (!plain(source)) return bad('validation_failed');
  const normalized = normalizedTemplate(source);
  if (!normalized.ok) return normalized;
  if (!createdBy(author)) return bad('validation_failed', 'createdBy');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const row = normalized.value;
  try {
    await db.prepare(SQL.templateInsert).bind(
      row.id, author, json(row.needsCheck), now, now, row.slug, row.kind, row.nameEn, row.nameAr, row.descEn,
      row.descAr, row.category, json(row.tags), row.previewUrl, row.downloadUrl, row.downloadBytes, row.licenseSpdx,
      Number(row.placeTemplatesPage), Number(row.placeHome), Number(row.placeCategory), Number(row.placeSearch),
      row.language, row.showFrom, row.hideAfter, Number(row.pinned), row.sortOrder,
    ).run();
    return getTemplate(db, row.id);
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function getTemplate(db: D1Database, id: unknown): Promise<DbResult<TemplateRow>> {
  if (!templateId(id)) return bad('not_found');
  try {
    const row = await db.prepare(SQL.templateGet).bind(id).first<Record<string, unknown>>();
    return row === null ? bad('not_found') : ok(templateRow(row));
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function listTemplates(
  db: D1Database,
  options: { status?: unknown; after?: { updatedAt: unknown; id: unknown }; limit?: unknown } = {},
): Promise<DbResult<TemplateRow[]>> {
  try {
    const rows = (await db.prepare(SQL.templateList).all<Record<string, unknown>>()).results.map(templateRow);
    return filtered(rows, options);
  } catch (error) {
    return sqlFailure(error);
  }
}

const blobBytes = (data: unknown): Uint8Array | null => {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data) && data.every((entry) => integer(entry, 0, 255))) return new Uint8Array(data);
  return null;
};

export async function putMedia(
  db: D1Database,
  source: unknown,
  now: unknown,
): Promise<DbResult<MediaMeta>> {
  if (!plain(source) || !keysOnly(source, ['sha256', 'mime', 'bytes', 'width', 'height', 'data'])) return bad('validation_failed');
  if (!sha(source.sha256)) return bad('validation_failed', 'sha256');
  if (source.mime !== 'image/webp' && source.mime !== 'image/png' && source.mime !== 'image/jpeg') return bad('validation_failed', 'mime');
  if (!integer(source.bytes, 1, 409600)) return bad('validation_failed', 'bytes');
  if (!integer(source.width, 1, 2560)) return bad('validation_failed', 'width');
  if (!integer(source.height, 1, 2560)) return bad('validation_failed', 'height');
  const data = blobBytes(source.data);
  if (data === null || data.length !== source.bytes) return bad('validation_failed', 'data');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  try {
    const existing = await db.prepare(SQL.mediaGet).bind(source.sha256).first<Record<string, unknown>>();
    if (existing !== null) {
      const same = String(existing.mime) === source.mime && Number(existing.bytes) === source.bytes &&
        Number(existing.width) === source.width && Number(existing.height) === source.height &&
        blobBytes(existing.data)?.every((entry, index) => entry === data[index]) === true;
      return same ? ok(mediaMeta(existing)) : bad('validation_failed', 'sha256');
    }
    await db.prepare(SQL.mediaInsert).bind(
      source.sha256, source.mime, source.bytes, source.width, source.height, data, now,
    ).run();
    return ok({ sha256: source.sha256, mime: source.mime, bytes: source.bytes, width: source.width, height: source.height, createdAt: now });
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function getTemplateMedia(
  db: D1Database,
  id: unknown,
): Promise<DbResult<{ desktop: MediaMeta | null; phone: MediaMeta | null }>> {
  if (!templateId(id)) return bad('not_found');
  const template = await getTemplate(db, id);
  if (!template.ok) return template;
  try {
    const rows = (await db.prepare(SQL.templateMedia).bind(id).all<Record<string, unknown>>()).results;
    const result: { desktop: MediaMeta | null; phone: MediaMeta | null } = { desktop: null, phone: null };
    for (const row of rows) result[String(row.slot) as 'desktop' | 'phone'] = mediaMeta(row);
    return ok(result);
  } catch (error) {
    return sqlFailure(error);
  }
}

const promptStatement = (db: D1Database, row: PromptRow, expectedRev: number): D1PreparedStatement =>
  db.prepare(SQL.promptUpdate).bind(
    row.title, Number(row.hasPrompt), row.promptSha256, row.approvedSha256, row.category, row.categoryOverride,
    row.publishedAt, row.status, row.rev, row.publishedRev, row.firstSeenAt, row.updatedAt, row.videoId, expectedRev,
  );

const skillStatement = (db: D1Database, row: SkillRow, expectedRev: number): D1PreparedStatement =>
  db.prepare(SQL.skillUpdate).bind(
    row.status, row.rev, row.publishedRev, row.createdBy, json(row.needsCheck), row.createdAt, row.updatedAt,
    row.repoId, row.repoOwner, row.repoName, row.displayName, row.descriptionEn, row.descriptionAr, row.category,
    json(row.tags), row.licenseSpdx, row.stars, row.forks, row.pushedAt, Number(row.archived), Number(row.isFork),
    row.homepageUrl, row.installCommand, row.factsStatus, row.factsFetchedAt, Number(row.placeSkillsPage),
    Number(row.placeHome), row.language, Number(row.pinned), row.sortOrder, row.id, expectedRev,
  );

const templateStatement = (db: D1Database, row: TemplateRow, expectedRev: number): D1PreparedStatement =>
  db.prepare(SQL.templateUpdate).bind(
    row.status, row.rev, row.publishedRev, row.createdBy, json(row.needsCheck), row.createdAt, row.updatedAt,
    row.slug, row.kind, row.nameEn, row.nameAr, row.descEn, row.descAr, row.category, json(row.tags), row.previewUrl,
    row.downloadUrl, row.downloadBytes, row.licenseSpdx, Number(row.placeTemplatesPage), Number(row.placeHome),
    Number(row.placeCategory), Number(row.placeSearch), row.language, row.showFrom, row.hideAfter, Number(row.pinned),
    row.sortOrder, row.id, expectedRev,
  );

const changed = async <T>(
  result: D1Result<never>,
  read: () => Promise<DbResult<T>>,
  expectedRev: number,
): Promise<DbResult<never>> => {
  if (result.meta.changes === 1) return ok(undefined as never);
  const current = await read();
  return current.ok && 'rev' in (current.value as object)
    ? bad('conflict', undefined, Number((current.value as { rev: number }).rev))
    : bad('not_found');
};

const guardError = (error: unknown): DbResult<never> =>
  error instanceof CpSiteError ? bad('guard_failed', error.path) : (() => { throw new Error('internal'); })();

const guardPrompt = (row: PromptRow): DbResult<never> => {
  if (!row.hasPrompt) return bad('guard_failed', 'hasPrompt');
  try {
    serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [toCpPrompt(row)], skills: [], templates: [] });
    return ok(undefined as never);
  } catch (error) {
    return guardError(error);
  }
};

const guardSkill = (row: SkillRow): DbResult<never> => {
  if (row.factsStatus !== 'ok') return bad('guard_failed', 'factsStatus');
  try {
    serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [toCpSkill(row)], templates: [] });
    return ok(undefined as never);
  } catch (error) {
    return guardError(error);
  }
};

const guardTemplate = (
  row: TemplateRow,
  media: { desktop: MediaMeta | null; phone: MediaMeta | null },
): DbResult<never> => {
  if (media.desktop === null) return bad('guard_failed', 'media.desktop');
  try {
    serializeCpSite({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [toCpTemplate(row, media)] });
    return ok(undefined as never);
  } catch (error) {
    return guardError(error);
  }
};

export async function updatePrompt(
  db: D1Database,
  id: unknown,
  rev: unknown,
  fields: unknown,
  now: unknown,
): Promise<DbResult<PromptRow>> {
  if (!videoId(id)) return bad('not_found');
  if (!integer(rev, 1)) return bad('validation_failed', 'rev');
  if (!plain(fields) || !keysOnly(fields, ['categoryOverride'])) return bad('validation_failed');
  if (!own(fields, 'categoryOverride')) return bad('validation_failed', 'categoryOverride');
  if (fields.categoryOverride !== null && !promptCategory(fields.categoryOverride)) return bad('validation_failed', 'categoryOverride');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const current = await getPrompt(db, id);
  if (!current.ok) return current;
  if (current.value.rev !== rev) return bad('conflict', undefined, current.value.rev);
  const next: PromptRow = {
    ...current.value,
    categoryOverride: fields.categoryOverride as PromptRow['categoryOverride'],
    status: current.value.status === 'published' ? 'approved' : current.value.status,
    rev: current.value.rev + 1,
    updatedAt: now,
  };
  if (current.value.status === 'approved' || current.value.status === 'published') {
    const guarded = guardPrompt(next);
    if (!guarded.ok) return guarded;
  }
  try {
    const saved = await promptStatement(db, next, rev).run();
    const checked = await changed(saved, () => getPrompt(db, id), rev);
    return checked.ok ? ok(next) : checked;
  } catch (error) {
    return sqlFailure(error);
  }
}

const skillUpdateKeys = [
  'displayName', 'descriptionEn', 'descriptionAr', 'category', 'tags', 'licenseSpdx', 'homepageUrl', 'installCommand',
  'placeSkillsPage', 'placeHome', 'language', 'pinned', 'sortOrder', 'needsCheck',
] as const;

export async function updateSkill(
  db: D1Database,
  id: unknown,
  rev: unknown,
  fields: unknown,
  now: unknown,
): Promise<DbResult<SkillRow>> {
  if (!skillId(id)) return bad('not_found');
  if (!integer(rev, 1)) return bad('validation_failed', 'rev');
  if (!plain(fields) || Object.keys(fields).length === 0 || !keysOnly(fields, skillUpdateKeys)) return bad('validation_failed');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const current = await getSkill(db, id);
  if (!current.ok) return current;
  if (current.value.rev !== rev) return bad('conflict', undefined, current.value.rev);
  const candidate = normalizedSkill({
    id: current.value.id, repoOwner: current.value.repoOwner, repoName: current.value.repoName,
    displayName: current.value.displayName, descriptionEn: current.value.descriptionEn,
    descriptionAr: current.value.descriptionAr, category: current.value.category, tags: current.value.tags,
    licenseSpdx: current.value.licenseSpdx, stars: current.value.stars, forks: current.value.forks,
    pushedAt: current.value.pushedAt, archived: current.value.archived, isFork: current.value.isFork,
    homepageUrl: current.value.homepageUrl, installCommand: current.value.installCommand,
    placeSkillsPage: current.value.placeSkillsPage, placeHome: current.value.placeHome, language: current.value.language,
    pinned: current.value.pinned, sortOrder: current.value.sortOrder, repoId: current.value.repoId,
    factsStatus: current.value.factsStatus, factsFetchedAt: current.value.factsFetchedAt,
    needsCheck: current.value.needsCheck, ...fields,
  });
  if (!candidate.ok) return candidate;
  const next: SkillRow = {
    ...current.value, ...candidate.value,
    status: current.value.status === 'published' ? 'approved' : current.value.status,
    rev: current.value.rev + 1, updatedAt: now,
  };
  if (current.value.status === 'approved' || current.value.status === 'published') {
    const guarded = guardSkill(next);
    if (!guarded.ok) return guarded;
  }
  try {
    const saved = await skillStatement(db, next, rev).run();
    const checked = await changed(saved, () => getSkill(db, id), rev);
    return checked.ok ? ok(next) : checked;
  } catch (error) {
    return sqlFailure(error);
  }
}

const templateUpdateKeys = [
  'slug', 'kind', 'nameEn', 'nameAr', 'descEn', 'descAr', 'category', 'tags', 'previewUrl', 'downloadUrl',
  'downloadBytes', 'licenseSpdx', 'placeTemplatesPage', 'placeHome', 'placeCategory', 'placeSearch', 'language',
  'showFrom', 'hideAfter', 'pinned', 'sortOrder', 'needsCheck',
] as const;

export async function updateTemplate(
  db: D1Database,
  id: unknown,
  rev: unknown,
  fields: unknown,
  now: unknown,
): Promise<DbResult<TemplateRow>> {
  if (!templateId(id)) return bad('not_found');
  if (!integer(rev, 1)) return bad('validation_failed', 'rev');
  if (!plain(fields) || Object.keys(fields).length === 0 || !keysOnly(fields, templateUpdateKeys)) return bad('validation_failed');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const current = await getTemplate(db, id);
  if (!current.ok) return current;
  if (current.value.rev !== rev) return bad('conflict', undefined, current.value.rev);
  const candidate = normalizedTemplate({
    id: current.value.id, slug: current.value.slug, kind: current.value.kind, nameEn: current.value.nameEn,
    nameAr: current.value.nameAr, descEn: current.value.descEn, descAr: current.value.descAr,
    category: current.value.category, tags: current.value.tags, previewUrl: current.value.previewUrl,
    downloadUrl: current.value.downloadUrl, downloadBytes: current.value.downloadBytes,
    licenseSpdx: current.value.licenseSpdx, placeTemplatesPage: current.value.placeTemplatesPage,
    placeHome: current.value.placeHome, placeCategory: current.value.placeCategory, placeSearch: current.value.placeSearch,
    language: current.value.language, showFrom: current.value.showFrom, hideAfter: current.value.hideAfter,
    pinned: current.value.pinned, sortOrder: current.value.sortOrder, needsCheck: current.value.needsCheck, ...fields,
  });
  if (!candidate.ok) return candidate;
  const next: TemplateRow = {
    ...current.value, ...candidate.value,
    status: current.value.status === 'published' ? 'approved' : current.value.status,
    rev: current.value.rev + 1, updatedAt: now,
  };
  if (current.value.status === 'approved' || current.value.status === 'published') {
    const media = await getTemplateMedia(db, id);
    if (!media.ok) return media;
    const guarded = guardTemplate(next, media.value);
    if (!guarded.ok) return guarded;
  }
  try {
    const saved = await templateStatement(db, next, rev).run();
    const checked = await changed(saved, () => getTemplate(db, id), rev);
    return checked.ok ? ok(next) : checked;
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function deleteSkill(
  db: D1Database,
  id: unknown,
  rev: unknown,
  now: unknown,
): Promise<DbResult<{ rev: number }>> {
  if (!skillId(id)) return bad('not_found');
  if (!integer(rev, 1)) return bad('validation_failed', 'rev');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const current = await getSkill(db, id);
  if (!current.ok) return current;
  if (current.value.rev !== rev) return bad('conflict', undefined, current.value.rev);
  try {
    const result = await db.prepare(SQL.skillDelete).bind(now, now, rev + 1, id, rev).run();
    const checked = await changed(result, () => getSkill(db, id), rev);
    return checked.ok ? ok({ rev: rev + 1 }) : checked;
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function deleteTemplate(
  db: D1Database,
  id: unknown,
  rev: unknown,
  now: unknown,
): Promise<DbResult<{ rev: number }>> {
  if (!templateId(id)) return bad('not_found');
  if (!integer(rev, 1)) return bad('validation_failed', 'rev');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const current = await getTemplate(db, id);
  if (!current.ok) return current;
  if (current.value.rev !== rev) return bad('conflict', undefined, current.value.rev);
  try {
    const result = await db.prepare(SQL.templateDelete).bind(now, now, rev + 1, id, rev).run();
    const checked = await changed(result, () => getTemplate(db, id), rev);
    return checked.ok ? ok({ rev: rev + 1 }) : checked;
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function setTemplateMedia(
  db: D1Database,
  id: unknown,
  rev: unknown,
  slot: unknown,
  mediaSha: unknown,
  now: unknown,
): Promise<DbResult<TemplateRow>> {
  if (!templateId(id)) return bad('not_found');
  if (!integer(rev, 1)) return bad('validation_failed', 'rev');
  if (slot !== 'desktop' && slot !== 'phone') return bad('validation_failed', 'slot');
  if (mediaSha !== null && !sha(mediaSha)) return bad('validation_failed', 'sha256');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const current = await getTemplate(db, id);
  if (!current.ok) return current;
  if (current.value.rev !== rev) return bad('conflict', undefined, current.value.rev);
  const currentMedia = await getTemplateMedia(db, id);
  if (!currentMedia.ok) return currentMedia;
  let selected: MediaMeta | null = null;
  if (mediaSha !== null) {
    try {
      const raw = await db.prepare(SQL.mediaGet).bind(mediaSha).first<Record<string, unknown>>();
      if (raw === null) return bad('validation_failed', 'sha256');
      selected = mediaMeta(raw);
    } catch (error) {
      return sqlFailure(error);
    }
  }
  const nextMedia = { ...currentMedia.value, [slot]: selected };
  const next: TemplateRow = {
    ...current.value,
    status: current.value.status === 'published' ? 'approved' : current.value.status,
    rev: current.value.rev + 1,
    updatedAt: now,
  };
  if (current.value.status === 'approved' || current.value.status === 'published') {
    const guarded = guardTemplate(next, nextMedia);
    if (!guarded.ok) return guarded;
  }
  try {
    const mediaStatement = mediaSha === null
      ? db.prepare(SQL.templateMediaDelete).bind(id, slot, id, rev)
      : db.prepare(SQL.templateMediaPut).bind(id, slot, mediaSha, id, rev);
    const results = await db.batch([mediaStatement, templateStatement(db, next, rev)]);
    if (results[1].meta.changes !== 1) {
      const latest = await getTemplate(db, id);
      return latest.ok ? bad('conflict', undefined, latest.value.rev) : bad('not_found');
    }
    return ok(next);
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function transition(
  db: D1Database,
  kind: unknown,
  id: unknown,
  input: unknown,
  now: unknown,
): Promise<DbResult<PromptRow | SkillRow | TemplateRow>> {
  if (kind !== 'prompt' && kind !== 'skill' && kind !== 'template') return bad('validation_failed', 'kind');
  if (!plain(input) || !keysOnly(input, ['to', 'rev', 'actor'])) return bad('validation_failed');
  if (typeof input.to !== 'string' || !integer(input.rev, 1) ||
    (input.actor !== 'owner' && input.actor !== 'token' && input.actor !== 'system')) return bad('validation_failed');
  if (!timestamp(now)) return bad('validation_failed', 'now');
  const read = kind === 'prompt' ? getPrompt(db, id) : kind === 'skill' ? getSkill(db, id) : getTemplate(db, id);
  const current = await read;
  if (!current.ok) return current;
  if (current.value.rev !== input.rev) return bad('conflict', undefined, current.value.rev);
  if (!canTransition(current.value.status, input.to, input.actor)) return bad('transition_not_allowed');
  const publishing = current.value.status === 'approved' && input.to === 'published' && input.actor === 'system';
  const next = {
    ...current.value,
    status: input.to as Status,
    rev: publishing ? current.value.rev : current.value.rev + 1,
    publishedRev: publishing ? current.value.rev : current.value.publishedRev,
    updatedAt: now,
  };
  if (input.to === 'approved') {
    const guarded = kind === 'prompt'
      ? guardPrompt(next as PromptRow)
      : kind === 'skill'
        ? guardSkill(next as SkillRow)
        : await getTemplateMedia(db, id).then((media) => media.ok ? guardTemplate(next as TemplateRow, media.value) : media);
    if (!guarded.ok) return guarded;
    if (kind === 'prompt') (next as PromptRow).approvedSha256 = (next as PromptRow).promptSha256;
  }
  try {
    const statement = kind === 'prompt'
      ? promptStatement(db, next as PromptRow, input.rev)
      : kind === 'skill'
        ? skillStatement(db, next as SkillRow, input.rev)
        : templateStatement(db, next as TemplateRow, input.rev);
    const result = await statement.run();
    if (result.meta.changes !== 1) {
      const latest = kind === 'prompt' ? await getPrompt(db, id) : kind === 'skill' ? await getSkill(db, id) : await getTemplate(db, id);
      return latest.ok ? bad('conflict', undefined, latest.value.rev) : bad('not_found');
    }
    return ok(next);
  } catch (error) {
    return sqlFailure(error);
  }
}

// PR #35 N-1 (D-1): bounded reads for token listings and review targets; additions only.
export async function listSkillsByAuthor(db: D1Database, author: unknown, afterId: unknown, limit: unknown): Promise<DbResult<SkillRow[]>> {
  if (typeof author !== 'string' || author.length < 1 || author.length > 64) return bad('validation_failed', 'createdBy');
  const after = afterId === null ? null : skillId(afterId) ? afterId : undefined;
  if (after === undefined) return bad('validation_failed', 'after');
  if (!integer(limit, 1, 51)) return bad('validation_failed', 'limit');
  try {
    return ok((await db.prepare(SQL.skillByAuthor).bind(author, after, after, limit).all<Record<string, unknown>>()).results.map(skillRow));
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function listTemplatesByAuthor(db: D1Database, author: unknown, afterId: unknown, limit: unknown): Promise<DbResult<TemplateRow[]>> {
  if (typeof author !== 'string' || author.length < 1 || author.length > 64) return bad('validation_failed', 'createdBy');
  const after = afterId === null ? null : templateId(afterId) ? afterId : undefined;
  if (after === undefined) return bad('validation_failed', 'after');
  if (!integer(limit, 1, 51)) return bad('validation_failed', 'limit');
  try {
    return ok((await db.prepare(SQL.templateByAuthor).bind(author, after, after, limit).all<Record<string, unknown>>()).results.map(templateRow));
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function getSkillsByIds(db: D1Database, ids: unknown): Promise<DbResult<SkillRow[]>> {
  if (!Array.isArray(ids) || ids.length > 200 || !ids.every(skillId)) return bad('validation_failed', 'ids');
  if (ids.length === 0) return ok([]);
  try {
    return ok((await db.prepare(SQL.skillByIds).bind(JSON.stringify(ids)).all<Record<string, unknown>>()).results.map(skillRow));
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function getTemplatesByIds(db: D1Database, ids: unknown): Promise<DbResult<TemplateRow[]>> {
  if (!Array.isArray(ids) || ids.length > 200 || !ids.every(templateId)) return bad('validation_failed', 'ids');
  if (ids.length === 0) return ok([]);
  try {
    return ok((await db.prepare(SQL.templateByIds).bind(JSON.stringify(ids)).all<Record<string, unknown>>()).results.map(templateRow));
  } catch (error) {
    return sqlFailure(error);
  }
}

export async function getTemplateMediaByIds(
  db: D1Database,
  ids: unknown,
): Promise<DbResult<Map<string, { desktop: MediaMeta | null; phone: MediaMeta | null }>>> {
  if (!Array.isArray(ids) || ids.length > 50 || !ids.every(templateId)) return bad('validation_failed', 'ids');
  const result = new Map<string, { desktop: MediaMeta | null; phone: MediaMeta | null }>();
  if (ids.length === 0) return ok(result);
  try {
    for (const row of (await db.prepare(SQL.templateMediaByIds).bind(JSON.stringify(ids)).all<Record<string, unknown>>()).results) {
      const slot = row.slot;
      if (slot !== 'desktop' && slot !== 'phone') return bad('validation_failed', 'slot');
      const key = String(row.template_id);
      const entry = result.get(key) ?? { desktop: null, phone: null };
      entry[slot] = mediaMeta(row);
      result.set(key, entry);
    }
    return ok(result);
  } catch (error) {
    return sqlFailure(error);
  }
}

// B96: Read prompts once instead of re-reading the table for each export page.
export async function allPromptRows(db: D1Database): Promise<PromptRow[]> {
  return (await db.prepare(SQL.promptList).all<Record<string, unknown>>()).results.map(promptRow);
}

// B96: Keep the existing non-deleted skill selection and order without JS paging.
export async function allSkillRows(db: D1Database): Promise<SkillRow[]> {
  return (await db.prepare(SQL.skillList).all<Record<string, unknown>>()).results.map(skillRow);
}

// B96: Keep the existing non-deleted template selection and order without JS paging.
export async function allTemplateRows(db: D1Database): Promise<TemplateRow[]> {
  return (await db.prepare(SQL.templateList).all<Record<string, unknown>>()).results.map(templateRow);
}

// B96: Fetch metadata for non-deleted templates together, without the media BLOB.
export async function allTemplateMedia(db: D1Database): Promise<Map<string, { desktop: MediaMeta | null; phone: MediaMeta | null }>> {
  const SQL = {
    media: 'SELECT tm.template_id, tm.slot, m.sha256, m.mime, m.bytes, m.width, m.height, m.created_at FROM template_media tm JOIN media m ON m.sha256 = tm.sha256 JOIN templates t ON t.id = tm.template_id WHERE t.deleted_at IS NULL ORDER BY tm.template_id, tm.slot',
  } as const;
  const result = new Map<string, { desktop: MediaMeta | null; phone: MediaMeta | null }>();
  const rows = (await db.prepare(SQL.media).all<Record<string, unknown>>()).results;
  for (const row of rows) {
    const slot = row.slot;
    if (slot !== 'desktop' && slot !== 'phone') throw new Error('internal');
    const key = String(row.template_id);
    const entry = result.get(key) ?? { desktop: null, phone: null };
    entry[slot] = mediaMeta(row);
    result.set(key, entry);
  }
  return result;
}

// B96: Reuse the guarded transition statements for batched system publishing.
export function publishStatement(db: D1Database, kind: 'prompt' | 'skill' | 'template', row: PromptRow | SkillRow | TemplateRow, now: string): D1PreparedStatement | null {
  if (!canTransition(row.status, 'published', 'system')) return null;
  const next = { ...row, status: 'published' as const, publishedRev: row.rev, updatedAt: now };
  return kind === 'prompt' ? promptStatement(db, next as PromptRow, row.rev)
    : kind === 'skill' ? skillStatement(db, next as SkillRow, row.rev)
      : templateStatement(db, next as TemplateRow, row.rev);
}
