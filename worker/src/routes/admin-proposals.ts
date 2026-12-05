import { validateText } from '../../../src/lib/cp/validate';
import type { D1Database } from '../db';
import { errorResponse, jsonResponse, readJsonBody } from '../http';
import { approveProposal, rejectProposal } from '../proposals';

export async function adminProposals(
  req: Request, id: string, action: 'approve' | 'reject',
  deps: { db: D1Database; clock: () => number; random: (length: number) => Uint8Array },
): Promise<Response> {
  const read = await readJsonBody(req);
  if (!read.ok) return errorResponse(read.code);
  if (Object.keys(read.value).some((key) => key !== 'note')) return errorResponse('validation_failed', { fields: { body: 'unknown_key' } });
  let noteLength: number | undefined;
  if (read.value.note !== undefined) {
    const checked = validateText(read.value.note, { max: 500, singleLine: false });
    if (!checked.ok) return errorResponse('validation_failed', { fields: { note: checked.error === 'too_long' ? 'too_long' : 'invalid' } });
    noteLength = checked.value.length;
  }
  const result = action === 'approve' ? await approveProposal(deps, id, noteLength) : await rejectProposal(deps, id, noteLength);
  return result.ok ? jsonResponse(200, result.value) : errorResponse(result.code, { fields: result.fields, current_rev: result.current_rev });
}
