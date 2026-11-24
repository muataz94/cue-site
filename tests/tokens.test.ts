import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repositoryRoot = resolve(import.meta.dirname, '..');
const stylesDirectory = join(repositoryRoot, 'src', 'styles');
const tokensPath = join(stylesDirectory, 'tokens.css');
const fontsPath = join(stylesDirectory, 'fonts.css');

const colors = {
  charcoal: '#1B1D22',
  bone: '#F1EEE8',
  ember: '#FF5A36',
  raise: '#23262C',
  line: '#353941',
  muted: '#A2A6AD',
} as const;

function filesBelow(directory: string, extensions: string[]): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return filesBelow(path, extensions);
    return extensions.includes(extname(entry.name)) ? [path] : [];
  });
}

function sourceText(): string {
  const files = [
    ...filesBelow(stylesDirectory, ['.css']),
    ...filesBelow(join(repositoryRoot, 'src', 'components'), ['.astro']),
    ...filesBelow(join(repositoryRoot, 'src', 'layouts'), ['.astro']),
  ];
  return files.map((path) => readFileSync(path, 'utf8')).join('\n');
}

function channel(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const components = hex.slice(1).match(/.{2}/g)?.map((part) => channel(Number.parseInt(part, 16)));
  if (components === undefined) throw new Error(`Bad color: ${hex}`);
  return 0.2126 * components[0] + 0.7152 * components[1] + 0.0722 * components[2];
}

function contrast(first: string, second: string): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('design colors and contrast', () => {
  it('defines exactly the six approved brand tokens and no other color syntax', () => {
    const tokens = readFileSync(tokensPath, 'utf8');
    const text = sourceText();
    const allowed = new Set(Object.values(colors).map((value) => value.toUpperCase()));

    for (const [name, value] of Object.entries(colors)) {
      expect(tokens).toMatch(new RegExp(`--${name}\\s*:\\s*${value}`, 'i'));
    }
    for (const match of text.matchAll(/#[0-9a-f]{3,8}\b/gi)) {
      expect(allowed.has(match[0].toUpperCase()), `unapproved color ${match[0]}`).toBe(true);
    }
    expect(text).not.toMatch(/\b(?:rgb|hsl|oklch)\s*\(/i);
    expect(text).not.toMatch(
      /(?:^|[;{])\s*(?:color|background(?:-color)?|border(?:-[a-z-]+)?|fill|stroke|outline)\s*:\s*(?:white|black)\b/im,
    );
  });

  it('pins the planned WCAG contrast ratios and safe text pairs', () => {
    const ratios = [
      contrast(colors.bone, colors.charcoal),
      contrast(colors.bone, colors.raise),
      contrast(colors.muted, colors.charcoal),
      contrast(colors.muted, colors.raise),
      contrast(colors.ember, colors.charcoal),
      contrast(colors.ember, colors.raise),
      contrast(colors.ember, colors.bone),
      contrast(colors.line, colors.charcoal),
    ];
    const expected = [14.56, 13.09, 6.9, 6.2, 5.43, 4.89, 2.68, 1.46];
    ratios.forEach((ratio, index) => expect(ratio).toBeCloseTo(expected[index], 2));
    ratios.slice(0, 6).forEach((ratio) => expect(ratio).toBeGreaterThanOrEqual(4.5));
    expect(ratios[6]).toBeLessThan(3);
  });
});

describe('motion, type and direction safeguards', () => {
  it('uses only approved durations and disables motion when requested', () => {
    const text = sourceText();
    const durations = [...text.matchAll(/\b(\d+)ms\b/g)].map((match) => Number(match[1]));
    expect(durations.length).toBeGreaterThan(0);
    expect(durations.every((value) => [0, 100, 150, 200, 300].includes(value))).toBe(true);
    expect(text).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);

    const declarations = [...text.matchAll(/\b(?:transition|animation)(?:-[a-z-]+)?\s*:\s*([^;]+);/gi)];
    for (const [, value] of declarations) {
      const scrubbed = value
        .replace(/\b(?:transform|opacity|none|all|ease|linear|forwards|infinite)\b/gi, '')
        .replace(/var\([^)]*\)|cubic-bezier\([^)]*\)|\d+(?:\.\d+)?(?:ms|s)?|[,\s-]/g, '');
      expect(scrubbed).toBe('');
    }
  });

  it('uses only font weights 400, 500 and 600, with 400 600 font-face ranges', () => {
    const text = sourceText();
    const weights = [...text.matchAll(/font-weight\s*:\s*([^;]+);/gi)].map((match) =>
      match[1].trim(),
    );
    expect(weights.length).toBeGreaterThan(0);
    for (const weight of weights) {
      expect(['400', '500', '600', '400 600']).toContain(weight);
    }
  });

  it('uses logical rather than physical direction properties', () => {
    const text = sourceText();
    expect(text).not.toMatch(
      /\b(?:left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right|text-align:\s*(?:left|right)|float:\s*(?:left|right))\b/i,
    );
  });
});

describe('self-hosted fonts', () => {
  it('declares exactly four local font faces with swap and existing WOFF2 files', () => {
    const css = readFileSync(fontsPath, 'utf8');
    const faces = css.match(/@font-face\s*\{[^}]+\}/g) ?? [];
    expect(faces).toHaveLength(4);
    expect(css).not.toMatch(/https?:/i);

    for (const face of faces) {
      expect(face).toMatch(/font-display\s*:\s*swap/);
      expect(face).toMatch(/font-weight\s*:\s*400 600/);
      const url = face.match(/url\(['"]?([^'")]+)['"]?\)/)?.[1];
      expect(url).toBeDefined();
      expect(url).toMatch(/^\.\.\/assets\/fonts\/.+\.woff2$/);
      expect(existsSync(resolve(dirname(fontsPath), url ?? 'missing'))).toBe(true);
    }
  });
});
