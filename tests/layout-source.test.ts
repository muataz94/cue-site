import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repositoryRoot = resolve(import.meta.dirname, '..');
const sourceRoot = join(repositoryRoot, 'src');

function filesBelow(directory: string, extension: string): string[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return filesBelow(path, extension);
    return extname(entry.name) === extension ? [path] : [];
  });
}

const layoutFiles = [
  ...filesBelow(join(sourceRoot, 'layouts'), '.astro'),
  ...filesBelow(join(sourceRoot, 'components'), '.astro'),
  ...filesBelow(join(sourceRoot, 'pages'), '.astro'),
];

function withoutExpressions(source: string): string {
  let result = '';
  let depth = 0;
  for (const character of source) {
    if (character === '{') {
      depth += 1;
      continue;
    }
    if (character === '}' && depth > 0) {
      depth -= 1;
      continue;
    }
    if (depth === 0) result += character;
  }
  return result;
}

function displayText(source: string): string {
  const withoutBlocks = source
    .replace(/^---[\s\S]*?---/u, '')
    .replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/giu, '')
    .replace(/<!--([\s\S]*?)-->/gu, '');
  return withoutExpressions(withoutBlocks)
    .replace(/<[^>]+>/gu, '')
    .replace(/&[a-z0-9#]+;/giu, '')
    .replace(/\s/gu, '');
}

describe('layout source safety', () => {
  it('has no hardcoded visible UI text outside translation expressions', () => {
    expect(layoutFiles.length).toBeGreaterThan(1);
    for (const path of layoutFiles) {
      const remaining = displayText(readFileSync(path, 'utf8'));
      expect(remaining, relative(repositoryRoot, path)).not.toMatch(/[A-Za-z\u0600-\u06FF]/u);
    }
  });

  it('uses expressions for accessible text attributes or an empty image alt', () => {
    for (const path of layoutFiles) {
      const source = readFileSync(path, 'utf8');
      for (const match of source.matchAll(/\b(aria-label|title|alt|placeholder)\s*=\s*("[^"]*"|'[^']*'|\{[^}]+\})/giu)) {
        const [, name, value] = match;
        const allowed = value.startsWith('{') || (name === 'alt' && /^(?:""|'')$/u.test(value));
        expect(allowed, `${relative(repositoryRoot, path)}: ${match[0]}`).toBe(true);
      }
    }
  });

  it('contains no inline style, event code or unsafe Astro escape hatch', () => {
    // Task 8: the prompt page's single JSON-LD data block is the one allowed set:html
    // (no-unsafe-html checks its value comes from videoJsonLd); everything else is unchanged.
    const promptPage = join(sourceRoot, 'pages', '[lang]', 'p', '[slug].astro');
    const jsonLdElement = '<script type="application/ld+json" slot="head" set:html={jsonLd} />';
    for (const path of layoutFiles) {
      let source = readFileSync(path, 'utf8');
      if (path === promptPage) {
        expect(source.split(jsonLdElement)).toHaveLength(2);
        source = source.replace(jsonLdElement, '');
      }
      expect(source, relative(repositoryRoot, path)).not.toMatch(/\sstyle\s*=/iu);
      expect(source, relative(repositoryRoot, path)).not.toMatch(/\son[a-z]+\s*=/iu);
      expect(source, relative(repositoryRoot, path)).not.toMatch(/\b(?:define:vars|is:inline|set:html)\b/iu);

      for (const script of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/giu)) {
        expect(script[1], relative(repositoryRoot, path)).not.toMatch(/\bis:inline\b/iu);
        expect(script[2].trim(), relative(repositoryRoot, path)).toMatch(
          /^import\s+['"][^'"]+['"];?$/u,
        );
      }
    }
  });

  it('keeps all component styles in the shared stylesheets, with no <style> block', () => {
    for (const path of layoutFiles) {
      expect(readFileSync(path, 'utf8'), relative(repositoryRoot, path)).not.toMatch(/<style\b/iu);
    }
  });

  it('keeps archive data out of layouts and components', () => {
    const reusable = [
      ...filesBelow(join(sourceRoot, 'layouts'), '.astro'),
      ...filesBelow(join(sourceRoot, 'components'), '.astro'),
    ];
    for (const path of reusable) {
      expect(readFileSync(path, 'utf8'), relative(repositoryRoot, path)).not.toMatch(
        /data\/items\.json/iu,
      );
    }
  });

  it('allows only the three localized pages to import the item archive, each through visibleItems', () => {
    const files = [
      ...filesBelow(sourceRoot, '.astro'),
      ...filesBelow(sourceRoot, '.ts'),
    ];
    const importers = files.filter((path) => /data[\\/]items\.json/iu.test(readFileSync(path, 'utf8')));
    expect(importers.map((path) => relative(repositoryRoot, path).replaceAll('\\', '/')).sort()).toEqual([
      'src/pages/[lang]/c/[category].astro',
      'src/pages/[lang]/index.astro',
      'src/pages/[lang]/p/[slug].astro',
    ]);
    for (const path of importers) {
      const source = readFileSync(path, 'utf8');
      expect(source, path).toContain('visibleItems(');
      expect(source, path).toContain('loadCpSite()');
    }
  });

  it('places the top target before, and separately from, the sticky header', () => {
    const base = readFileSync(join(sourceRoot, 'layouts', 'Base.astro'), 'utf8');
    const header = readFileSync(join(sourceRoot, 'components', 'Header.astro'), 'utf8');
    expect(header).not.toMatch(/<header\b[^>]*\bid="top"/iu);
    expect(base).toMatch(/<(?!header\b)[a-z][^>]*\bid="top"[^>]*>/iu);
    expect(base.indexOf('id="top"')).toBeLessThan(base.indexOf('<Header'));
  });

  it('keeps the hero picker hidden without JavaScript', () => {
    const hero = readFileSync(join(sourceRoot, 'components', 'Hero.astro'), 'utf8');
    const css = readFileSync(join(sourceRoot, 'styles', 'home.css'), 'utf8');
    expect(hero).toMatch(/class="demo-picker"[^>]*\bhidden\b/iu);
    expect(css).toMatch(/\.demo-picker\[hidden\]\s*\{[^}]*display:\s*none/iu);
  });

  it('ships the prompt copy button hidden until the script reveals it', () => {
    const view = readFileSync(join(sourceRoot, 'components', 'PromptView.astro'), 'utf8');
    const css = readFileSync(join(sourceRoot, 'styles', 'prompt.css'), 'utf8');
    const button = view.match(/<button\b[^>]*class="btn btn-ember copy-button"[^>]*>/u)?.[0] ?? '';
    expect(button).not.toBe('');
    expect(button).toMatch(/\shidden\s*>|\shidden\s/u);
    expect(css).toMatch(/\.copy-button\[hidden\]\s*\{[^}]*display:\s*none/iu);
  });

  it('never blocks text selection in any stylesheet', () => {
    for (const path of filesBelow(join(sourceRoot, 'styles'), '.css')) {
      expect(readFileSync(path, 'utf8'), relative(repositoryRoot, path)).not.toMatch(/user-select\s*:\s*none/iu);
    }
  });

  it('fills the head slot only on the prompt page, and only with its JSON-LD block', () => {
    const prompt = join(sourceRoot, 'pages', '[lang]', 'p', '[slug].astro');
    for (const path of filesBelow(join(sourceRoot, 'pages'), '.astro')) {
      const source = readFileSync(path, 'utf8');
      const slots = source.match(/slot\s*=\s*["']head["']/giu) ?? [];
      if (path === prompt) {
        expect(slots).toHaveLength(1);
        expect(source).toContain('<script type="application/ld+json" slot="head" set:html={jsonLd} />');
      } else {
        expect(slots, relative(repositoryRoot, path)).toHaveLength(0);
      }
    }
  });

  it('gives every Base page its own path, and keeps the root redirect off Base', () => {
    const pages = filesBelow(join(sourceRoot, 'pages'), '.astro');
    const base = readFileSync(join(sourceRoot, 'layouts', 'Base.astro'), 'utf8');
    expect(base).toMatch(/^\s*path: string;$/mu);
    for (const path of pages) {
      const source = readFileSync(path, 'utf8');
      if (!source.includes('<Base')) continue;
      expect(source, relative(repositoryRoot, path)).toMatch(/<Base\b[^>]*\spath=\{/u);
    }
    const root = readFileSync(join(sourceRoot, 'pages', 'index.astro'), 'utf8');
    expect(root).not.toContain('Base');
  });

  it('declares the real 480x360 hqdefault thumbnail size', () => {
    for (const name of ['Card.astro', 'VideoFacade.astro']) {
      const source = readFileSync(join(sourceRoot, 'components', name), 'utf8');
      const image = source.match(/<img\b[^>]*>/u)?.[0] ?? '';
      expect(image, name).toContain('width="480"');
      expect(image, name).toContain('height="360"');
    }
  });

  it('contains no external font host or insecure URL', () => {
    const text = layoutFiles.map((path) => readFileSync(path, 'utf8')).join('\n');
    expect(text).not.toMatch(/fonts\.(?:googleapis|gstatic)\.com/iu);
    expect(text).not.toMatch(/http:\/\//iu);
  });
});
