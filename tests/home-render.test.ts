import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { beforeAll, describe, expect, it } from 'vitest';
import Card from '../src/components/Card.astro';
import Faq from '../src/components/Faq.astro';
import Hero from '../src/components/Hero.astro';
import Library from '../src/components/Library.astro';
import { t, type Lang } from '../src/i18n';
import { promptPath } from '../src/lib/paths';
import { slugFor } from '../src/lib/slug';
import { CHANNEL_URL } from '../src/lib/site';
import type { Item } from '../src/lib/types';
import { CATEGORY_ORDER, filterAndSort } from '../src/scripts/library';
import fixture from './fixtures/items.sample.json';
import { expectHtmlPolicy } from './helpers/html-policy';

const items = fixture as Item[];
const visible = filterAndSort(items, { category: 'all', sort: 'latest' });
const expectedLatest = [
  'sample00002',
  'sample00003',
  'sample00007',
  'sample00004',
  'sample00001',
  'sample00005',
  'sample00006',
  'sample00008',
];
let container: Awaited<ReturnType<typeof AstroContainer.create>>;

beforeAll(async () => {
  container = await AstroContainer.create();
});

async function render(component: Parameters<typeof container.renderToString>[0], props: Record<string, unknown>) {
  const html = await container.renderToString(component, { props });
  expectHtmlPolicy(html);
  return html;
}

describe.each(['en', 'ar'] as const)('home components in %s', (lang: Lang) => {
  it('renders only visible cards in deterministic latest order with safe links and titles', async () => {
    const html = await render(Library, { lang, items });
    const cards = [...html.matchAll(/<li\b(?=[^>]*class="[^"]*\bcard\b)(?=[^>]*data-id="([^"]+)")[^>]*>/giu)];
    expect(cards.map((match) => match[1])).toEqual(expectedLatest);
    expect(cards).toHaveLength(visible.length);
    expect(html).not.toContain('hiddn000001');
    expect(html).not.toContain('hiddn000002');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;q&quot;');
    expect(html).not.toContain('<script>alert');
    expect(html).toMatch(/<h3\b(?=[^>]*class="[^"]*video-title[^"]*")(?=[^>]*dir="auto")[^>]*>/iu);
    expect(html.match(/referrerpolicy="no-referrer"/gu)).toHaveLength(visible.length);
    for (const item of visible) expect(html).toContain(`href="${promptPath(lang, slugFor(item))}"`);
    expect(html).toMatch(/class="[^"]*library-controls[^"]*"[^>]*\shidden(?:\s|>|=)/iu);
    expect(html).not.toContain('btn-ember');
  });

  it('renders All followed by only present categories in the canonical order', async () => {
    const html = await render(Library, { lang, items });
    const chips = [...html.matchAll(/<button\b[^>]*class="[^"]*\bchip\b[^"]*"[^>]*>(.*?)<\/button>/gisu)]
      .map((match) => match[1].replace(/<[^>]+>/gu, '').trim());
    const present = CATEGORY_ORDER.filter((category) => visible.some((item) => item.category === category));
    expect(chips).toEqual([t(lang, 'category.all'), ...present.map((category) => t(lang, `category.${category}`))]);
  });

  it.each([
    ['empty input', []],
    ['only hidden input', items.filter(({ hidden }) => hidden)],
  ])('renders a linked empty state for %s', async (_label, input) => {
    const html = await render(Library, { lang, items: input });
    expect(html).toContain(t(lang, 'library.empty'));
    expect(html).toContain(`href="${CHANNEL_URL}"`);
    expect(html).not.toContain('class="chip"');
    expect(html).not.toMatch(/<li\b[^>]*class="[^"]*\bcard\b/iu);
  });

  it('renders a three-panel click-to-load hero demo with one ember action', async () => {
    const demoItems = [items[0], items[1], items[2]];
    const html = await render(Hero, { lang, demo: demoItems });
    expect(html.match(/\bbtn-ember\b/gu)).toHaveLength(1);
    expect(html).toContain('href="#library"');
    expect(html.match(/class="[^"]*demo-panel\b[^"]*"/gu)).toHaveLength(3);
    expect(html.match(/class="[^"]*demo-panel\b[^"]*"[^>]*\shidden(?:\s|>|=)/gu)).toHaveLength(2);
    expect(html).toMatch(/class="[^"]*hero-demo[^"]*"[^>]*role="region"[^>]*aria-labelledby="demo-label"/iu);
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('youtube-nocookie');
    for (const item of demoItems) {
      expect(html).toContain(`href="${item.url}"`);
      expect(html).toContain(`data-video-id="${item.id}"`);
      expect(html).toContain(`data-frame-title="${t(lang, 'video.frameTitle')}"`);
      expect(html).toContain(`href="${promptPath(lang, slugFor(item))}"`);
    }
    expect(html.match(/<pre\b(?=[^>]*lang="en")(?=[^>]*dir="ltr")[^>]*>/gu)).toHaveLength(6);
    expect(html.match(/class="[^"]*demo-ghost[^"]*"/gu)).toHaveLength(3);
    expect(html.match(/class="[^"]*demo-live[^"]*"/gu)).toHaveLength(3);
    expect(html.match(/referrerpolicy="no-referrer"/gu)).toHaveLength(3);
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
  });

  it('gives screen readers each full prompt as English left-to-right text', async () => {
    const demoItems = [items[0], items[1], items[2]];
    const html = await render(Hero, { lang, demo: demoItems });
    const copies = [...html.matchAll(/<p\b([^>]*)\bclass="sr-only"([^>]*)>([^<]*)<\/p>/gu)];
    expect(copies).toHaveLength(3);
    for (const [, before, after] of copies) {
      expect(`${before} ${after}`).toMatch(/\blang="en"/u);
      expect(`${before} ${after}`).toMatch(/\bdir="ltr"/u);
    }
    const decode = (text: string) => text
      .replace(/&#(\d+);/gu, (_m, code: string) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/giu, (_m, code: string) => String.fromCodePoint(parseInt(code, 16)))
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
    expect(copies.map((match) => decode(match[3])).sort()).toEqual(demoItems.map((item) => item.prompt).sort());
  });

  it('shows at most the three newest visible items in the hero, never a hidden one', async () => {
    const html = await render(Hero, { lang, demo: [...items].reverse() });
    expect(html.match(/class="[^"]*demo-panel\b[^"]*"/gu)).toHaveLength(3);
    for (const id of expectedLatest.slice(0, 3)) expect(html).toContain(`data-video-id="${id}"`);
    expect(html).not.toContain('hiddn000001');
    expect(html).not.toContain('hiddn000002');
  });

  it('lazy-loads every thumbnail', async () => {
    const library = await render(Library, { lang, items });
    const hero = await render(Hero, { lang, demo: [items[0], items[1], items[2]] });
    for (const [html, count] of [[library, visible.length], [hero, 3]] as const) {
      const images = [...html.matchAll(/<img\b[^>]*>/gu)].map((match) => match[0]);
      expect(images).toHaveLength(count);
      for (const image of images) {
        expect(image).toContain('loading="lazy"');
        expect(image).toContain('decoding="async"');
      }
    }
  });

  it('keeps the video facade a same-tab link to the watch URL', async () => {
    const html = await render(Hero, { lang, demo: [items[0], items[1]] });
    const facades = [...html.matchAll(/<a\b[^>]*class="video-facade"[^>]*>/gu)].map((match) => match[0]);
    expect(facades).toHaveLength(2);
    for (const facade of facades) {
      expect(facade).not.toMatch(/\starget=/u);
      expect(facade).toMatch(/\shref="https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}"/u);
    }
  });

  it('names each picker button by its title as escaped text, never inside an attribute', async () => {
    const demoItems = [items[0], items[1], items[2]];
    expect(demoItems.some((item) => item.title.includes('<script>'))).toBe(true);
    const html = await render(Hero, { lang, demo: demoItems });
    // Astro does not escape < inside attributes, so user text must never reach one.
    expect(html).not.toMatch(/="[^"]*</u);
    const buttons = [...html.matchAll(/<button\b[^>]*data-demo-index="(\d)"[^>]*>([\s\S]*?)<\/button>/gu)];
    expect(buttons).toHaveLength(3);
    const shown = filterAndSort(demoItems, { category: 'all', sort: 'latest' });
    for (const [tag, index, body] of buttons) {
      expect(tag).not.toMatch(/\saria-label=/u);
      expect(body).toContain(`<span aria-hidden="true">${Number(index) + 1}</span>`);
      const name = body.match(/<span class="sr-only" dir="auto">([^<]*)<\/span>/u)?.[1] ?? '';
      const decoded = name.replace(/&#(\d+);/gu, (_m, code: string) => String.fromCodePoint(Number(code)))
        .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&');
      expect(decoded).toBe(shown[Number(index)].title);
    }
  });

  it('keeps the hero CTA but omits an empty demo and a one-item picker', async () => {
    const empty = await render(Hero, { lang, demo: [] });
    const one = await render(Hero, { lang, demo: [items[0]] });
    expect(empty).toContain('href="#library"');
    expect(empty).not.toContain('hero-demo');
    expect(one).toContain('hero-demo');
    expect(one).not.toContain('demo-picker');
  });

  it('renders three native FAQ disclosures without scripts or tool names', async () => {
    const html = await render(Faq, { lang });
    expect(html.match(/<details\b/gu)).toHaveLength(3);
    expect(html).not.toContain('<script');
    expect(html).not.toMatch(/\b(?:ChatGPT|Claude|Gemini|Midjourney|Sora|Runway)\b/iu);
  });
});

it('renders a standalone card through the same HTML policy', async () => {
  const html = await render(Card, { lang: 'en', item: visible[0] });
  expect(html).toContain(`data-id="${visible[0].id}"`);
});
