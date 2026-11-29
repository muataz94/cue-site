import type { D1Database } from '../db';
import { cpSecurityHeaders, errorResponse } from '../http';
import { getMediaBytes } from '../media-store';

export async function readMediaPreview(db: D1Database, sha: string, head: boolean): Promise<Response> {
  const media = await getMediaBytes(db, sha);
  if (media === null) return errorResponse('not_found');
  return new Response(head ? null : media.data, { status: 200, headers: { ...cpSecurityHeaders, 'Content-Type': media.mime } });
}
