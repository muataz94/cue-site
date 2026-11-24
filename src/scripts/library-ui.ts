import type { Category, Item } from '../lib/types';
import { CATEGORY_ORDER, filterAndSort } from './library';

const categories = new Set<string>(CATEGORY_ORDER);

function itemFromCard(card: HTMLElement): Item | null {
  const { id, category, views, published } = card.dataset;
  if (!id || !category || !categories.has(category) || !views || !/^\d+$/u.test(views) || !published) return null;
  if (Number.isNaN(Date.parse(published))) return null;
  return {
    id,
    title: '',
    prompt: '',
    model: null,
    category: category as Category,
    views: Number(views),
    publishedAt: published,
    url: '',
    thumb: '',
    hidden: false,
  };
}

export function initLibraryUi(root: ParentNode = document): void {
  const cards = Array.from(root.querySelectorAll<HTMLElement>('.card'));
  if (cards.length === 0) return;

  const records = cards.flatMap((card) => {
    const item = itemFromCard(card);
    if (item === null) {
      card.hidden = true;
      return [];
    }
    return [{ card, item }];
  });
  if (records.length === 0) return;

  const controls = root.querySelector<HTMLElement>('.library-controls');
  const count = root.querySelector<HTMLElement>('[data-library-count]');
  const select = root.querySelector<HTMLSelectElement>('[data-library-sort]');
  const grid = root.querySelector<HTMLElement>('[data-card-grid]');
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('.chip'));
  if (controls === null || count === null || select === null || grid === null) return;

  let category: Category | 'all' = 'all';

  const apply = () => {
    const sort = select.value === 'views' ? 'views' : 'latest';
    const sorted = filterAndSort(records.map(({ item }) => item), { category, sort });
    const cardForItem = new Map(records.map(({ card, item }) => [item, card]));
    records.forEach(({ card }) => { card.hidden = true; });
    sorted.forEach((item) => {
      const card = cardForItem.get(item);
      if (card === undefined) return;
      card.hidden = false;
      grid.append(card);
    });
    count.textContent = String(sorted.length);
  };

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const value = chip.dataset.category;
      if (value !== 'all' && (value === undefined || !categories.has(value))) return;
      category = value as Category | 'all';
      chips.forEach((candidate) => candidate.setAttribute('aria-pressed', String(candidate === chip)));
      apply();
    });
  });
  select.addEventListener('change', apply);
  controls.hidden = false;
  apply();
}

if (typeof document !== 'undefined') initLibraryUi();
