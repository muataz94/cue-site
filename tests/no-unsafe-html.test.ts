import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const forbiddenPatterns = [
  'set:html',
  'innerHTML',
  'outerHTML',
  'insertAdjacentHTML',
  'document.write',
  'eval(',
  'new Function',
];

const sourceExtensions = new Set(['.astro', '.js', '.jsx', '.mjs', '.ts', '.tsx']);

function listSourceFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];

  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return listSourceFiles(path);
    return sourceExtensions.has(extname(entry.name)) ? [path] : [];
  });
}

// The one exception (Task 8): the prompt page writes its JSON-LD data block with
// set:html, exactly once, and only the value returned by videoJsonLd(), which escapes
// <, >, &, U+2028 and U+2029. Nothing else in that file may use set:html.
const jsonLdFile = 'src/pages/[lang]/p/[slug].astro';
const jsonLdElement = '<script type="application/ld+json" slot="head" set:html={jsonLd} />';
const jsonLdBinding = 'const jsonLd = videoJsonLd(item, ';

function isJsonLdException(path: string, source: string): boolean {
  return (
    path === jsonLdFile &&
    source.split('set:html').length === 2 &&
    source.split(jsonLdElement).length === 2 &&
    source.split(jsonLdBinding).length === 2 &&
    source.split('jsonLd').length === 3 &&
    source.includes("import { videoJsonLd } from '../../../lib/jsonld';")
  );
}

export function unsafeHtmlViolations(files: readonly { path: string; source: string }[]): string[] {
  return files.flatMap(({ path, source }) =>
    forbiddenPatterns
      .filter((pattern) => source.includes(pattern))
      .filter((pattern) => !(pattern === 'set:html' && isJsonLdException(path, source)))
      .map((pattern) => `${path}: ${pattern}`),
  );
}

describe('untrusted text rendering guard', () => {
  it('contains no unsafe HTML or code execution APIs in source files', () => {
    const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
    const files = [
      ...listSourceFiles(join(repositoryRoot, 'src')),
      ...listSourceFiles(join(repositoryRoot, 'scripts')),
      ...listSourceFiles(join(repositoryRoot, 'worker', 'src')),
    ].map((file) => ({ path: relative(repositoryRoot, file).replaceAll('\\', '/'), source: readFileSync(file, 'utf8') }));
    expect(files.length).toBeGreaterThan(10);

    expect(unsafeHtmlViolations(files)).toEqual([]);
  });

  it('allows set:html only for the single JSON-LD block on the prompt page', () => {
    const page = [
      '---',
      "import { videoJsonLd } from '../../../lib/jsonld';",
      'const jsonLd = videoJsonLd(item, pageUrl);',
      '---',
      jsonLdElement,
    ].join('\n');
    expect(unsafeHtmlViolations([{ path: jsonLdFile, source: page }])).toEqual([]);
    const rejected = [
      { path: 'src/components/PromptView.astro', source: page },
      { path: jsonLdFile, source: page.replace('{jsonLd}', '{item.prompt}') },
      { path: jsonLdFile, source: `${page}\n<div set:html={item.title} />` },
      { path: jsonLdFile, source: `${page}\n${jsonLdElement}` },
      { path: jsonLdFile, source: page.replace('videoJsonLd(item, pageUrl)', 'item.prompt') },
      { path: jsonLdFile, source: `${page}\n{(() => { jsonLd = item.prompt; })()}` },
      { path: jsonLdFile, source: page.replace("'../../../lib/jsonld'", "'./evil'") },
      { path: jsonLdFile, source: `${page}\n<p>{innerHTML}</p>` },
    ];
    for (const file of rejected) expect(unsafeHtmlViolations([file]).length, file.source).toBeGreaterThan(0);
  });
});

describe('CP UI guard (13o, B49)', () => {
  it('finds no unsafe HTML, storage, messaging or plain-http URL in any worker/cp-ui file', () => {
    const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
    const walk = (directory: string): string[] => readdirSync(directory, { withFileTypes: true })
      .flatMap((entry) => entry.isDirectory() ? walk(join(directory, entry.name)) : [join(directory, entry.name)]);
    const files = walk(join(repositoryRoot, 'worker', 'cp-ui'))
      .map((file) => ({ path: relative(repositoryRoot, file).replaceAll('\\', '/'), source: readFileSync(file, 'utf8') }));
    expect(files.length).toBeGreaterThan(5);
    expect(unsafeHtmlViolations(files)).toEqual([]);
    for (const { path, source } of files) {
      const checked = path === 'worker/cp-ui/lib/dom.js' ? source.replace('http://www.w3.org/2000/svg', '') : source;
      for (const word of ['DOMParser', 'srcdoc', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'serviceWorker', 'postMessage', 'http://']) {
        expect(checked.includes(word), `${path}: ${word}`).toBe(false);
      }
    }
  });
});
