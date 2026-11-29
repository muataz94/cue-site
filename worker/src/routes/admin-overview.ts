import type { D1Database } from '../db';
import { jsonResponse } from '../http';

const SQL = {
  counts: 'SELECT status, COUNT(*) AS count FROM prompts GROUP BY status',
  skillCounts: 'SELECT status, COUNT(*) AS count FROM skills WHERE deleted_at IS NULL GROUP BY status',
  templateCounts: 'SELECT status, COUNT(*) AS count FROM templates WHERE deleted_at IS NULL GROUP BY status',
  runs: 'SELECT * FROM sync_runs ORDER BY id DESC LIMIT 2',
  proposals: 'SELECT COUNT(*) AS count FROM proposals WHERE status = \'pending\'',
  changed: 'SELECT COUNT(*) AS count FROM prompts WHERE has_prompt = 1 AND approved_sha256 IS NOT NULL AND prompt_sha256 <> approved_sha256',
} as const;

const counts = (rows: { status: string; count: number }[]): Record<string, number> => {
  return Object.fromEntries(rows.map((row) => [row.status, Number(row.count)]));
};

export async function readOverview(db: D1Database): Promise<Response> {
  const runs = (await db.prepare(SQL.runs).all<Record<string, unknown>>()).results;
  const last = (source: string): Record<string, unknown> | null => runs.find((row) => row.source === source) ?? null;
  const proposals = await db.prepare(SQL.proposals).first<{ count: number }>();
  const changed = await db.prepare(SQL.changed).first<{ count: number }>();
  const prompts = (await db.prepare(SQL.counts).all<{ status: string; count: number }>()).results;
  const skills = (await db.prepare(SQL.skillCounts).all<{ status: string; count: number }>()).results;
  const templates = (await db.prepare(SQL.templateCounts).all<{ status: string; count: number }>()).results;
  return jsonResponse(200, {
    counts: {
      prompts: counts(prompts), skills: counts(skills), templates: counts(templates),
    },
    lastRuns: { youtube: last('youtube'), publish_check: last('publish_check') },
    pendingProposals: proposals === null ? 0 : Number(proposals.count),
    changedSinceApproval: changed === null ? 0 : Number(changed.count),
  });
}
