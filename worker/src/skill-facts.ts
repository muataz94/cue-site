import { isoNow } from './clock';
import type { D1Database } from './db';
import { createGithubCache, fetchRepo } from './github';

// Cron (13m, P16): refresh the GitHub facts of at most one stale approved-facts skill per run, after the 13l retry. One
// unauthenticated request (fetchRepo, with the cached ETag); the README is not read again. Only the facts columns can change,
// and only when they moved enough to be worth a bot PR (churn guard); owner fields are never touched. Every failure stamps
// facts_fetched_at only, so a failing row moves to the back of the queue (audit M1); nothing is ever hidden here.

export type RefreshDeps = { db: D1Database; fetchFn: typeof fetch; clock: () => number };
export type RefreshResult = { refreshed: 0 | 1; id: string | null; outcome: 'none' | 'ok' | 'no_change' | 'error' };

const SQL = {
  stale: 'SELECT id, rev, repo_owner, repo_name, repo_id, stars, forks, pushed_at, archived, is_fork FROM skills WHERE status IN (\'approved\', \'published\') AND facts_status = \'ok\' AND deleted_at IS NULL AND (facts_fetched_at IS NULL OR facts_fetched_at < ?) ORDER BY facts_fetched_at IS NOT NULL, facts_fetched_at ASC, id ASC LIMIT 1',
  stamp: 'UPDATE skills SET facts_fetched_at = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  gone: 'UPDATE skills SET facts_status = \'not_found\', facts_fetched_at = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  facts: 'UPDATE skills SET rev = rev + 1, updated_at = ?, stars = ?, forks = ?, pushed_at = ?, archived = ?, is_fork = ?, repo_id = CASE WHEN repo_id IS NULL AND NOT EXISTS (SELECT 1 FROM skills AS other WHERE other.repo_id = ? AND other.deleted_at IS NULL AND other.id <> ?) THEN ? ELSE repo_id END, facts_fetched_at = ? WHERE id = ? AND rev = ? AND deleted_at IS NULL',
  run: 'INSERT INTO sync_runs(source, started_at, finished_at, status, found, added, updated, error_code) VALUES(\'skill_facts\', ?, ?, ?, 1, 0, ?, ?)',
} as const;

const DAY_MS = 86_400_000;
// Exactly the skills.pushed_at column GLOB (0001_init.sql), field by field.
const PUSHED = /^[0-9]{4}-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z$/;

type Facts = { repoId: number; stars: number | null; forks: number | null; pushedAt: string | null; archived: boolean; isFork: boolean };

const plain = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const count = (value: unknown): number | null => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null);
const nullableCount = (value: unknown): number | null => (value === null || value === undefined ? null : count(value));

function parseFacts(body: string): Facts | null {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return null;
  }
  if (!plain(value) || typeof value.id !== 'number' || !Number.isSafeInteger(value.id) || value.id < 1) return null;
  // A pushed_at string the column would refuse is a bad payload, not a missing date.
  if (typeof value.pushed_at === 'string' && !PUSHED.test(value.pushed_at)) return null;
  const pushed = typeof value.pushed_at === 'string' ? value.pushed_at : null;
  return { repoId: value.id, stars: count(value.stargazers_count), forks: count(value.forks_count), pushedAt: pushed, archived: value.archived === true, isFork: value.fork === true };
}

// A count moved when one side is null or 0, or by at least max(10, ceil(old * 10%)).
function countMoved(before: number | null, after: number | null): boolean {
  if (before === after) return false;
  if (before === null || after === null || before === 0 || after === 0) return true;
  return Math.abs(after - before) >= Math.max(10, Math.ceil(before * 0.1));
}
function dateMoved(before: string | null, after: string | null): boolean {
  if (before === after) return false;
  if (before === null || after === null) return true;
  return Math.abs(Date.parse(after) - Date.parse(before)) >= 7 * DAY_MS;
}

export async function refreshStaleSkill(deps: RefreshDeps): Promise<RefreshResult> {
  const nowMs = deps.clock();
  const now = isoNow(nowMs);
  const row = await deps.db.prepare(SQL.stale).bind(isoNow(nowMs - DAY_MS)).first<Record<string, unknown>>();
  if (row === null) return { refreshed: 0, id: null, outcome: 'none' };
  const id = String(row.id);
  const rev = Number(row.rev);
  const record = async (status: 'ok' | 'no_change' | 'error', updated: number, code: string | null): Promise<void> => {
    await deps.db.prepare(SQL.run).bind(now, now, status, updated, code).run();
  };
  // Every write is guarded by rev: 0 changed rows means the owner edited the row meanwhile; report it, never ok or no_change.
  const conflict = async (): Promise<RefreshResult> => {
    await record('error', 0, 'rev_conflict');
    return { refreshed: 1, id, outcome: 'error' };
  };
  const stampOnly = async (status: 'no_change' | 'error', code: string | null): Promise<RefreshResult> => {
    const stamped = await deps.db.prepare(SQL.stamp).bind(now, id, rev).run();
    if (stamped.meta.changes === 0) return conflict();
    await record(status, 0, code);
    return { refreshed: 1, id, outcome: status };
  };

  const repo = await fetchRepo(deps.fetchFn, createGithubCache(deps.db, now), { owner: String(row.repo_owner), repo: String(row.repo_name) });
  if (repo.kind === 'not_found') {
    // Shown in the CP; only the owner hides a skill.
    const gone = await deps.db.prepare(SQL.gone).bind(now, id, rev).run();
    if (gone.meta.changes === 0) return conflict();
    await record('error', 0, 'not_found');
    return { refreshed: 1, id, outcome: 'error' };
  }
  // 403/429 (rate_limited) and timeouts, 5xx or redirects (unavailable). A 304 arrives as ok with the cached body.
  if (repo.kind !== 'ok') return stampOnly('error', repo.kind);
  const facts = parseFacts(repo.text);
  if (facts === null) return stampOnly('error', 'bad_json');
  // A different repository now answers at this name (deleted and re-created): never copy its facts; the owner resolves it.
  if (row.repo_id !== null && row.repo_id !== facts.repoId) return stampOnly('error', 'repo_changed');

  const moved =
    (row.archived === 1) !== facts.archived ||
    (row.is_fork === 1) !== facts.isFork ||
    countMoved(nullableCount(row.stars), facts.stars) ||
    countMoved(nullableCount(row.forks), facts.forks) ||
    dateMoved(typeof row.pushed_at === 'string' ? row.pushed_at : null, facts.pushedAt);
  if (!moved) return stampOnly('no_change', null);

  let written: number;
  try {
    written = (await deps.db.prepare(SQL.facts).bind(
      now, facts.stars, facts.forks, facts.pushedAt, Number(facts.archived), Number(facts.isFork), facts.repoId, id, facts.repoId, now, id, rev,
    ).run()).meta.changes;
  } catch {
    // Stamp so the row goes to the back of the queue; if the stamp also throws, cp.ts's catch takes it.
    return stampOnly('error', 'write_failed');
  }
  if (written === 0) return conflict();
  await record('ok', 1, null);
  return { refreshed: 1, id, outcome: 'ok' };
}
