import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it, vi } from 'vitest';
import { NON_URL_KEYS, cliMain, reviewReasons } from '../scripts/ci/cp-review.mjs';
import { richSite } from './fixtures/cp/build-site';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const items = JSON.stringify([{ id: 'item0000001', hidden: false }]);
const skill = (over: Record<string, unknown> = {}) => ({ id: 'sk_00000000000000000000000000', repoOwner: 'cue', repoName: 'skill', displayName: 'Skill', descriptionEn: null, descriptionAr: null, category: 'other', tags: [], licenseSpdx: null, stars: null, forks: null, pushedAt: null, archived: false, isFork: false, homepageUrl: null, installCommand: null, placeSkillsPage: false, placeHome: false, language: 'en', pinned: false, sortOrder: 0, rev: 1, ...over });
const template = (over: Record<string, unknown> = {}) => ({ id: 'tp_00000000000000000000000000', slug: 'template', kind: 'own', nameEn: 'Template', nameAr: null, descEn: null, descAr: null, category: 'other', tags: [], previewUrl: 'https://preview.example/', downloadUrl: 'https://download.example/', downloadBytes: null, licenseSpdx: 'MIT', placeTemplatesPage: true, placeHome: false, placeCategory: false, placeSearch: false, language: 'en', pinned: false, sortOrder: 0, media: { desktop: { file: `${'a'.repeat(64)}.png`, width: 1, height: 1 }, phone: null }, rev: 1, ...over });
const site = (over: Record<string, unknown> = {}) => JSON.stringify({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [skill()], templates: [], ...over });
const reasons = (base: string, head: string, baseItems = items, headItems = items) => reviewReasons({ baseSiteText: base, headSiteText: head, baseItemsText: baseItems, headItemsText: headItems });

it.each([
  ['repo owner', { repoOwner: 'other' }], ['repo name', { repoName: 'other' }], ['homepage', { homepageUrl: 'https://x.example/' }], ['install command', { installCommand: 'https://x.example/' }],
])('requires review when a skill URL field changes: %s', (_name, change) => expect(reasons(site(), site({ skills: [skill(change)] }))).toContain('url_changed'));

it.each([
  ['previewUrl', { previewUrl: 'https://other.example/' }], ['downloadUrl', { downloadUrl: 'https://other.example/file.zip' }], ['media', { media: { desktop: { file: `${'b'.repeat(64)}.png`, width: 1, height: 1 }, phone: null } }],
])('requires review when a template URL field changes: %s', (_name, change) => expect(reasons(site({ templates: [template()] }), site({ templates: [template(change)] }))).toContain('url_changed'));

it.each([
  ['description', { descriptionEn: 'https://x.example/' }], ['tag', { tags: ['www.x.example'] }], ['Arabic text', { descriptionAr: '//x.example/path' }], ['title-like display name', { displayName: 'www.x.example' }], ['notes-like future key', { notes: 'https://x.example/' }],
])('requires review for a hidden URL in %s', (_name, change) => expect(reasons(site(), site({ skills: [skill(change)] }))).not.toEqual([]));

it('requires review for a new unknown key even with a plain value', () => expect(reasons(site(), site({ skills: [skill({ futureLink: 'plain' })] }))).toContain('url_changed'));
it('fails closed for an own __proto__ key', () => expect(reasons(site(), site().replace('"id":"sk_00000000000000000000000000"', '"__proto__":{},"id":"sk_00000000000000000000000000"'))).not.toEqual([]));
it('marks URL-bearing new entities as added and ignores URL removal', () => {
  expect(reasons(site({ skills: [] }), site())).toContain('url_added');
  expect(reasons(site(), site({ skills: [skill({ homepageUrl: null })] }))).toEqual([]);
});
it.each([
  ['skill repoOwner', site({ skills: [] }), site()], ['skill repoName', site({ skills: [] }), site()], ['skill homepageUrl', site({ skills: [] }), site({ skills: [skill({ homepageUrl: 'https://x.example/' })] })], ['skill installCommand', site({ skills: [] }), site({ skills: [skill({ installCommand: 'https://x.example/' })] })], ['template previewUrl', site({ templates: [] }), site({ templates: [template()] })], ['template downloadUrl', site({ templates: [] }), site({ templates: [template()] })], ['template media', site({ templates: [] }), site({ templates: [template()] })],
])('marks added URL-bearing values for review: %s', (_name, base, head) => expect(reasons(base, head)).toContain('url_added'));
it.each([
  ['homepageUrl', { homepageUrl: null }], ['installCommand', { installCommand: null }],
])('does not flag removed URL values: %s', (_name, change) => expect(reasons(site({ skills: [skill({ homepageUrl: 'https://x.example/', installCommand: 'https://x.example/' })] }), site({ skills: [skill(change)] }))).toEqual([]));
it.each([
  ['previewUrl', { previewUrl: null }], ['downloadUrl', { downloadUrl: null }], ['media', { media: null }],
])('does not flag removed template URL values: %s', (_name, change) => expect(reasons(site({ templates: [template()] }), site({ templates: [template(change)] }))).toEqual([]));
it('matches entities by id, not their position', () => {
  const second = skill({ id: 'sk_11111111111111111111111111', repoName: 'other' });
  expect(reasons(site({ skills: [skill(), second] }), site({ skills: [second, skill()] }))).toEqual([]);
});
it('keeps non-URL changes automatic', () => expect(reasons(site(), site({ skills: [skill({ stars: 1, forks: 2, pushedAt: '2026-12-04T00:00:00Z', category: 'tools', pinned: true, sortOrder: 2, rev: 2 })] }))).toEqual([]));
it('reviews a media phone-only change', () => {
  const base = template();
  const head = template({ media: { desktop: base.media.desktop, phone: { file: `${'b'.repeat(64)}.png`, width: 1, height: 1 } } });
  expect(reasons(site({ templates: [base] }), site({ templates: [head] }))).toContain('url_changed');
});
it('keeps prompt and template non-URL changes automatic', () => expect(reasons(site({ prompts: [{ id: 'item0000001', category: null, rev: 1 }], templates: [template()] }), site({ prompts: [{ id: 'item0000001', category: 'other', rev: 2 }], templates: [template({ slug: 'other', kind: 'curated', placeHome: true })] }))).toEqual([]));
it('does not review an unchanged old text URL', () => expect(reasons(site({ skills: [skill({ descriptionEn: 'https://old.example/' })] }), site({ skills: [skill({ descriptionEn: 'https://old.example/', stars: 1 })] }))).toEqual([]));
it('requires review when youtube.autoPublish changes', () => expect(reasons(site(), site({ youtube: { autoPublish: true } }))).toContain('gate_changed'));
it.each([['bad base', '{', site()], ['bad head', site(), '{'], ['missing list', site(), JSON.stringify({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [] })]])('fails closed for %s', (_name, base, head) => expect(reasons(base, head)).not.toEqual([]));
it.each(['[]', 'null', '"text"'])('fails closed for invalid head root %s', (head) => expect(reasons(site(), head)).toContain('unknown_shape'));
it.each([{}, { id: 1 }])('fails closed for invalid entity ids', (entry) => expect(reasons(site(), site({ skills: [entry] }))).toContain('unknown_shape'));
it('fails closed for duplicate ids', () => expect(reasons(site(), site({ skills: [skill(), skill()] }))).toContain('duplicate_id'));
it('fails closed for an unknown top-level key', () => expect(reasons(site(), JSON.stringify({ ...JSON.parse(site()), unknown: true }))).toContain('unknown_shape'));
it('fails closed when items cannot be read', () => expect(reasons(site(), site(), '{', items)).toContain('items_unreadable'));
it.each([[4, 1, true], [4, 2, false], [3, 1, false], [10, 4, true]])('marks %i visible items shrinking to %i for review only when below half', (today, next, review) => {
  const makeItems = (count: number) => JSON.stringify(Array.from({ length: count }, (_, index) => ({ id: `item${String(index).padStart(7, '0')}`, hidden: false })));
  expect(reasons(site({ youtube: { autoPublish: true } }), site({ youtube: { autoPublish: true } }), makeItems(today), makeItems(next)).includes('shrink')).toBe(review);
});
it('flags a URL in a changed text field', () => expect(reasons(site({ skills: [skill({ descriptionEn: 'plain' })] }), site({ skills: [skill({ descriptionEn: 'see https://x.example/' })] }))).toContain('url_in_text'));
it('keeps a pushedAt null to date change automatic', () => expect(reasons(site(), site({ skills: [skill({ pushedAt: '2026-12-04T00:00:00Z' })] }))).toEqual([]));
it('reviews a type change on an unlisted non-URL key', () => expect(reasons(site(), site({ skills: [skill({ displayName: 5 })] }))).toContain('unknown_shape'));
it('reviews a new text field holding a URL', () => {
  const { descriptionEn: _dropped, ...withoutDescription } = skill();
  expect(reasons(site({ skills: [withoutDescription] }), site({ skills: [skill({ descriptionEn: 'https://x.example/' })] }))).toContain('url_in_text');
});
it('keeps a plain category slug change automatic', () => expect(reasons(site(), site({ skills: [skill({ category: 'tools' })] }))).toEqual([]));
it('flags a category changed to a URL', () => expect(reasons(site(), site({ skills: [skill({ category: 'https://x.example/' })] }))).toContain('url_in_text'));
it('D-2: reviews a flex key changed from a number to an object', () => expect(reasons(site({ skills: [skill({ stars: 10 })] }), site({ skills: [skill({ stars: { x: 'evil.com' } })] }))).toContain('unknown_shape'));
it('D-2: reviews flex keys changed to an array and to a boolean', () => {
  const prompt = (rev: unknown) => ({ id: 'item0000001', category: null, rev });
  expect(reasons(site({ prompts: [prompt(1)], skills: [skill({ stars: 10 })] }), site({ prompts: [prompt(true)], skills: [skill({ stars: [1, 2] })] }))).toContain('unknown_shape');
});
it('D-2: reviews sortOrder changed from a number to a string', () => expect(reasons(site({ skills: [skill({ sortOrder: 1 })] }), site({ skills: [skill({ sortOrder: 'javascript:alert(1)' })] }))).toContain('unknown_shape'));
it('D-2: keeps null to value on flex keys automatic', () => {
  expect(reasons(site(), site({ skills: [skill({ stars: 10 })] }))).toEqual([]);
  expect(reasons(site(), site({ skills: [skill({ pushedAt: '2026-01-01T00:00:00Z' })] }))).toEqual([]);
});
it('D-2: still scans a flex key for URLs after a number to string change', () => {
  const found = reasons(site({ skills: [skill({ stars: 10 })] }), site({ skills: [skill({ stars: 'https://e.x' })] }));
  expect(found).toContain('unknown_shape');
  expect(found).toContain('url_in_text');
});
it('D-1: scans a 200000-character changed description in linear time and still finds URL forms', () => {
  const t = performance.now();
  expect(reasons(site({ skills: [skill({ descriptionEn: 'plain' })] }), site({ skills: [skill({ descriptionEn: 'a'.repeat(200000) })] }))).toEqual([]);
  expect(performance.now() - t).toBeLessThan(1000);
  for (const text of ['https://x.example', 'HtTpS://x.example', '//x.example', 'www.x.example']) {
    expect(reasons(site({ skills: [skill({ descriptionEn: 'plain' })] }), site({ skills: [skill({ descriptionEn: `see ${text}` })] })), text).toContain('url_in_text');
  }
});
const URL_KEYS: Record<string, string[]> = { prompts: [], skills: ['repoOwner', 'repoName', 'homepageUrl', 'installCommand'], templates: ['previewUrl', 'downloadUrl', 'media'] };
const rich = () => richSite({ desktop: `${'a'.repeat(64)}.png`, phone: `${'c'.repeat(64)}.png` }, false);
it('keeps an added prompt automatic', () => expect(reasons(site({ prompts: [{ id: 'item0000001', category: null, rev: 1 }] }), site({ prompts: [{ id: 'item0000001', category: null, rev: 1 }, { id: 'item0000002', category: 'other', rev: 1 }] }))).toEqual([]));
it('keeps an unchanged entity with old URL text automatic', () => {
  const old = skill({ descriptionEn: 'https://old.example/', tags: ['www.old.example'] });
  expect(reasons(site({ skills: [old] }), site({ skills: [old], prompts: [{ id: 'item0000001', category: null, rev: 1 }] }))).toEqual([]);
});
it('classifies every key of the rich fixture site exactly once', () => {
  const full = rich();
  expect(Object.keys(full).every((key) => NON_URL_KEYS.top.has(key))).toBe(true);
  expect(Object.keys(full.youtube).every((key) => NON_URL_KEYS.youtube.has(key))).toBe(true);
  for (const kind of ['prompts', 'skills', 'templates'] as const) {
    const keys = new Set(full[kind].flatMap((entity) => Object.keys(entity)));
    for (const key of keys) expect([NON_URL_KEYS[kind].has(key), URL_KEYS[kind].includes(key)].filter(Boolean)).toHaveLength(1);
    for (const key of URL_KEYS[kind]) expect(NON_URL_KEYS[kind].has(key)).toBe(false);
  }
  expect([...NON_URL_KEYS.prompts].sort()).toEqual(['category', 'id', 'rev']);
});
it.each(Object.entries(URL_KEYS).flatMap(([kind, keys]) => keys.map((key) => [kind, key])))('reviews a change of URL key %s.%s', (kind, key) => {
  const base = rich();
  const head = rich();
  const entity = (head as unknown as Record<string, Record<string, unknown>[]>)[kind][0];
  entity[key] = key === 'media' ? { desktop: { file: `${'b'.repeat(64)}.png`, width: 1, height: 1 }, phone: null } : 'changed-value';
  expect(reasons(JSON.stringify(base), JSON.stringify(head))).toContain('url_changed');
});
it.each(['https://x.example/', 'www.x.example', '//x.example'])('flags %s in a new skill description', (text) => {
  const added = skill({ id: 'sk_22222222222222222222222222', descriptionEn: `see ${text}` });
  expect(reasons(site(), site({ skills: [skill(), added] }))).toContain('url_in_text');
});
it('marks the first real pull over the seed as url_added', () => {
  const seed = JSON.stringify({ version: 1, youtube: { autoPublish: false }, prompts: [], skills: [], templates: [] });
  expect(reasons(seed, JSON.stringify(rich()))).toContain('url_added');
});
it('prints only auto or review on the CLI', () => {
  const root = mkdtempSync(join(tmpdir(), 'cue cp review '));
  try {
    const artifact = join(root, 'artifact');
    mkdirSync(join(artifact, 'cp'), { recursive: true });
    writeFileSync(join(root, 'base-site.json'), site());
    writeFileSync(join(root, 'base-items.json'), items);
    writeFileSync(join(artifact, 'cp', 'site.json'), site());
    const run = spawnSync(process.execPath, [join(process.cwd(), 'scripts', 'ci', 'cp-review.mjs'), join(root, 'base-site.json'), join(root, 'base-items.json'), artifact], { encoding: 'utf8' });
    expect(run.status).toBe(0);
    expect(run.stdout).toBe('auto\n');
    expect(run.stderr).toBe('');
    const missing = spawnSync(process.execPath, [join(process.cwd(), 'scripts', 'ci', 'cp-review.mjs'), join(root, 'missing.json'), join(root, 'base-items.json'), artifact], { encoding: 'utf8' });
    expect(missing.status).toBe(0);
    expect(missing.stdout).toBe('review\n');
    expect(missing.stderr).toBe('REVIEW cp-review: parse_failed\n');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
const cliPath = () => join(process.cwd(), 'scripts', 'ci', 'cp-review.mjs');
function withCliRoot(run: (root: string, artifact: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'cue cp review cli '));
  try {
    const artifact = join(root, 'artifact');
    mkdirSync(artifact, { recursive: true });
    writeFileSync(join(root, 'base-site.json'), site());
    writeFileSync(join(root, 'base-items.json'), items);
    run(root, artifact);
  } finally { rmSync(root, { recursive: true, force: true }); }
}
const cli = (args: string[]) => spawnSync(process.execPath, [cliPath(), ...args], { encoding: 'utf8' });
it('prints auto for an items-only artifact without cp/', () => withCliRoot((root, artifact) => {
  writeFileSync(join(artifact, 'items.json'), JSON.stringify([{ id: 'item0000001', hidden: false }, { id: 'item0000002', hidden: false }]));
  const run = cli([join(root, 'base-site.json'), join(root, 'base-items.json'), artifact]);
  expect([run.status, run.stdout, run.stderr]).toEqual([0, 'auto\n', '']);
}));
it('prints auto for a heartbeat-only artifact', () => withCliRoot((root, artifact) => {
  writeFileSync(join(artifact, 'heartbeat.txt'), '2026-12-04T00:00:00Z\n');
  const run = cli([join(root, 'base-site.json'), join(root, 'base-items.json'), artifact]);
  expect([run.status, run.stdout, run.stderr]).toEqual([0, 'auto\n', '']);
}));
it('prints review when the base site path is a directory', () => withCliRoot((root, artifact) => {
  mkdirSync(join(root, 'dir-site.json'));
  const run = cli([join(root, 'dir-site.json'), join(root, 'base-items.json'), artifact]);
  expect([run.status, run.stdout, run.stderr]).toEqual([0, 'review\n', 'REVIEW cp-review: parse_failed\n']);
}));
it('prints review when the base site is a symlink', (context) => withCliRoot((root, artifact) => {
  try { symlinkSync(join(root, 'base-site.json'), join(root, 'link-site.json'), 'file'); } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EACCES') { context.skip(); return; }
    throw error;
  }
  const run = cli([join(root, 'link-site.json'), join(root, 'base-items.json'), artifact]);
  expect([run.status, run.stdout]).toEqual([0, 'review\n']);
}));
it.each([[[]], [['one']], [['one', 'two', 'three', 'four']]])('exits 2 on bad arguments %j', (args) => {
  const run = cli(args);
  expect(run.status).toBe(2);
  expect(run.stdout).toBe('');
});
const inProcess = (args: string[]) => {
  const out: string[] = [];
  const err: string[] = [];
  const code = cliMain(args, { log: (s: string) => out.push(s), error: (s: string) => err.push(s) } as unknown as Console);
  return { code, out, err };
};
it('D-5: a deeply nested text value gives internal_error and review, exit 0', () => withCliRoot((root, artifact) => {
  mkdirSync(join(artifact, 'cp'));
  const nested = `${'['.repeat(20000)}${']'.repeat(20000)}`;
  const head = site().replace('"descriptionEn":null', `"descriptionEn":${nested}`);
  expect(head).toContain(nested);
  writeFileSync(join(artifact, 'cp', 'site.json'), head);
  const run = inProcess([join(root, 'base-site.json'), join(root, 'base-items.json'), artifact]);
  expect(run.code).toBe(0);
  expect(run.out).toEqual(['review']);
  expect(run.err).toContain('REVIEW cp-review: internal_error');
}));
it('D-5: an item id that cannot become a string gives internal_error and review, exit 0', () => withCliRoot((root, artifact) => {
  writeFileSync(join(artifact, 'items.json'), '[{"hidden":false,"id":{"toString":1}}]');
  const run = inProcess([join(root, 'base-site.json'), join(root, 'base-items.json'), artifact]);
  expect(run.code).toBe(0);
  expect(run.out).toEqual(['review']);
  expect(run.err).toContain('REVIEW cp-review: internal_error');
}));
