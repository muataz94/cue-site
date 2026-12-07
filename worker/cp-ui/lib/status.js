// @ts-check
// Publish status labels (13o P8). Pure: the clock comes in as `now` (ms).
import { formatUtc } from './format.js';

export const PUBLISH_NOW_URL = 'https://github.com/muataz94/cue-site/actions/workflows/ingest.yml';

/**
 * @typedef {{ kind: string, status: string, rev: number, publishedRev?: number | null, hasPrompt?: boolean,
 *   changedSinceApproval?: boolean, showFrom?: string | null, hideAfter?: string | null, factsStatus?: string }} StatusInput
 */

/** @type {Readonly<Record<string, string>>} */
const LABELS = Object.freeze({
  draft: 'Draft', pending_review: 'Waiting for review', approved: 'Approved, waiting for the site',
  published: 'Live on the site', rejected: 'Rejected', hidden: 'Hidden',
});

/**
 * @param {StatusInput} entity
 * @param {number} now
 * @returns {{ labels: string[], publishNow: boolean, canApprove: boolean }}
 */
export function statusInfo(entity, now) {
  const noPrompt = entity.kind === 'prompt' && entity.hasPrompt === false;
  const labels = [noPrompt && entity.status === 'draft' ? 'Waiting for PROMPT: block' : LABELS[entity.status] ?? entity.status];
  const live = entity.status === 'approved' || entity.status === 'published';
  if (entity.kind === 'template' && live && typeof entity.showFrom === 'string' && Date.parse(entity.showFrom) > now) labels.push(`Scheduled for ${formatUtc(entity.showFrom).replace(' UTC', '')} UTC`);
  if (entity.kind === 'template' && typeof entity.hideAfter === 'string' && Date.parse(entity.hideAfter) <= now) labels.push(`Ended ${formatUtc(entity.hideAfter).replace(' UTC', '')} UTC`);
  if (entity.kind === 'prompt' && entity.changedSinceApproval === true) labels.push('Changed since approval');
  if (entity.kind === 'skill' && (entity.factsStatus === 'pending' || entity.factsStatus === 'rate_limited')) labels.push('GitHub facts pending');
  if (entity.kind === 'skill' && entity.factsStatus === 'not_found') labels.push('Repository not found');
  return { labels, publishNow: entity.status === 'approved', canApprove: !noPrompt };
}
