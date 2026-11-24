import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import Breadcrumbs from '../src/components/Breadcrumbs.astro';
import CategoryView from '../src/components/CategoryView.astro';
import PromptView from '../src/components/PromptView.astro';
import Base from '../src/layouts/Base.astro';
import PromptPage from '../src/pages/[lang]/p/[slug].astro';
import { t, type Lang } from '../src/i18n';
import { formatViews } from '../src/lib/format';
import { categoryPath, libraryPath, promptPath } from '../src/lib/paths';
import { presentCategories, promptRoutes, relatedItems } from '../src/lib/routes';
import { CHANNEL_URL } from '../src/lib/site';
import { siteUrl } from '../src/lib/site-url.mjs';
import { slugFor } from '../src/lib/slug';
import type { Category, Item } from '../src/lib/types';
import { filterAndSort } from '../src/scripts/library';
import fixture from './fixtures/items.sample.json';
import { expectHtmlPolicy } from './helpers/html-policy';

const items = fixture as Item[];
const visible = filterAndSort([...items], { category: 'all', sort: 'latest' });
const hidden = items.filter((item) => item.hidden);
const hiddenIds = hidden.map(({ id }) => id);
let container: Awaited<ReturnType<typeof AstroContainer.create>>;

beforeAll(async () => {
  container = await AstroContainer.create({ astroConfig: { site: siteUrl(process.env.SITE_URL), trailingSlash: 'always' } });
});

async function render(
  component: Parameters<typeof container.renderToString>[0],
  props: Record<string, unknown>,
  slots?: Record<string, string>,
) {
  const html = await container.renderToString(component, { props, slots });
  expectHtmlPolicy(html);
  return html;
}

function decode(text: string): string {
  return text
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&amp;', '&');
}

function preContent(html: string): string {
  const match = html.match(/<pre\b[^>]*\bid="prompt-full"[^>]*>([\s\S]*?)<\/pre>/u);
  expect(match).not.toBeNull();
  return decode(match?.[1] ?? '');
}

function extra(overrides: Partial<Item>): Item {
  const id = overrides.id ?? 'extra000001';
  return {
    ...visible[0],
    title: 'Extra item',
    url: `https://www.youtube.com/watch?v=${id}`,
    thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    hidden: false,
    ...overrides,
    id,
  };
}

const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>/gu)].map((match) => match[0]);

describe.each(['en', 'ar'] as const)('PromptView in %s', (lang: Lang) => {
  async function page(item: Item, related = relatedItems(item, items)) {
    return render(PromptView, { lang, item, related });
  }

  it.each(visible.map((item) => [item.id, item] as const))('renders %s safely with one ember copy button', async (_id, item) => {
    const html = await page(item);
    expect(html.match(/<h1\b/gu)).toHaveLength(1);
    expect(html).toMatch(/<h1\b(?=[^>]*class="[^"]*video-title[^"]*")(?=[^>]*dir="auto")[^>]*>/u);
    expect(html).not.toContain('<script>alert');
    expect(html).not.toMatch(/<b>x<\/b>/u);
    // Astro does not escape < inside attributes, so user text must never reach one.
    expect(html).not.toMatch(/="[^"]*</u);
    expect(html).toContain(`${t(lang, 'video.play')}: <span dir="auto">`);

    expect(html.match(/\bbtn-ember\b/gu)).toHaveLength(1);
    const button = html.match(/<button\b[^>]*\bbtn-ember\b[^>]*>/u)?.[0] ?? '';
    expect(button).toMatch(/^<button\b/u);
    expect(button).toContain('type="button"');
    expect(button).toMatch(/\shidden(?:\s|>|=)/u);
    expect(button).toContain('data-copy-target="prompt-full"');
    expect(button).toContain(`data-copied="${t(lang, 'prompt.copied')}"`);
    expect(button).toContain(`data-failed="${t(lang, 'prompt.copyFailed')}"`);

    const pre = html.match(/<pre\b[^>]*\bid="prompt-full"[^>]*>/u)?.[0] ?? '';
    expect(pre).toContain('lang="en"');
    expect(pre).toContain('dir="ltr"');
    expect(pre).toContain('class="u-ltr prompt-text prompt-full"');
    expect(preContent(html)).toBe(item.prompt);

    expect(html).toMatch(/<p class="copy-status" role="status" aria-live="polite"><\/p>/u);

    const modelRow = `<dt>${t(lang, 'prompt.model')}</dt>`;
    if (item.model === null) expect(html).not.toContain(modelRow);
    else expect(html).toContain(modelRow);
    expect(html).toContain(`<dt>${t(lang, 'prompt.category')}</dt>`);
    expect(html).toContain(`<dt>${t(lang, 'prompt.views')}</dt>`);
    expect(html).toContain(`<span dir="ltr">${formatViews(item.views, lang)}</span>`);
    expect(html).toContain(`href="${categoryPath(lang, item.category)}"`);

    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('youtube-nocookie');
    expect(html).not.toMatch(/<script\b/u);
    for (const id of hiddenIds) expect(html).not.toContain(id);
  });

  it('decodes the 600-character prompt with its line break and shows markup literally', async () => {
    const long = visible.find((item) => item.prompt.length === 600) as Item;
    expect(long.prompt).toContain('\n');
    expect(preContent(await page(long))).toBe(long.prompt);
    const markup = visible.find((item) => item.prompt.includes('<b>x</b>')) as Item;
    const html = await page(markup);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(preContent(html)).toBe(markup.prompt);
  });

  it('keeps a 5000-character prompt and a 300-character word exact', async () => {
    const huge = extra({ id: 'hugeprompt1', prompt: 'word & <tag> '.repeat(400).slice(0, 5000) });
    const word = extra({ id: 'longword001', prompt: `start ${'W'.repeat(300)} end` });
    expect(huge.prompt).toHaveLength(5000);
    expect(preContent(await page(huge, []))).toBe(huge.prompt);
    expect(preContent(await page(word, []))).toBe(word.prompt);
  });

  it('renders a breadcrumb whose last item is the current page without a link', async () => {
    const item = visible[0];
    const html = await page(item);
    const nav = html.match(/<nav\b[^>]*>[\s\S]*?<\/nav>/u)?.[0] ?? '';
    expect(nav).toContain(`aria-label="${t(lang, 'breadcrumb.label')}"`);
    expect(nav).toContain('<ol');
    const links = anchors(nav);
    expect(links).toHaveLength(2);
    expect(links[0]).toContain(`href="${libraryPath(lang)}"`);
    expect(links[1]).toContain(`href="${categoryPath(lang, item.category)}"`);
    const current = nav.match(/<li\b[^>]*>(?:(?!<\/li>)[\s\S])*aria-current="page"(?:(?!<\/li>)[\s\S])*<\/li>/u)?.[0] ?? '';
    expect(current).not.toBe('');
    expect(current).not.toContain('href=');
    expect(current).toContain('dir="auto"');
    expect(nav.match(/aria-current="page"/gu)).toHaveLength(1);
    expect(nav.match(/<span aria-hidden="true">\/<\/span>/gu)).toHaveLength(2);
  });

  it('links the facade and the quiet watch link to the watch URL in the same tab', async () => {
    const item = visible[0];
    const html = await page(item);
    const facade = anchors(html).find((tag) => tag.includes('class="video-facade"')) ?? '';
    expect(facade).toContain(`href="${item.url}"`);
    const watch = anchors(html).filter((tag) => tag.includes('btn-quiet'));
    expect(watch).toHaveLength(1);
    expect(watch[0]).toContain(`href="${item.url}"`);
    expect(watch[0]).not.toMatch(/\s(?:target|rel)=/u);
    expect(html).toContain(t(lang, 'prompt.watch'));
  });

  it('lists related cards linking to their prompt pages, and omits the section when empty', async () => {
    const item = visible.find((candidate) => relatedItems(candidate, items).length > 0) as Item;
    const related = relatedItems(item, items);
    const html = await page(item, related);
    expect(html).toContain(t(lang, 'prompt.related'));
    expect(html.match(/<li\b[^>]*class="card"/gu)).toHaveLength(related.length);
    for (const other of related) expect(html).toContain(`href="${promptPath(lang, slugFor(other))}"`);

    const alone = visible.find((candidate) => relatedItems(candidate, items).length === 0) as Item;
    const lonely = await page(alone, []);
    expect(lonely).not.toContain(t(lang, 'prompt.related'));
    expect(lonely).not.toContain('card-grid');
  });

  it('never renders a hidden or same-item related card even if the caller passes one', async () => {
    const item = visible[0];
    const html = await page(item, [...hidden, item]);
    for (const id of hiddenIds) expect(html).not.toContain(id);
    expect(html).not.toContain(t(lang, 'prompt.related'));
  });
});

describe.each(['en', 'ar'] as const)('CategoryView in %s', (lang: Lang) => {
  const categories = presentCategories(items);

  it.each(categories.map((category) => [category] as const))('renders the %s cards latest first with a category nav', async (category: Category) => {
    const html = await render(CategoryView, { lang, category, items, categories });
    const expected = visible.filter((item) => item.category === category).map(({ id }) => id);
    const cards = [...html.matchAll(/<li\b(?=[^>]*class="card")(?=[^>]*data-id="([^"]+)")[^>]*>/gu)].map((m) => m[1]);
    expect(cards).toEqual(expected);
    expect(html.match(/<h1\b/gu)).toHaveLength(1);
    expect(html).toContain(t(lang, `category.${category}`));
    expect(html).toContain(t(lang, 'categoryPage.intro'));
    expect(html).not.toContain('btn-ember');
    expect(html).not.toMatch(/<script\b/u);
    for (const id of hiddenIds) expect(html).not.toContain(id);

    const nav = html.match(/<nav\b[^>]*aria-label="[^"]*"[^>]*>[\s\S]*?<\/nav>/gu) ?? [];
    const categoryNav = nav.find((block) => block.includes(`aria-label="${t(lang, 'library.categories')}"`)) ?? '';
    const links = anchors(categoryNav);
    expect(links.map((tag) => tag.match(/href="([^"]+)"/u)?.[1])).toEqual(categories.map((c) => categoryPath(lang, c)));
    expect(categoryNav.match(/aria-current="page"/gu)).toHaveLength(1);
    expect(links.find((tag) => tag.includes('aria-current="page"'))).toContain(`href="${categoryPath(lang, category)}"`);

    const breadcrumb = nav.find((block) => block.includes(`aria-label="${t(lang, 'breadcrumb.label')}"`)) ?? '';
    expect(anchors(breadcrumb)).toHaveLength(1);
    expect(breadcrumb).toContain(`href="${libraryPath(lang)}"`);
    expect(breadcrumb).toContain('aria-current="page"');
  });

  it.each([
    ['empty input', []],
    ['only hidden input', hidden],
  ])('renders the empty state for %s', async (_label, input) => {
    const html = await render(CategoryView, { lang, category: 'asmr', items: input, categories: [] });
    expect(html).toContain(t(lang, 'library.empty'));
    expect(html).toContain(`href="${CHANNEL_URL}"`);
    expect(html).not.toMatch(/<li\b[^>]*class="card"/u);
    expect(html).not.toContain('btn-ember');
    for (const id of hiddenIds) expect(html).not.toContain(id);
  });
});

describe('Breadcrumbs', () => {
  it('marks only the last item as the current page and never links it', async () => {
    const html = await render(Breadcrumbs, {
      lang: 'en',
      items: [{ label: 'One', href: '/en/' }, { label: 'Two' }, { label: 'Three', href: '/en/c/ugc/' }],
    });
    expect(anchors(html)).toHaveLength(1);
    expect(anchors(html)[0]).toContain('href="/en/"');
    expect(html.match(/aria-current="page"/gu)).toHaveLength(1);
    expect(html).toMatch(/<span aria-current="page" dir="auto">Three<\/span>/u);
    expect(html).toMatch(/<span dir="auto">Two<\/span>/u);
  });
});

describe('Base head slot', () => {
  it('places named head slot content inside the document head', async () => {
    const html = await container.renderToString(Base, {
      props: { lang: 'en', title: 'T', description: 'D', path: '/en/' },
      slots: { head: '<meta name="x-slot-test" content="1">' },
    });
    const head = html.match(/<head>([\s\S]*?)<\/head>/u)?.[1] ?? '';
    expect(head).toContain('<meta name="x-slot-test" content="1">');
    expect(html.split('x-slot-test')).toHaveLength(2);
  });

  it('places the prompt page JSON-LD inside the document head, once', async () => {
    const route = promptRoutes(items)[0];
    const html = await container.renderToString(PromptPage, { params: route.params, props: route.props });
    const head = html.match(/<head>([\s\S]*?)<\/head>/u)?.[1] ?? '';
    expect(head.match(/<script type="application\/ld\+json">/gu)).toHaveLength(1);
    expect(html.match(/application\/ld\+json/gu)).toHaveLength(1);
  });

  it('refuses to render without a page path or without a configured site', async () => {
    await expect(container.renderToString(Base, { props: { lang: 'en', title: 'T', description: 'D' } })).rejects.toThrow();
    await expect(container.renderToString(Base, { props: { lang: 'en', title: 'T', description: 'D', path: '/' } })).rejects.toThrow();
    const siteless = await AstroContainer.create();
    await expect(siteless.renderToString(Base, { props: { lang: 'en', title: 'T', description: 'D', path: '/en/' } })).rejects.toThrow();
  });
});
