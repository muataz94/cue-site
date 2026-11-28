import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import {
  CP_SITE_MAX_BYTES,
  CpSiteError,
  EMPTY_CP_SITE,
  PROMPT_CATEGORIES,
  parseCpSite,
  serializeCpSite,
  type CpSite,
  type CpSiteErrorCode,
} from '../src/lib/cp/site-data';

const AR_NAME = '\u0642\u0627\u0644\u0628';
const AR_DESC = '\u0648\u0635\u0641 \u0642\u0635\u064A\u0631';
const HEX_A = 'a'.repeat(64);
const HEX_B = 'b'.repeat(64);
const HEX_C = 'c'.repeat(64);
const SK_A = `sk_${'A'.repeat(26)}`;
const SK_B = `sk_${'B'.repeat(26)}`;
const TP_A = `tp_${'A'.repeat(26)}`;
const TP_B = `tp_${'B'.repeat(26)}`;
const OWN_RELEASE = 'https://github.com/muataz94/cue-templates/releases/download/v1.0.0/landing-one.zip';

// Defined in schema key order and id order, so raw() of it is canonical.
const fixture = (): CpSite => ({
  version: 1,
  youtube: { autoPublish: false },
  prompts: [
    { id: '-abcdefghij', category: 'ugc', rev: 1 },
    { id: 'Abcdefghijk', category: null, rev: 2 },
    { id: '_bcdefghijk', category: 'asmr', rev: 3 },
  ],
  skills: [
    {
      id: SK_A,
      repoOwner: 'anthropics',
      repoName: 'skills',
      displayName: 'Anthropic Skills',
      descriptionEn: 'Ready-made skills.\nSecond line.',
      descriptionAr: AR_DESC,
      category: 'agents',
      tags: ['claude', 'skills'],
      licenseSpdx: 'MIT',
      stars: 1200,
      forks: 85,
      pushedAt: '2026-11-01T12:30:00Z',
      archived: false,
      isFork: false,
      homepageUrl: 'https://example.com/docs',
      installCommand: 'npx skills add anthropics/skills',
      placeSkillsPage: true,
      placeHome: true,
      language: 'en_ar',
      pinned: true,
      sortOrder: 10,
      rev: 3,
    },
    {
      id: SK_B,
      repoOwner: 'Some-Org',
      repoName: 'tool.kit',
      displayName: 'Tool kit',
      descriptionEn: 'A tool.',
      descriptionAr: null,
      category: 'cli',
      tags: [],
      licenseSpdx: null,
      stars: null,
      forks: null,
      pushedAt: null,
      archived: true,
      isFork: true,
      homepageUrl: null,
      installCommand: null,
      placeSkillsPage: true,
      placeHome: false,
      language: 'en',
      pinned: false,
      sortOrder: 1000,
      rev: 1,
    },
  ],
  templates: [
    {
      id: TP_A,
      slug: 'landing-one',
      kind: 'own',
      nameEn: 'Landing One',
      nameAr: AR_NAME,
      descEn: 'A one-page landing template.',
      descAr: AR_DESC,
      category: 'landing',
      tags: ['astro'],
      previewUrl: 'https://example.com/landing-one/',
      downloadUrl: OWN_RELEASE,
      downloadBytes: 123456,
      licenseSpdx: 'MIT',
      placeTemplatesPage: true,
      placeHome: true,
      placeCategory: true,
      placeSearch: false,
      language: 'en_ar',
      pinned: false,
      sortOrder: 5,
      media: {
        desktop: { file: `${HEX_A}.webp`, width: 1440, height: 900 },
        phone: { file: `${HEX_B}.png`, width: 390, height: 844 },
      },
      rev: 2,
    },
    {
      id: TP_B,
      slug: 'docs-kit',
      kind: 'curated',
      nameEn: 'Docs Kit',
      nameAr: null,
      descEn: 'Docs.',
      descAr: null,
      category: 'docs',
      tags: [],
      previewUrl: 'https://docs.example.org/',
      downloadUrl: 'https://github.com/Some-Org/docs-kit',
      downloadBytes: null,
      licenseSpdx: 'Apache-2.0',
      placeTemplatesPage: false,
      placeHome: false,
      placeCategory: false,
      placeSearch: true,
      language: 'en',
      pinned: true,
      sortOrder: 0,
      media: { desktop: { file: `${HEX_C}.jpg`, width: 2560, height: 1600 }, phone: null },
      rev: 1,
    },
  ],
});

type Loose = Record<string, any>;
const raw = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
const mutate = (change: (site: Loose) => void): string => {
  const site = fixture() as unknown as Loose;
  change(site);
  return raw(site);
};

const catchError = (run: () => unknown): CpSiteError => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(CpSiteError);
    return error as CpSiteError;
  }
  throw new Error('expected CpSiteError');
};

const expectCode = (run: () => unknown, code: CpSiteErrorCode, cause?: string) => {
  const error = catchError(run);
  expect(error.code).toBe(code);
  if (cause !== undefined) expect(error.cause).toBe(cause);
  return error;
};

const expectParse = (text: string, code: CpSiteErrorCode, cause?: string) => expectCode(() => parseCpSite(text), code, cause);
const expectOk = (text: string) => expect(() => parseCpSite(text)).not.toThrow();

// Reverses key order everywhere and entry order of the three id-sorted lists (tag order is data and stays).
const reverseKeys = (value: unknown, sortedList = false): unknown => {
  if (Array.isArray(value)) return (sortedList ? [...value].reverse() : value).map((inner) => reverseKeys(inner));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .reverse()
        .map(([key, inner]) => [key, reverseKeys(inner, ['prompts', 'skills', 'templates'].includes(key))]),
    );
  }
  return value;
};
const promptSite = (count: number): CpSite => {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const prompts = [];
  for (let n = 0; n < count; n += 1) {
    let id = '';
    let rest = n;
    for (let i = 0; i < 11; i += 1) {
      id = alphabet[rest % 64] + id;
      rest = Math.floor(rest / 64);
    }
    prompts.push({ id, category: 'ugc' as const, rev: 1 });
  }
  return { version: 1, youtube: { autoPublish: true }, prompts, skills: [], templates: [] };
};

const byteLength = (text: string) => new TextEncoder().encode(text).length;

describe('committed data/cp/site.json', () => {
  const bytes = readFileSync(new URL('../data/cp/site.json', import.meta.url));
  const text = bytes.toString('utf8');

  it('is exactly serializeCpSite(EMPTY_CP_SITE) and parses back to it', () => {
    expect(text).toBe(serializeCpSite(EMPTY_CP_SITE));
    expect(parseCpSite(text)).toEqual(EMPTY_CP_SITE);
    expect(text).toBe(
      '{\n  "version": 1,\n  "youtube": {\n    "autoPublish": false\n  },\n  "prompts": [],\n  "skills": [],\n  "templates": []\n}\n',
    );
  });

  it('is ASCII, LF only, one final LF, no BOM', () => {
    expect([...bytes].every((byte) => byte < 0x80)).toBe(true);
    expect(text.includes('\r')).toBe(false);
    expect(text.endsWith('\n')).toBe(true);
    expect(text.endsWith('\n\n')).toBe(false);
    expect(bytes[0]).not.toBe(0xef);
  });

  it('EMPTY_CP_SITE is deeply frozen', () => {
    expect(Object.isFrozen(EMPTY_CP_SITE)).toBe(true);
    expect(Object.isFrozen(EMPTY_CP_SITE.youtube)).toBe(true);
    expect(Object.isFrozen(EMPTY_CP_SITE.prompts)).toBe(true);
    expect(Object.isFrozen(EMPTY_CP_SITE.skills)).toBe(true);
    expect(Object.isFrozen(EMPTY_CP_SITE.templates)).toBe(true);
  });
});

describe('round-trip', () => {
  it('is byte-identical both ways', () => {
    const text = raw(fixture());
    expect(serializeCpSite(fixture())).toBe(text);
    expect(serializeCpSite(parseCpSite(text))).toBe(text);
    expect(parseCpSite(serializeCpSite(fixture()))).toEqual(fixture());
    expect(serializeCpSite(parseCpSite(serializeCpSite(fixture())))).toBe(text);
  });

  it('sorts by id in code-unit order', () => {
    const ids = parseCpSite(raw(fixture())).prompts.map((prompt) => prompt.id);
    expect(ids).toEqual(['-abcdefghij', 'Abcdefghijk', '_bcdefghijk']);
  });

  it('gives the same bytes for shuffled arrays and shuffled key order, without mutating input', () => {
    const shuffled = reverseKeys(fixture()) as Loose;
    expect(shuffled.prompts[0].id).toBe('_bcdefghijk');
    expect(Object.keys(shuffled)[0]).toBe('templates');
    const before = JSON.stringify(shuffled);
    expect(serializeCpSite(shuffled)).toBe(raw(fixture()));
    expect(JSON.stringify(shuffled)).toBe(before);
    const input = fixture();
    const copy = structuredClone(input);
    serializeCpSite(input);
    expect(input).toEqual(copy);
  });

  it('keeps tag order and accepts a frozen input', () => {
    const site = fixture();
    site.skills[0].tags = ['zeta', 'alpha'];
    expect(parseCpSite(serializeCpSite(site)).skills[0].tags).toEqual(['zeta', 'alpha']);
    expect(serializeCpSite(EMPTY_CP_SITE)).toBe(raw(EMPTY_CP_SITE));
  });
});

describe('unknown and missing keys', () => {
  const levels: Array<[string, (site: Loose) => Loose]> = [
    ['top', (site) => site],
    ['youtube', (site) => site.youtube],
    ['prompt', (site) => site.prompts[0]],
    ['skill', (site) => site.skills[0]],
    ['template', (site) => site.templates[0]],
    ['media', (site) => site.templates[0].media],
    ['media slot', (site) => site.templates[0].media.desktop],
  ];

  for (const [name, pick] of levels) {
    for (const key of ['showFrom', 'status', 'extra']) {
      it(`rejects ${key} on ${name}`, () => {
        expectParse(mutate((site) => { pick(site)[key] = 1; }), 'unknown_key');
      });
    }
    for (const key of ['__proto__', 'constructor']) {
      it(`rejects own key ${key} on ${name}`, () => {
        const text = mutate((site) => { Object.defineProperty(pick(site), key, { value: 1, enumerable: true }); });
        expect(text).toContain(`"${key}": 1`);
        expectParse(text, 'unknown_key');
      });
    }
  }

  it('rejects the scheduling and internal columns', () => {
    for (const key of ['hideAfter', 'needsCheck', 'createdBy', 'deletedAt', 'publishedRev']) {
      expectParse(mutate((site) => { site.templates[0][key] = null; }), 'unknown_key');
    }
  });

  it('rejects a missing key at every level', () => {
    expectParse(mutate((site) => { delete site.templates; }), 'missing_key');
    expectParse(mutate((site) => { delete site.youtube.autoPublish; }), 'missing_key');
    expectParse(mutate((site) => { delete site.prompts[0].category; }), 'missing_key');
    expectParse(mutate((site) => { delete site.skills[1].descriptionAr; }), 'missing_key');
    expectParse(mutate((site) => { delete site.templates[1].media.phone; }), 'missing_key');
    expectParse(mutate((site) => { delete site.templates[0].media.desktop.height; }), 'missing_key');
  });

  it('reports a path built from schema names only', () => {
    expect(expectParse(mutate((site) => { site.skills[1].displayName = '<b>x</b>'; }), 'invalid_field').path).toBe(
      'skills[1].displayName',
    );
    expect(expectParse(mutate((site) => { site.templates[0].media.desktop.zz = 1; }), 'unknown_key').path).toBe(
      'templates[0].media.desktop',
    );
  });
});

describe('2 MB cap', () => {
  it('checks the cap before JSON.parse', () => {
    expectParse('x'.repeat(CP_SITE_MAX_BYTES + 1), 'too_large');
  });

  it('counts UTF-8 bytes, not UTF-16 length', () => {
    const text = `"${'\u0645'.repeat(1_100_000)}"\n`;
    expect(text.length).toBeLessThan(CP_SITE_MAX_BYTES);
    expect(byteLength(text)).toBeGreaterThan(CP_SITE_MAX_BYTES);
    expectParse(text, 'too_large');
  });

  it('parses a canonical document just under the cap in under 1 s', () => {
    const one = byteLength(serializeCpSite(promptSite(1)));
    const two = byteLength(serializeCpSite(promptSite(2)));
    const per = two - one;
    const count = Math.floor((CP_SITE_MAX_BYTES - one) / per) + 1;
    const text = serializeCpSite(promptSite(count));
    expect(byteLength(text)).toBeLessThanOrEqual(CP_SITE_MAX_BYTES);
    expect(CP_SITE_MAX_BYTES - byteLength(text)).toBeLessThan(per);
    const start = performance.now();
    const site = parseCpSite(text);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(site.prompts).toHaveLength(count);
    expectCode(() => serializeCpSite(promptSite(count + 1)), 'too_large');
  });
});

describe('encoding and canonical form', () => {
  const text = raw(fixture());

  it('rejects BOM, CR, missing or double final LF', () => {
    expectParse(`\uFEFF${text}`, 'bad_encoding');
    expectParse(text.replace(/\n/g, '\r\n'), 'bad_encoding');
    expectParse(`{\r${text.slice(2)}`, 'bad_encoding');
    expectParse(text.slice(0, -1), 'bad_encoding');
    expectParse(`${text}\n`, 'bad_encoding');
  });

  it('rejects invalid JSON', () => {
    expectParse('{\n', 'bad_json');
    expectParse('\n', 'bad_json');
  });

  it('rejects valid but non-canonical JSON', () => {
    const site = fixture();
    expectParse(`${JSON.stringify(site)}\n`, 'not_canonical');
    expectParse(`${JSON.stringify(site, null, '\t')}\n`, 'not_canonical');
    expectParse(`${JSON.stringify(site, null, 4)}\n`, 'not_canonical');
    expectParse(mutate((loose) => { loose.prompts.reverse(); }), 'not_canonical');
    expectParse(text.replace('{\n  "version": 1,', '{\n  "version": 1,\n  "version": 1,'), 'not_canonical');
    expectParse(text.replace('"Abcdefghijk"', '"\\u0041bcdefghijk"'), 'not_canonical');
    expectParse(text.replace('"version": 1,', '"version": 1.0,'), 'not_canonical');
    expectParse(text.replace('"autoPublish": false', '"autoPublish": false '), 'not_canonical');
  });

  it('gives bad_type, not a crash, for a 500 000-deep nest inside a field', () => {
    const deep = `${'['.repeat(500_000)}${']'.repeat(500_000)}`;
    const nested = text.replace('"category": "ugc"', `"category": ${deep}`);
    expect(nested.length).toBeLessThan(CP_SITE_MAX_BYTES);
    expectParse(nested, 'bad_type');
  });
});

describe('types', () => {
  it('parse needs a string', () => {
    for (const value of [undefined, null, 42, {}, Buffer.from(raw(fixture()))]) {
      expectCode(() => parseCpSite(value), 'not_text');
    }
  });

  it('serialise needs a plain object', () => {
    class Site {
      version = 1;
    }
    for (const value of [null, undefined, 'x', [], new Site(), Object.create({ version: 1 })]) {
      expectCode(() => serializeCpSite(value), 'bad_type');
    }
  });

  it('rejects arrays that are not real or dense, and wrong types', () => {
    const sparse = fixture() as unknown as Loose;
    sparse.prompts = [sparse.prompts[0], , sparse.prompts[2]]; // eslint-disable-line no-sparse-arrays
    expectCode(() => serializeCpSite(sparse), 'bad_type');
    expectParse(mutate((site) => { site.prompts = {}; }), 'bad_type');
    expectParse(mutate((site) => { site.youtube = []; }), 'bad_type');
    expectParse(mutate((site) => { site.youtube = null; }), 'bad_type');
    expectParse(mutate((site) => { site.prompts[0] = 'x'; }), 'bad_type');
    expectParse(mutate((site) => { site.skills[0].tags = 'claude'; }), 'bad_type');
    expectParse(mutate((site) => { site.skills[0].displayName = 7; }), 'bad_type');
    expectParse(mutate((site) => { site.skills[0].displayName = null; }), 'bad_type');
  });

  it('rejects boolean strings and numbers for booleans', () => {
    expectParse(mutate((site) => { site.youtube.autoPublish = 'true'; }), 'bad_type');
    expectParse(mutate((site) => { site.skills[0].pinned = 1; }), 'bad_type');
    expectParse(mutate((site) => { site.skills[0].archived = 'false'; }), 'bad_type');
    expectParse(mutate((site) => { site.templates[0].placeHome = null; }), 'bad_type');
  });

  it('rejects wrong number forms', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, -0]) {
      const site = fixture() as unknown as Loose;
      site.prompts[0].rev = value;
      expectCode(() => serializeCpSite(site), 'bad_type');
    }
    for (const value of [1.5, 2 ** 53, 0, -1]) {
      const site = fixture() as unknown as Loose;
      site.prompts[0].rev = value;
      expectCode(() => serializeCpSite(site), 'invalid_field');
    }
    expectParse(raw(fixture()).replace('"rev": 1\n', '"rev": 1e400\n'), 'bad_type');
    expectParse(raw(fixture()).replace('"sortOrder": 0,', '"sortOrder": -0,'), 'bad_type');
    expectParse(mutate((site) => { site.skills[0].stars = '5'; }), 'bad_type');
    expectParse(mutate((site) => { site.skills[0].stars = -1; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].forks = 2.5; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].sortOrder = 10000; }), 'invalid_field');
    expectOk(mutate((site) => { site.skills[0].sortOrder = 9999; }));
  });

  it('rejects any version other than the number 1', () => {
    for (const version of [2, 0, '1', null, true]) {
      expectParse(mutate((site) => { site.version = version; }), 'bad_version');
    }
  });
});

describe('field rules', () => {
  it('rejects hostile name text instead of cleaning it', () => {
    expectParse(mutate((site) => { site.skills[0].displayName = '<b>Bold</b>'; }), 'invalid_field', 'forbidden_char');
    expectParse(mutate((site) => { site.skills[0].displayName = 'Evil\u202Etxt'; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].nameEn = 'One\u2028Two'; }), 'invalid_field', 'too_many_lines');
    expectParse(mutate((site) => { site.templates[0].nameEn = 'Cafe\u0301'; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].nameEn = 'Tab\there'; }), 'invalid_field', 'forbidden_char');
    expectParse(mutate((site) => { site.templates[0].nameEn = 'Lone\uD800'; }), 'invalid_field', 'forbidden_char');
    expectParse(mutate((site) => { site.templates[0].nameEn = 'Lone\uDC00'; }), 'invalid_field', 'forbidden_char');
    expectParse(mutate((site) => { site.templates[0].nameEn = ' padded'; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].descEn = 'Tab\tdesc'; }), 'invalid_field', 'forbidden_char');
    expectParse(mutate((site) => { site.templates[0].descEn = 'Bidi\u202Edesc'; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].descEn = 'One\u2029Two'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].displayName = ''; }), 'invalid_field', 'empty');
    expectOk(mutate((site) => { site.templates[0].descEn = '<b>allowed in descriptions</b>'; }));
    expectOk(mutate((site) => { site.templates[0].nameEn = 'Caf\u00E9 \u{1F600}'; }));
  });

  it('enforces name and description lengths, lines and tags', () => {
    expectOk(mutate((site) => { site.skills[0].displayName = 'a'.repeat(80); }));
    expectParse(mutate((site) => { site.skills[0].displayName = 'a'.repeat(81); }), 'invalid_field', 'too_long');
    expectOk(mutate((site) => { site.templates[0].nameAr = '\u0645'.repeat(80); }));
    expectParse(mutate((site) => { site.templates[0].nameAr = '\u0645'.repeat(81); }), 'invalid_field', 'too_long');
    expectOk(mutate((site) => { site.skills[0].descriptionEn = 'a'.repeat(280); }));
    expectParse(mutate((site) => { site.skills[0].descriptionEn = 'a'.repeat(281); }), 'invalid_field', 'too_long');
    expectOk(mutate((site) => { site.templates[0].descAr = 'a\nb\nc'; }));
    expectParse(mutate((site) => { site.templates[0].descAr = 'a\nb\nc\nd'; }), 'invalid_field', 'too_many_lines');
    const tags = ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8'];
    expectOk(mutate((site) => { site.skills[0].tags = tags; }));
    expectParse(mutate((site) => { site.skills[0].tags = [...tags, 't9']; }), 'invalid_field', 'too_many_tags');
    expectParse(mutate((site) => { site.templates[0].tags = ['Bad Tag']; }), 'invalid_field', 'bad_tag');
    expectParse(mutate((site) => { site.templates[0].tags = ['a', 'a']; }), 'invalid_field', 'duplicate_tag');
  });

  it('rejects hostile and non-canonical URLs', () => {
    const cases: Array<[string, string]> = [
      ['http://example.com/', 'not_https'],
      ['https://user:pw@example.com/', 'userinfo'],
      ['https://127.0.0.1/', 'ip_host'],
      ['https://[::1]/', 'ip_host'],
      ['https://localhost/', 'bad_host'],
      ['javascript:alert(1)', 'not_https'],
    ];
    for (const [url, cause] of cases) {
      expectParse(mutate((site) => { site.templates[0].previewUrl = url; }), 'invalid_field', cause);
      expectParse(mutate((site) => { site.skills[0].homepageUrl = url; }), 'invalid_field', cause);
    }
    expectParse(mutate((site) => { site.templates[0].previewUrl = 'https://Example.com'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].homepageUrl = 'https://example.com'; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].previewUrl = null; }), 'bad_type');
  });

  it('checks licences and downloads', () => {
    expectParse(mutate((site) => { site.skills[0].licenseSpdx = 'WTFPL'; }), 'invalid_field', 'unknown_license');
    expectParse(mutate((site) => { site.templates[0].licenseSpdx = 'mit'; }), 'invalid_field', 'unknown_license');
    expectParse(mutate((site) => { site.templates[0].licenseSpdx = null; }), 'bad_type');
    expectParse(
      mutate((site) => { site.templates[0].downloadUrl = 'https://github.com/other/repo/releases/download/v1/a.zip'; }),
      'invalid_field',
      'bad_release_url',
    );
    expectParse(
      mutate((site) => {
        site.templates[0].downloadUrl = 'https://github.com/muataz94/cue-templates-evil/releases/download/v1/a.zip';
      }),
      'invalid_field',
      'bad_release_url',
    );
    expectParse(
      mutate((site) => { site.templates[0].downloadUrl = 'https://GitHub.com/muataz94/cue-templates/releases/download/v1/a.zip'; }),
      'invalid_field',
    );
    expectParse(mutate((site) => { site.templates[0].downloadBytes = null; }), 'rule_failed');
    expectParse(mutate((site) => { site.templates[1].downloadBytes = 10; }), 'rule_failed');
    expectParse(mutate((site) => { site.templates[0].downloadBytes = 0; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].downloadBytes = 2147483649; }), 'invalid_field');
    expectOk(mutate((site) => { site.templates[0].downloadBytes = 2147483648; }));
    expectOk(mutate((site) => { site.templates[0].downloadBytes = 1; }));
    expectOk(
      mutate((site) => {
        site.templates[1].downloadUrl = 'https://github.com/Some-Org/docs-kit/releases/download/v2/kit.zip';
        site.templates[1].downloadBytes = 99;
      }),
    );
  });

  it('checks install commands, repo names and categories', () => {
    expectParse(mutate((site) => { site.skills[0].installCommand = 'npm i x\nrm -rf /'; }), 'invalid_field', 'forbidden_char');
    expectParse(mutate((site) => { site.skills[0].installCommand = 'npm i caf\u00E9'; }), 'invalid_field', 'forbidden_char');
    expectParse(mutate((site) => { site.skills[0].installCommand = ''; }), 'invalid_field', 'empty');
    expectParse(mutate((site) => { site.skills[0].repoName = '..'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].repoName = 'skills.git'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].repoName = 'a/b'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].repoOwner = 'github.com.evil'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].repoOwner = '-owner'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].category = 'Not A Tag'; }), 'invalid_field', 'bad_tag');
    expectParse(mutate((site) => { site.templates[0].category = 'shop'; }), 'invalid_field');
    expectParse(mutate((site) => { site.prompts[0].category = 'cooking'; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].kind = 'mine'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].language = 'fr'; }), 'invalid_field');
  });

  it('checks ids', () => {
    expectParse(mutate((site) => { site.prompts[0].id = '-abcdefghi'; }), 'bad_id');
    expectParse(mutate((site) => { site.prompts[0].id = '-abcdefghijk'; }), 'bad_id');
    expectParse(mutate((site) => { site.prompts[0].id = '-abcdefghi!'; }), 'bad_id');
    for (const id of ['I', 'L', 'O', 'U', 'a'].map((c) => `sk_${c}${'A'.repeat(25)}`).concat(`sk_${'A'.repeat(25)}`)) {
      expectParse(mutate((site) => { site.skills[0].id = id; }), 'bad_id');
    }
    expectParse(mutate((site) => { site.skills[0].id = TP_A; }), 'bad_id');
    expectParse(mutate((site) => { site.templates[0].id = SK_A; }), 'bad_id');
    expectParse(mutate((site) => { site.templates[0].id = `tp_${'a'.repeat(26)}`; }), 'bad_id');
  });

  it('checks template slugs', () => {
    for (const slug of ['-bad', 'bad-', 'Bad', 'a_b', '', 'a'.repeat(65)]) {
      expectParse(mutate((site) => { site.templates[0].slug = slug; }), 'invalid_field');
    }
    expectOk(mutate((site) => { site.templates[0].slug = 'a'.repeat(64); }));
    expectOk(mutate((site) => { site.templates[0].slug = 'a'; }));
  });

  it('checks media', () => {
    for (const file of [`${'A'.repeat(64)}.webp`, `${'a'.repeat(63)}.webp`, `${HEX_A}.svg`, `${HEX_A}.jpeg`, `../${HEX_A}.png`]) {
      expectParse(mutate((site) => { site.templates[0].media.desktop.file = file; }), 'invalid_field');
    }
    expectParse(mutate((site) => { site.templates[0].media.phone.width = 0; }), 'invalid_field');
    expectParse(mutate((site) => { site.templates[0].media.phone.height = 2561; }), 'invalid_field');
    expectOk(mutate((site) => { site.templates[0].media.phone.height = 2560; }));
    expectParse(mutate((site) => { site.templates[0].media.desktop = null; }), 'bad_type');
  });

  it('checks dates', () => {
    expectParse(mutate((site) => { site.skills[0].pushedAt = '2026-02-30T00:00:00Z'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].pushedAt = '2026-01-01T00:00:00.000Z'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].pushedAt = '2026-01-01T24:00:00Z'; }), 'invalid_field');
    expectParse(mutate((site) => { site.skills[0].pushedAt = '2026-01-01 00:00:00Z'; }), 'invalid_field');
    expectOk(mutate((site) => { site.skills[0].pushedAt = '2024-02-29T23:59:59Z'; }));
  });
});

describe('cross-field rules', () => {
  it('applies the language matrix to skills', () => {
    const skill = (language: string, en: string | null, ar: string | null) =>
      mutate((site) => {
        site.skills[0].language = language;
        site.skills[0].descriptionEn = en;
        site.skills[0].descriptionAr = ar;
      });
    expectOk(skill('en_ar', 'E', AR_DESC));
    expectOk(skill('en', 'E', null));
    expectOk(skill('ar', null, AR_DESC));
    expectParse(skill('en_ar', null, AR_DESC), 'rule_failed');
    expectParse(skill('en_ar', 'E', null), 'rule_failed');
    expectParse(skill('en', null, null), 'rule_failed');
    expectParse(skill('en', 'E', AR_DESC), 'rule_failed');
    expectParse(skill('ar', null, null), 'rule_failed');
    expectParse(skill('ar', 'E', AR_DESC), 'rule_failed');
  });

  it('applies the language matrix to templates', () => {
    const template = (language: string, en: boolean, ar: boolean, partial?: 'name' | 'desc') =>
      mutate((site) => {
        const t = site.templates[0];
        t.language = language;
        t.nameEn = en ? 'Name' : null;
        t.descEn = en ? 'Desc' : null;
        t.nameAr = ar ? AR_NAME : null;
        t.descAr = ar ? AR_DESC : null;
        if (partial === 'name') {
          if (en) t.nameEn = null;
          else t.nameAr = null;
        }
        if (partial === 'desc') {
          if (en) t.descEn = null;
          else t.descAr = null;
        }
      });
    expectOk(template('en_ar', true, true));
    expectOk(template('en', true, false));
    expectOk(template('ar', false, true));
    expectParse(template('en_ar', true, false), 'rule_failed');
    expectParse(template('en_ar', false, true), 'rule_failed');
    expectParse(template('en_ar', true, true, 'name'), 'rule_failed');
    expectParse(template('en', false, false), 'rule_failed');
    expectParse(template('en', true, true), 'rule_failed');
    expectParse(template('en', true, false, 'desc'), 'rule_failed');
    expectParse(template('ar', false, false), 'rule_failed');
    expectParse(template('ar', true, true), 'rule_failed');
    expectParse(template('ar', false, true, 'name'), 'rule_failed');
  });

  it('needs at least one template placement', () => {
    expectParse(
      mutate((site) => {
        const t = site.templates[0];
        t.placeTemplatesPage = false;
        t.placeHome = false;
        t.placeCategory = false;
        t.placeSearch = false;
      }),
      'rule_failed',
    );
  });
});

describe('uniqueness', () => {
  it('rejects duplicate ids, slugs and skill repos', () => {
    expectParse(mutate((site) => { site.prompts[1].id = site.prompts[0].id; }), 'duplicate');
    expectParse(mutate((site) => { site.skills[1].id = SK_A; }), 'duplicate');
    expectParse(mutate((site) => { site.templates[1].id = TP_A; }), 'duplicate');
    expectParse(mutate((site) => { site.templates[1].slug = 'landing-one'; }), 'duplicate');
    expectParse(
      mutate((site) => {
        site.skills[0].repoOwner = 'Foo';
        site.skills[0].repoName = 'Bar';
        site.skills[1].repoOwner = 'foo';
        site.skills[1].repoName = 'bar';
      }),
      'duplicate',
    );
    expectParse(
      mutate((site) => {
        site.skills[0].repoOwner = 'a-b';
        site.skills[0].repoName = 'c';
        site.skills[1].repoOwner = 'a';
        site.skills[1].repoName = 'b-c';
      }),
      'duplicate',
    );
  });
});

describe('no echo', () => {
  const marker = 'ZZHOSTILEZZ';
  const errors = () => [
    catchError(() => parseCpSite(mutate((site) => { site.skills[0].displayName = `<${marker}>`; }))),
    catchError(() => parseCpSite(mutate((site) => { site.skills[0].id = marker; }))),
    catchError(() => parseCpSite(mutate((site) => { site.prompts[0].category = marker; }))),
    catchError(() => parseCpSite(mutate((site) => { site.skills[0][marker] = marker; }))),
    catchError(() => parseCpSite(mutate((site) => { site[marker] = 1; }))),
    catchError(() => parseCpSite(`{"${marker}": ${marker}}\n`)),
    catchError(() => parseCpSite(`${marker}\n`)),
    catchError(() => parseCpSite(`${JSON.stringify(fixture()).replace('Tool kit', marker)}\n`)),
    catchError(() => serializeCpSite({ ...fixture(), [marker]: marker })),
  ];

  it('never puts input values or unknown key names in the error', () => {
    for (const error of errors()) {
      expect(error.message).not.toContain(marker);
      expect(error.path).not.toContain(marker);
      expect(String(error)).not.toContain(marker);
      expect(JSON.stringify(error)).not.toContain(marker);
      expect(error.cause).not.toBeInstanceOf(SyntaxError);
      expect(error.cause === undefined || typeof error.cause === 'string').toBe(true);
      expect(error.name).toBe('CpSiteError');
    }
  });

  it('uses one fixed message per code', () => {
    const a = catchError(() => parseCpSite(mutate((site) => { site.skills[0].displayName = '<a>'; })));
    const b = catchError(() => parseCpSite(mutate((site) => { site.templates[1].previewUrl = 'http://x.example/'; })));
    expect(a.code).toBe('invalid_field');
    expect(a.message).toBe(b.message);
  });
});

describe('source guards', () => {
  const source = readFileSync(new URL('../src/lib/cp/site-data.ts', import.meta.url), 'utf8');
  const data = readFileSync(new URL('../data/cp/site.json', import.meta.url), 'utf8');

  it('imports only from ./validate and ../clean-text, statically', () => {
    const importLines = source.split('\n').filter((line) => /^\s*import\b/.test(line));
    const specifiers = [...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g)].map((match) => match[1]);
    expect(importLines.length).toBeGreaterThan(0);
    expect(specifiers.length).toBe(importLines.length);
    for (const specifier of specifiers) expect(['./validate', '../clean-text']).toContain(specifier);
  });

  it('uses no I/O, environment, clock or randomness', () => {
    for (const banned of [
      'import(',
      'require(',
      'fetch',
      'node:',
      'process',
      'Buffer',
      'Date.now',
      'Math.random',
      'XMLHttpRequest',
      'WebSocket',
    ]) {
      expect(source.includes(banned), banned).toBe(false);
    }
  });

  it('keeps PROMPT_CATEGORIES equal to the Category union', () => {
    const types = readFileSync(new URL('../src/lib/types.ts', import.meta.url), 'utf8');
    const union = /export type Category =([^;]+);/.exec(types);
    expect(union).not.toBeNull();
    const members = [...union![1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect([...PROMPT_CATEGORIES]).toEqual(members);
  });

  it('never says most used or most copied, and has no counter keys', () => {
    expect(source).not.toMatch(/most (used|copied)/i);
    expect(data).not.toMatch(/most (used|copied)/i);
    const keys = new Set<string>();
    const walk = (value: unknown) => {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value !== null && typeof value === 'object') {
        for (const [key, inner] of Object.entries(value)) {
          keys.add(key);
          walk(inner);
        }
      }
    };
    walk(parseCpSite(raw(fixture())));
    expect(keys.size).toBeGreaterThan(40);
    for (const key of keys) expect(key).not.toMatch(/views|copies|uses|count/i);
  });
});

describe('audit additions (PR #25)', () => {
  it('detects release files case-insensitively and only after owner/repo', () => {
    const upper = 'https://github.com/muataz94/cue-templates/RELEASES/DOWNLOAD/v1/a.zip';
    expectParse(mutate((site) => { site.templates[0].downloadUrl = upper; site.templates[0].downloadBytes = null; }), 'rule_failed');
    expectOk(mutate((site) => { site.templates[0].downloadUrl = upper; }));
    expectOk(mutate((site) => { site.templates[1].downloadUrl = 'https://github.com/releases/download/'; }));
    expectParse(mutate((site) => { site.templates[1].downloadUrl = 'https://github.com/releases/download/'; site.templates[1].downloadBytes = 7; }), 'rule_failed');
  });
  it('anchors the media file name at both ends', () => {
    for (const file of [`${HEX_A}.png.svg`, `${HEX_A}.pngx`, `${HEX_A}.png\n`]) {
      expectParse(mutate((site) => { site.templates[0].media.desktop.file = file; }), 'invalid_field');
    }
  });
  it('caps serialise output in UTF-8 bytes and checks every integer bound', () => {
    const crockford = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    const skillId = (n: number) => `sk_${[...Array(26)].map((_, i) => crockford[Math.floor(n / 32 ** (25 - i)) % 32]).join('')}`;
    const base = fixture().skills[1];
    const skills = [...Array(2000)].map((_, n) => ({
      ...base, id: skillId(n), repoName: `r${n}`, language: 'ar' as const, descriptionEn: null, descriptionAr: '\u0645'.repeat(280),
    }));
    const site = { ...EMPTY_CP_SITE, skills };
    expect(JSON.stringify(site, null, 2).length).toBeLessThan(CP_SITE_MAX_BYTES);
    expectCode(() => serializeCpSite(site), 'too_large');
    expectParse(mutate((s) => { s.templates[0].media.desktop.width = 2561; }), 'invalid_field');
    expectParse(mutate((s) => { s.skills[0].stars = 2 ** 53; }), 'invalid_field');
    expectOk(mutate((s) => { s.skills[0].stars = Number.MAX_SAFE_INTEGER; }));
  });
  it('rejects array subclasses and accepts null-prototype objects in serialise', () => {
    class List extends Array {}
    const sub = fixture() as unknown as Loose;
    sub.prompts = List.from(sub.prompts);
    expectCode(() => serializeCpSite(sub), 'bad_type');
    const bare = Object.assign(Object.create(null), fixture());
    expect(serializeCpSite(bare)).toBe(raw(fixture()));
  });
});
