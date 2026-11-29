import type { D1Database } from '../db';
import { jsonResponse } from '../http';

const SQL = {
  counts: 'SELECT status, COUNT(*) AS count FROM prompts GROUP BY status',
  skillCounts: 'SELECT status, COUNT(*) AS count FROM skills WHERE deleted_at IS NULL GROUP BY status',
  templateCounts: 'SELECT status, COUNT(*) AS count FROM templates WHERE deleted_at IS NULL GROUP BY status',
  runs: 'SELECT * FROM sync_runs ORDER BY id DESC',
  proposals: 'SELECT COUNT(*) AS count FROM proposals WHERE status = \'pending\'',
  changed: 'SELECT COUNT(*) AS count FROM prompts WHERE has_prompt = 1 AND approved_sha256 IS NOT NULL AND prompt_sha256 <> approved_sha256',
} as const;

const counts = async (db: D1Database, sql: string): Promise<Record<string, number>> => {
  const rows = (await db.prepare(sql).all<{ status: string; count: number }>()).results;
  return Object.fromEntries(rows.map((row) => [row.status, Number(row.count)]));
};

export async function readOverview(db: D1Database): Promise<Response> {
  const runs = (await db.prepare(SQL.runs).all<Record<string, unknown>>()).results;
  const last = (source: string): Record<string, unknown> | null => runs.find((row) => row.source === source) ?? null;
  const proposals = await db.prepare(SQL.proposals).first<{ count: number }>();
  const changed = await db.prepare(SQL.changed).first<{ count: number }>();
  return jsonResponse(200, {
    counts: {
      prompts: await counts(db, SQL.counts), skills: await counts(db, SQL.skillCounts), templates: await counts(db, SQL.templateCounts),
    },
    lastRuns: { youtube: last('youtube'), publish_check: last('publish_check') },
    pendingProposals: proposals === null ? 0 : Number(proposals.count),
    changedSinceApproval: changed === null ? 0 : Number(changed.count),
  });
}
