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
    expect(text).not.toMatch(/(?<![\w-])(?:white|black)(?![\w-])/i);
  });

  it('reserves the ember token for the one approved action selector', () => {
    const css = filesBelow(stylesDirectory, ['.css']).map((path) => readFileSync(path, 'utf8')).join('\n');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*var\(--ember\)[^{}]*)\}/gu)];
    expect(rules.length).toBeGreaterThan(0);
    for (const [, selector] of rules) {
      for (const part of selector.split(',')) {
        expect(part.trim()).toMatch(/^\.btn-ember(?::(?:hover|focus-visible))?$/u);
      }
    }
  });

  it('gives colour properties and SVG paint attributes only tokens or currentColor', () => {
    const text = sourceText();
    const neutral =
      /var\(--[a-z0-9-]+\)|#[0-9a-f]{3,8}\b|-?\d*\.?\d+(?:px|rem|em|%)?|\b(?:solid|dashed|dotted|none|transparent|currentcolor|inherit|initial|unset)\b|[\s,]/gi;
    const declarations = text.matchAll(
      /(?:^|[;{\s])(?:color|background(?:-color)?|border(?:-(?:block|inline)(?:-(?:start|end))?)?(?:-color)?|outline(?:-color)?|fill|stroke|caret-color|accent-color|text-decoration-color|box-shadow)\s*:\s*([^;}]+)/gi,
    );
    for (const [declaration, value] of declarations) {
      expect(value.replace(neutral, ''), declaration.trim()).toBe('');
    }
    for (const match of text.matchAll(/\s(?:fill|stroke|stop-color|color)\s*=\s*"([^"]*)"/gi)) {
      expect(match[1], match[0].trim()).toMatch(/^(?:currentColor|none)$/);
    }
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
    for (const [declaration, value] of declarations) {
      expect(value, `durations must be in ms: ${declaration}`).not.toMatch(/(?<![\w.-])\d*\.?\d+s\b/);
      const scrubbed = value
        .replace(/\b(?:transform|opacity|none|ease|linear|forwards|infinite)\b/gi, '')
        .replace(/var\([^)]*\)|cubic-bezier\([^)]*\)|\d+(?:\.\d+)?(?:ms|s)?|[,\s-]/g, '');
      expect(scrubbed).toBe('');
    }
  });

  it('writes the ember colour value only once, as the --ember token', () => {
    const text = sourceText();
    const hits = [...text.matchAll(/#ff5a36\b/giu)];
    expect(hits).toHaveLength(1);
    expect(text).toMatch(/--ember:\s*#FF5A36;/u);
  });

  it('has no hover transform outside the hover plus motion-allowed media block', () => {
    const css = filesBelow(stylesDirectory, ['.css']).map((path) => readFileSync(path, 'utf8')).join('\n');
    const gate = /@media\s*\(hover:\s*hover\)\s*and\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{/giu;
    let outside = '';
    let index = 0;
    for (const match of css.matchAll(gate)) {
      outside += css.slice(index, match.index);
      let depth = 1;
      let cursor = (match.index ?? 0) + match[0].length;
      while (depth > 0 && cursor < css.length) {
        if (css[cursor] === '{') depth += 1;
        if (css[cursor] === '}') depth -= 1;
        cursor += 1;
      }
      index = cursor;
    }
    outside += css.slice(index);
    for (const [, selector, body] of outside.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
      if (/:hover/u.test(selector)) expect(body, selector.trim()).not.toMatch(/\b(?:transform|scale|translate|rotate)\s*:/u);
    }
  });

  it('gives home controls at least 44 px targets', () => {
    const css = readFileSync(join(stylesDirectory, 'home.css'), 'utf8');
    expect(css).toMatch(/\.demo-picker button,\s*\.chip,\s*\.sort-control select\s*\{[^}]*min-block-size:\s*44px/u);
    expect(css).toMatch(/\.demo-picker button\s*\{[^}]*min-inline-size:\s*44px/u);
    expect(css).toMatch(/\.btn\s*\{[^}]*min-block-size:\s*(?:4[4-9]|[5-9]\d)px/u);
    for (const [, value] of css.matchAll(/min-block-size:\s*(\d+)px/gu)) expect(Number(value)).toBeGreaterThanOrEqual(44);
  });

  it('enables card hover zoom only when motion is allowed', () => {
    const css = readFileSync(join(stylesDirectory, 'home.css'), 'utf8');
    expect(css).toMatch(
      /@media\s*\(hover:\s*hover\)\s*and\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{[\s\S]*?\.card:hover\s+\.card-media\s+img\s*\{[^}]*transform:\s*scale\(/iu,
    );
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
    for (const [declaration, value] of text.matchAll(/(?:^|[;{\s])font\s*:\s*([^;}]+)/gi)) {
      expect(value, declaration.trim()).not.toMatch(/\b(?:bold|bolder|lighter)\b/i);
      for (const [number] of value.matchAll(/(?<![\w.])[1-9]00(?![\w.%])/g)) {
        expect(['400', '500', '600'], declaration.trim()).toContain(number);
      }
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

function ruleBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm'));
  if (match === null) throw new Error(`Missing rule: ${selector}`);
  return match[1];
}

describe('touch targets', () => {
  it('gives every header and footer link a target at least 44px tall', () => {
    const css = readFileSync(join(stylesDirectory, 'base.css'), 'utf8');
    for (const selector of ['.brand', '.follow-link', '.social-link', '.to-top']) {
      const body = ruleBody(css, selector);
      const sizes = [...body.matchAll(/(?:^|[;\s])(?:min-)?block-size\s*:\s*(\d+)px/g)].map((m) =>
        Number(m[1]),
      );
      expect(sizes.length, selector).toBeGreaterThan(0);
      expect(Math.max(...sizes), selector).toBeGreaterThanOrEqual(44);
    }
    const shared = ruleBody(css, '.primary-nav a,\n.lang-link,\n.footer-nav a');
    expect(shared).toMatch(/min-block-size\s*:\s*44px/);
  });
});

describe('favicon', () => {
  it('uses only brand colours and no luminance mask (a bone mask dims the ring)', () => {
    const svg = readFileSync(join(repositoryRoot, 'public', 'favicon.svg'), 'utf8');
    const allowed = new Set(Object.values(colors).map((value) => value.toUpperCase()));
    for (const match of svg.matchAll(/#[0-9a-f]{3,8}\b/gi)) {
      expect(allowed.has(match[0].toUpperCase()), `unapproved color ${match[0]}`).toBe(true);
    }
    expect(svg).not.toMatch(/<mask\b/i);
    expect(svg).not.toMatch(/<style\b|\sstyle=/i);
  });
});

describe('prompt page styles', () => {
  it('clips the hero demo prompt instead of scrolling it inside aria-hidden', () => {
    const css = readFileSync(join(stylesDirectory, 'home.css'), 'utf8');
    expect(css).toMatch(/(?:^|\})\s*\.demo-prompt pre\s*\{[^}]*overflow:\s*hidden/u);
  });

  it('shows the full prompt on the prompt page without an inner scroller', () => {
    const css = readFileSync(join(stylesDirectory, 'prompt.css'), 'utf8');
    const body = ruleBody(css, '.prompt-full');
    expect(body).toMatch(/max-block-size:\s*none/u);
    expect(body).toMatch(/overflow:\s*visible/u);
    expect(body).toMatch(/white-space:\s*pre-wrap/u);
    expect(body).toMatch(/overflow-wrap:\s*anywhere/u);
  });

  it('gives prompt and category page controls at least 44 px targets', () => {
    const css = readFileSync(join(stylesDirectory, 'prompt.css'), 'utf8');
    for (const selector of ['.breadcrumbs a', '.prompt-facts a', '.category-nav a']) {
      expect(ruleBody(css, selector), selector).toMatch(/min-block-size:\s*44px/u);
    }
  });

  it('animates the copied tick only through opacity and only when motion is allowed', () => {
    const css = readFileSync(join(stylesDirectory, 'prompt.css'), 'utf8');
    const outside = css.replace(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{[\s\S]*?\}\s*\}/gu, '');
    expect(outside).not.toMatch(/\b(?:transition|animation)\s*:/u);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.copy-icons svg\s*\{\s*transition:\s*opacity var\(--m-200\) var\(--ease-out\);/u);
  });
});
