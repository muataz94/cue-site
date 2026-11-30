import type { D1Database } from './db';

const SQL = { get: 'SELECT mime, data FROM media WHERE sha256 = ?' } as const;

export async function getMediaBytes(
  db: D1Database,
  sha: string,
): Promise<{ mime: string; data: Uint8Array<ArrayBuffer> } | null> {
  if (!/^[0-9a-f]{64}$/.test(sha)) return null;
  const row = await db.prepare(SQL.get).bind(sha).first<{ mime: string; data: unknown }>();
  if (row === null) return null;
  let data: Uint8Array<ArrayBuffer> | null = null;
  if (row.data instanceof Uint8Array) data = new Uint8Array(row.data);
  else if (row.data instanceof ArrayBuffer) data = new Uint8Array(row.data);
  else if (Array.isArray(row.data) && row.data.every((entry) => typeof entry === 'number' && Number.isInteger(entry) && entry >= 0 && entry <= 255)) {
    data = new Uint8Array(row.data);
  }
  return data === null ? null : { mime: String(row.mime), data };
}
