import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import {
  createSkill, createTemplate, deleteSkill, deleteTemplate, getSkill, getSkillsByIds, getTemplate, getTemplateMedia,
  getTemplateMediaByIds, getTemplatesByIds, listSkillsByAuthor, listTemplatesByAuthor, putMedia,
} from '../src/db';
import { isoNow } from '../src/clock';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));
let opened: ReturnType<typeof openTestD1>;
const now = isoNow(1_800_000_000_000);
const sk = (n: number) => `sk_${String(n).padStart(26, '0')}`;
const tp = (n: number) => `tp_${String(n).padStart(26, '0')}`;
const tokenA = `token:tk_${'0'.repeat(26)}`;
beforeEach(() => { opened = openTestD1(); applyMigrations(opened.db); });
afterEach(() => opened.close());

async function seed() {
  for (let n = 1; n <= 6; n += 1) {
    const author = n % 2 === 0 ? tokenA : 'owner';
    expect((await createSkill(opened.db, { id: sk(n), repoOwner: 'owner', repoName: `bulk-${n}`, displayName: `Skill ${n}`, category: 'other', factsStatus: 'ok' }, author, now)).ok).toBe(true);
    expect((await createTemplate(opened.db, { id: tp(n), slug: `bulk-${n}`, kind: 'curated', category: 'other', nameEn: `Name ${n}` }, author, now)).ok).toBe(true);
  }
  expect((await deleteSkill(opened.db, sk(6), 1, now)).ok).toBe(true);
  expect((await deleteTemplate(opened.db, tp(6), 1, now)).ok).toBe(true);
  for (const [sha, byte] of [['c'.repeat(64), 1], ['d'.repeat(64), 2]] as const) {
    expect((await putMedia(opened.db, { sha256: sha, mime: 'image/png', bytes: 3, width: 1, height: 1, data: new Uint8Array([byte, 2, 3]) }, now)).ok).toBe(true);
  }
  await opened.db.prepare("INSERT INTO template_media(template_id, slot, sha256) VALUES(?, 'desktop', ?), (?, 'phone', ?), (?, 'desktop', ?)")
    .bind(tp(2), 'c'.repeat(64), tp(2), 'd'.repeat(64), tp(3), 'd'.repeat(64)).run();
}
async function counted<T>(fn: () => Promise<T>) {
  const spy = vi.spyOn(opened.db, 'prepare');
  try { return { value: await fn(), count: spy.mock.calls.length }; } finally { spy.mockRestore(); }
}
const value = <T>(result: { ok: true; value: T } | { ok: false }): T => {
  if (!result.ok) throw new Error('expected ok');
  return result.value;
};

it('returns exactly the getSkill/getTemplate rows for ids, skipping soft-deleted and missing ids, in one query', async () => {
  await seed();
  const skills = await counted(() => getSkillsByIds(opened.db, [sk(3), sk(1), sk(6), sk(99)]));
  expect(skills.count).toBe(1);
  expect(value(skills.value)).toEqual([value(await getSkill(opened.db, sk(1))), value(await getSkill(opened.db, sk(3)))]);
  const templates = await counted(() => getTemplatesByIds(opened.db, [tp(2), tp(6), tp(5)]));
  expect(templates.count).toBe(1);
  expect(value(templates.value)).toEqual([value(await getTemplate(opened.db, tp(2))), value(await getTemplate(opened.db, tp(5)))]);
  expect(await counted(() => getSkillsByIds(opened.db, []))).toEqual({ value: { ok: true, value: [] }, count: 0 });
  expect(await counted(() => getTemplatesByIds(opened.db, []))).toEqual({ value: { ok: true, value: [] }, count: 0 });
});

it('lists rows by exact author with afterId and limit, excluding soft-deleted rows', async () => {
  await seed();
  const skills = await counted(() => listSkillsByAuthor(opened.db, tokenA, null, 51));
  expect(skills.count).toBe(1);
  expect(value(skills.value).map((row) => row.id)).toEqual([sk(2), sk(4)]);
  expect(value(skills.value)[0]).toEqual(value(await getSkill(opened.db, sk(2))));
  expect(value(await listSkillsByAuthor(opened.db, tokenA, sk(2), 51)).map((row) => row.id)).toEqual([sk(4)]);
  expect(value(await listSkillsByAuthor(opened.db, 'owner', null, 1)).map((row) => row.id)).toEqual([sk(1)]);
  expect(value(await listSkillsByAuthor(opened.db, `token:tk_${'0'.repeat(25)}1`, null, 51))).toEqual([]);
  const templates = value(await listTemplatesByAuthor(opened.db, 'owner', tp(1), 51));
  expect(templates.map((row) => row.id)).toEqual([tp(3), tp(5)]);
  expect(templates[0]).toEqual(value(await getTemplate(opened.db, tp(3))));
});

it('returns the getTemplateMedia value per template id in one query', async () => {
  await seed();
  const media = await counted(() => getTemplateMediaByIds(opened.db, [tp(1), tp(2), tp(3)]));
  expect(media.count).toBe(1);
  const map = value(media.value);
  for (const id of [tp(2), tp(3)]) expect(map.get(id)).toEqual(value(await getTemplateMedia(opened.db, id)));
  expect(map.has(tp(1))).toBe(false);
  const empty = await counted(() => getTemplateMediaByIds(opened.db, []));
  expect(empty.count).toBe(0);
  expect(value(empty.value).size).toBe(0);
});

it('rejects bad ids, authors, cursors and limits as validation_failed without a query', async () => {
  const many = Array.from({ length: 201 }, (_, n) => sk(n + 1));
  const cases: [() => Promise<unknown>, string][] = [
    [() => getSkillsByIds(opened.db, many), 'ids'],
    [() => getTemplatesByIds(opened.db, Array.from({ length: 201 }, (_, n) => tp(n + 1))), 'ids'],
    [() => getSkillsByIds(opened.db, [sk(1), "sk_' OR 1=1 --"]), 'ids'],
    [() => getSkillsByIds(opened.db, [sk(1), 'sk_0"]']), 'ids'],
    [() => getSkillsByIds(opened.db, [tp(1)]), 'ids'],
    [() => getSkillsByIds(opened.db, sk(1)), 'ids'],
    [() => getTemplateMediaByIds(opened.db, Array.from({ length: 51 }, (_, n) => tp(n + 1))), 'ids'],
    [() => getTemplateMediaByIds(opened.db, ['tp_"]']), 'ids'],
    [() => listSkillsByAuthor(opened.db, 1, null, 51), 'createdBy'],
    [() => listSkillsByAuthor(opened.db, '', null, 51), 'createdBy'],
    [() => listSkillsByAuthor(opened.db, 'x'.repeat(65), null, 51), 'createdBy'],
    [() => listSkillsByAuthor(opened.db, 'owner', tp(1), 51), 'after'],
    [() => listTemplatesByAuthor(opened.db, 'owner', "tp_'", 51), 'after'],
    [() => listSkillsByAuthor(opened.db, 'owner', null, 52), 'limit'],
    [() => listTemplatesByAuthor(opened.db, 'owner', null, 0), 'limit'],
  ];
  for (const [call, field] of cases) {
    const result = await counted(call);
    expect(result).toEqual({ value: { ok: false, code: 'validation_failed', field }, count: 0 });
  }
  expect(value(await getSkillsByIds(opened.db, many.slice(0, 200)))).toEqual([]);
});

it('accepts exactly the caps: 200 skill ids, 200 template ids and 50 media ids, each in one query (PR #35 I-3)', async () => {
  await seed();
  const live = [1, 2, 3, 4, 5];
  const skills = await counted(() => getSkillsByIds(opened.db, Array.from({ length: 200 }, (_, n) => sk(n + 1))));
  expect(skills.count).toBe(1);
  expect(value(skills.value)).toEqual(await Promise.all(live.map(async (n) => value(await getSkill(opened.db, sk(n))))));
  const templates = await counted(() => getTemplatesByIds(opened.db, Array.from({ length: 200 }, (_, n) => tp(n + 1))));
  expect(templates.count).toBe(1);
  expect(value(templates.value)).toEqual(await Promise.all(live.map(async (n) => value(await getTemplate(opened.db, tp(n))))));
  const media = await counted(() => getTemplateMediaByIds(opened.db, Array.from({ length: 50 }, (_, n) => tp(n + 1))));
  expect(media.count).toBe(1);
  const map = value(media.value);
  expect([...map.keys()].sort()).toEqual([tp(2), tp(3)]);
  for (const id of [tp(2), tp(3)]) expect(map.get(id)).toEqual(value(await getTemplateMedia(opened.db, id)));
});
