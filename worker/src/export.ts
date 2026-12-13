import {
  allPromptRows, allSkillRows, allTemplateRows, allTemplateMedia, getSettings, toCpPrompt, toCpSkill, toCpTemplate,
  type D1Database,
} from './db';
import { serializeCpSite } from '../../src/lib/cp/site-data';
import type { CpTemplate } from '../../src/lib/cp/site-data';

export type ExportResult = { ok: true; text: string; media: Set<string> } | { ok: false };
export type ExportMemo = { current: { at: number; value: ExportResult } | null };
export const createExportMemo = (): ExportMemo => ({ current: null });

export async function buildExport(db: D1Database, now: string): Promise<ExportResult> {
  try {
    const settings = await getSettings(db);
    if (!settings.ok) return { ok: false };
    const prompts = (await allPromptRows(db)).filter((row) =>
      (row.status === 'approved' || row.status === 'published') && row.hasPrompt &&
      (!settings.value.youtubeReapproveOnEdit || row.approvedSha256 === row.promptSha256)).map(toCpPrompt);
    const skills = (await allSkillRows(db)).filter((row) => row.status === 'approved' || row.status === 'published').map(toCpSkill);
    const templates: CpTemplate[] = [];
    const media = new Set<string>();
    const rows = await allTemplateRows(db);
    const selectedMedia = await allTemplateMedia(db);
    for (const row of rows) {
      if (row.status !== 'approved' && row.status !== 'published') continue;
      if (row.showFrom !== null && row.showFrom > now) continue;
      if (row.hideAfter !== null && now >= row.hideAfter) continue;
      const selected = selectedMedia.get(row.id);
      if (selected === undefined || selected.desktop === null) continue;
      templates.push(toCpTemplate(row, selected));
      media.add(selected.desktop.sha256);
      if (selected.phone !== null) media.add(selected.phone.sha256);
    }
    return {
      ok: true,
      text: serializeCpSite({ version: 1, youtube: { autoPublish: settings.value.youtubeAutoPublish }, prompts, skills, templates }),
      media,
    };
  } catch {
    return { ok: false };
  }
}
