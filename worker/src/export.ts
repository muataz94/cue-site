import {
  getSettings, getTemplateMedia, listPrompts, listSkills, listTemplates, toCpPrompt, toCpSkill, toCpTemplate,
  type D1Database, type PromptRow, type SkillRow, type TemplateRow,
} from './db';
import { serializeCpSite } from '../../src/lib/cp/site-data';
import type { CpTemplate } from '../../src/lib/cp/site-data';

export type ExportResult = { ok: true; text: string; media: Set<string> } | { ok: false };
export type ExportMemo = { current: { at: number; value: ExportResult } | null };
export const createExportMemo = (): ExportMemo => ({ current: null });

async function allPrompts(db: D1Database): Promise<PromptRow[]> {
  const items: PromptRow[] = [];
  let after: { updatedAt: string; id: string } | undefined;
  while (true) {
    const page = await listPrompts(db, { ...(after === undefined ? {} : { after }), limit: 50 });
    if (!page.ok) throw new Error('internal');
    items.push(...page.value);
    if (page.value.length < 50) return items;
    const last = page.value[49];
    if (last === undefined) return items;
    after = { updatedAt: last.updatedAt, id: last.videoId };
  }
}

async function allSkills(db: D1Database): Promise<SkillRow[]> {
  const items: SkillRow[] = [];
  let after: { updatedAt: string; id: string } | undefined;
  while (true) {
    const page = await listSkills(db, { ...(after === undefined ? {} : { after }), limit: 50 });
    if (!page.ok) throw new Error('internal');
    items.push(...page.value);
    if (page.value.length < 50) return items;
    const last = page.value[49];
    if (last === undefined) return items;
    after = { updatedAt: last.updatedAt, id: last.id };
  }
}

async function allTemplates(db: D1Database): Promise<TemplateRow[]> {
  const items: TemplateRow[] = [];
  let after: { updatedAt: string; id: string } | undefined;
  while (true) {
    const page = await listTemplates(db, { ...(after === undefined ? {} : { after }), limit: 50 });
    if (!page.ok) throw new Error('internal');
    items.push(...page.value);
    if (page.value.length < 50) return items;
    const last = page.value[49];
    if (last === undefined) return items;
    after = { updatedAt: last.updatedAt, id: last.id };
  }
}

export async function buildExport(db: D1Database, now: string): Promise<ExportResult> {
  try {
    const settings = await getSettings(db);
    if (!settings.ok) return { ok: false };
    const prompts = (await allPrompts(db)).filter((row) =>
      (row.status === 'approved' || row.status === 'published') && row.hasPrompt &&
      (!settings.value.youtubeReapproveOnEdit || row.approvedSha256 === row.promptSha256)).map(toCpPrompt);
    const skills = (await allSkills(db)).filter((row) => row.status === 'approved' || row.status === 'published').map(toCpSkill);
    const templates: CpTemplate[] = [];
    const media = new Set<string>();
    for (const row of await allTemplates(db)) {
      if (row.status !== 'approved' && row.status !== 'published') continue;
      if (row.showFrom !== null && row.showFrom > now) continue;
      if (row.hideAfter !== null && now >= row.hideAfter) continue;
      const selected = await getTemplateMedia(db, row.id);
      if (!selected.ok || selected.value.desktop === null) continue;
      templates.push(toCpTemplate(row, selected.value));
      media.add(selected.value.desktop.sha256);
      if (selected.value.phone !== null) media.add(selected.value.phone.sha256);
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
