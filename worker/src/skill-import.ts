import { parseGithubRepoUrl, validateHttpsUrl, validateSpdx } from '../../src/lib/cp/validate';
import { draftSkillText, validateDraft, type Draft } from './ai-draft';
import { isoNow } from './clock';
import { getSkill, type D1Database, type SkillRow } from './db';
import type { AiBinding } from './env';
import { createGithubCache, fetchReadme, fetchRepo, type RepoParts } from './github';
import { newId } from './ids';
import { extractInstallCommand, readmeExcerpt } from './readme';

// Skill import from a GitHub link (Task 13l). The row is created here, in its own SQL, because state.ts has no system move into
// pending_review. The status is fixed: nothing from GitHub or from Workers AI can change it.

export type ImportDeps = {
  createdBy?: string;
  db: D1Database;
  fetchFn: typeof fetch;
  ai: AiBinding | undefined;
  clock: () => number;
  random: (n: number) => Uint8Array;
  settings: { aiDrafting: 'workers_ai' | 'off' };
};
export type Warning = 'archived' | 'fork' | 'no_license';
export type ImportResult =
  | { ok: true; status: 201 | 202; skill: SkillRow; warnings: Warning[] }
  | { ok: false; code: 'validation_failed'; reason: 'invalid' | 'not_found' | 'taken' }
  | { ok: false; code: 'upstream_unavailable' };

const SQL = {
  taken: 'SELECT id FROM skills WHERE (lower(repo_owner) = lower(?) AND lower(repo_name) = lower(?) AND deleted_at IS NULL) OR (repo_id = ? AND deleted_at IS NULL)',
  insert: 'INSERT INTO skills(id, status, rev, published_rev, created_by, needs_check, created_at, updated_at, deleted_at, repo_id, repo_owner, repo_name, display_name, description_en, description_ar, category, tags, license_spdx, stars, forks, pushed_at, archived, is_fork, homepage_url, install_command, facts_status, facts_fetched_at, place_skills_page, place_home, language, pinned, sort_order) VALUES(?, \'pending_review\', 1, NULL, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, \'en_ar\', 0, 1000)',
  pending: 'SELECT id, repo_owner, repo_name, description_en, description_ar, rev FROM skills WHERE facts_status IN (\'pending\', \'rate_limited\') AND deleted_at IS NULL ORDER BY COALESCE(facts_fetched_at, created_at) ASC, created_at ASC, id ASC LIMIT 1',
  attempted: 'UPDATE skills SET facts_fetched_at = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  facts: 'UPDATE skills SET rev = rev + 1, updated_at = ?, repo_id = ?, license_spdx = ?, stars = ?, forks = ?, pushed_at = ?, archived = ?, is_fork = ?, homepage_url = COALESCE(homepage_url, ?), install_command = COALESCE(install_command, ?), description_en = COALESCE(description_en, ?), description_ar = COALESCE(description_ar, ?), category = CASE WHEN category = \'other\' THEN ? ELSE category END, tags = CASE WHEN tags = \'[]\' THEN ? ELSE tags END, facts_status = \'ok\', facts_fetched_at = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  gone: 'UPDATE skills SET rev = rev + 1, updated_at = ?, facts_status = \'not_found\' WHERE id = ? AND rev = ? AND deleted_at IS NULL',
} as const;

// The field names db.ts accepts in needs_check: every imported text field is drafted or empty, so each one is marked.
const NEEDS_CHECK = ['category', 'description_ar', 'description_en', 'install_command', 'tags'];

type Facts = {
  repoId: number;
  parts: RepoParts;
  description: string | null;
  licenseSpdx: string | null;
  stars: number | null;
  forks: number | null;
  pushedAt: string | null;
  archived: boolean;
  isFork: boolean;
  homepageUrl: string | null;
};

const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown): number | null => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null);
const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

// Warnings are derived from the row, never stored: db.ts only accepts five field names in needs_check. Before the facts are
// fetched (rate_limited, pending) the licence is unknown, not missing, so no_license is not reported (audit L5).
export function warningsOf(skill: SkillRow): Warning[] {
  return [...(skill.archived ? ['archived' as const] : []), ...(skill.isFork ? ['fork' as const] : []), ...(skill.factsStatus === 'ok' && skill.licenseSpdx === null ? ['no_license' as const] : [])];
}

function parseFacts(body: string, submitted: RepoParts): Facts | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (!plain(value) || typeof value.id !== 'number' || !Number.isSafeInteger(value.id) || value.id < 1) return null;
  // After a rename redirect the response names the repository now; trust it only when it is a valid owner and repo.
  const login = plain(value.owner) ? text(value.owner.login) : null;
  const name = text(value.name);
  const canonical = login !== null && name !== null ? parseGithubRepoUrl(`https://github.com/${login}/${name}`) : null;
  const license = plain(value.license) ? text(value.license.spdx_id) : null;
  const spdx = license === null ? null : validateSpdx(license);
  const pushed = text(value.pushed_at);
  const homepage = text(value.homepage);
  const home = homepage === null ? null : validateHttpsUrl(homepage);
  return {
    repoId: value.id,
    parts: canonical !== null && canonical.owner === login && canonical.repo === name ? { owner: canonical.owner, repo: canonical.repo } : submitted,
    description: text(value.description),
    licenseSpdx: spdx !== null && spdx.ok ? spdx.value : null,
    stars: count(value.stargazers_count),
    forks: count(value.forks_count),
    pushedAt: pushed !== null && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(pushed) ? pushed : null,
    archived: value.archived === true,
    isFork: value.fork === true,
    homepageUrl: home !== null && home.ok ? home.value : null,
  };
}

// The README is data: its excerpt goes to the draft, its install command is only extracted, and nothing is run.
async function readmeText(deps: ImportDeps, parts: RepoParts, nowIso: string): Promise<string> {
  const read = await fetchReadme(deps.fetchFn, createGithubCache(deps.db, nowIso), parts);
  return read.kind === 'ok' ? read.text : '';
}

const draftFor = (deps: ImportDeps, name: string, description: string | null, readme: string): Promise<Draft | null> =>
  draftSkillText(deps.ai, { name, description: description ?? '', readmeExcerpt: readmeExcerpt(readme, 16384) }, deps.settings.aiDrafting);

const isUnique = (error: unknown): boolean => error instanceof Error && /UNIQUE/i.test(error.message);

export async function importSkill(deps: ImportDeps, url: unknown, draft?: Draft): Promise<ImportResult> {
  const author = deps.createdBy === undefined ? 'owner' : deps.createdBy;
  if (typeof author !== 'string' || (author !== 'owner' && (author.length !== 35 || !/^token:tk_[0-9A-HJKMNP-TV-Z]{26}$/.test(author)))) return { ok: false, code: 'validation_failed', reason: 'invalid' };
  const submitted = typeof url === 'string' ? parseGithubRepoUrl(url) : null;
  if (submitted === null) return { ok: false, code: 'validation_failed', reason: 'invalid' };
  const parts: RepoParts = { owner: submitted.owner, repo: submitted.repo };
  const taken = async (owner: string, repo: string, repoId: number | null): Promise<boolean> =>
    (await deps.db.prepare(SQL.taken).bind(owner, repo, repoId).first()) !== null;
  if (await taken(parts.owner, parts.repo, null)) return { ok: false, code: 'validation_failed', reason: 'taken' };

  const nowMs = deps.clock();
  const now = isoNow(nowMs);
  const repo = await fetchRepo(deps.fetchFn, createGithubCache(deps.db, now), parts);
  if (repo.kind === 'not_found') return { ok: false, code: 'validation_failed', reason: 'not_found' };
  if (repo.kind === 'unavailable') return { ok: false, code: 'upstream_unavailable' };

  const id = newId('sk', nowMs, deps.random);
  const needsCheck = JSON.stringify(NEEDS_CHECK);
  let status: 201 | 202 = 201;
  let values: (string | number | null)[];
  if (repo.kind === 'rate_limited') {
    // GitHub is limiting us: keep the link, mark the facts for the cron to fetch later.
    status = 202;
    values = [id, author, needsCheck, now, now, null, parts.owner, parts.repo, parts.repo.slice(0, 80), null, null, 'other', '[]', null, null, null, null, 0, 0, null, null, 'rate_limited', null];
  } else {
    const facts = parseFacts(repo.text, parts);
    if (facts === null) return { ok: false, code: 'upstream_unavailable' };
    if (await taken(facts.parts.owner, facts.parts.repo, facts.repoId)) return { ok: false, code: 'validation_failed', reason: 'taken' };
    const readme = await readmeText(deps, facts.parts, now);
    // A tool-supplied draft (13n) passes the same checks as an AI draft; a draft that fails leaves the fields empty (audit L6).
    const drafted = draft !== undefined ? validateDraft(draft) : await draftFor(deps, facts.parts.repo, facts.description, readme);
    values = [
      id, author, needsCheck, now, now, facts.repoId, facts.parts.owner, facts.parts.repo, facts.parts.repo.slice(0, 80),
      drafted === null ? null : drafted.descriptionEn, drafted === null ? null : drafted.descriptionAr,
      drafted === null ? 'other' : drafted.category, JSON.stringify(drafted === null ? [] : drafted.tags),
      facts.licenseSpdx, facts.stars, facts.forks, facts.pushedAt, Number(facts.archived), Number(facts.isFork), facts.homepageUrl,
      extractInstallCommand(readme), 'ok', now,
    ];
  }
  try {
    await deps.db.prepare(SQL.insert).bind(...values).run();
  } catch (error) {
    if (isUnique(error)) return { ok: false, code: 'validation_failed', reason: 'taken' };
    throw error;
  }
  const created = await getSkill(deps.db, id);
  if (!created.ok) throw new Error('internal');
  return { ok: true, status, skill: created.value, warnings: warningsOf(created.value) };
}

// Cron (13l): retry the facts of at most one skill per run, the pending or rate limited one that has waited longest: a row
// never tried goes by created_at, a row already tried by its last attempt (facts_fetched_at), so one row that keeps failing
// cannot block the queue (audit M1). It fills facts and empty fields only; anything the owner already wrote stays. Refreshing
// stale ok skills belongs to 13m.
export async function retryPendingFacts(deps: ImportDeps): Promise<{ retried: number; id: string | null }> {
  const row = await deps.db.prepare(SQL.pending).first<Record<string, unknown>>();
  if (row === null) return { retried: 0, id: null };
  const id = String(row.id);
  const rev = Number(row.rev);
  const parts: RepoParts = { owner: String(row.repo_owner), repo: String(row.repo_name) };
  const now = isoNow(deps.clock());
  const repo = await fetchRepo(deps.fetchFn, createGithubCache(deps.db, now), parts);
  if (repo.kind === 'not_found') {
    await deps.db.prepare(SQL.gone).bind(now, id, rev).run();
    return { retried: 1, id };
  }
  // A failed attempt only stamps facts_fetched_at, which moves the row to the back of the queue; facts_status, rev and every
  // owner field stay as they are.
  const attempted = async (): Promise<void> => {
    await deps.db.prepare(SQL.attempted).bind(now, id, rev).run();
  };
  if (repo.kind !== 'ok') {
    await attempted();
    return { retried: 1, id };
  }
  const facts = parseFacts(repo.text, parts);
  if (facts === null) {
    await attempted();
    return { retried: 1, id };
  }
  const readme = await readmeText(deps, parts, now);
  const needsText = row.description_en === null || row.description_ar === null;
  const drafted = needsText ? await draftFor(deps, parts.repo, facts.description, readme) : null;
  try {
    await deps.db.prepare(SQL.facts).bind(
      now, facts.repoId, facts.licenseSpdx, facts.stars, facts.forks, facts.pushedAt, Number(facts.archived), Number(facts.isFork),
      facts.homepageUrl, extractInstallCommand(readme), drafted === null ? null : drafted.descriptionEn, drafted === null ? null : drafted.descriptionAr,
      drafted === null ? 'other' : drafted.category, JSON.stringify(drafted === null ? [] : drafted.tags), now, id, rev,
    ).run();
  } catch (error) {
    // Another row already owns this repository id; leave this one for the owner to resolve, at the back of the queue.
    if (!isUnique(error)) throw error;
    await attempted();
  }
  return { retried: 1, id };
}
