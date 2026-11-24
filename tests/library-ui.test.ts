import { describe, expect, it, vi } from 'vitest';
import { initLibraryUi } from '../src/scripts/library-ui';

type Handler = () => void;

function element(dataset: Record<string, string> = {}) {
  const listeners = new Map<string, Handler>();
  const attributes = new Map<string, string>();
  return {
    dataset,
    hidden: false,
    textContent: '',
    listeners,
    addEventListener: vi.fn((type: string, handler: Handler) => listeners.set(type, handler)),
    setAttribute: vi.fn((name: string, value: string) => attributes.set(name, value)),
    getAttribute: (name: string) => attributes.get(name) ?? null,
  };
}

function setup(cardData: Record<string, string>[]) {
  const cards = cardData.map((data) => element(data));
  const all = element({ category: 'all' });
  const product = element({ category: 'product' });
  const controls = element();
  controls.hidden = true;
  const count = element();
  const select = element();
  const appended: typeof cards = [];
  const grid = { append: vi.fn((card: (typeof cards)[number]) => appended.push(card)) };
  const root = {
    querySelectorAll: (selector: string) => selector === '.card' ? cards : selector === '.chip' ? [all, product] : [],
    querySelector: (selector: string) => ({
      '.library-controls': controls,
      '[data-library-count]': count,
      '[data-library-sort]': select,
      '[data-card-grid]': grid,
    })[selector as '.library-controls'] ?? null,
  };
  return { root, cards, all, product, controls, count, select, appended, grid };
}

const valid = [
  { id: 'a', category: 'product', views: '20', published: '2026-01-01T00:00:00Z' },
  { id: 'b', category: 'ugc', views: '100', published: '2026-01-02T00:00:00Z' },
  { id: 'c', category: 'product', views: '5', published: '2026-01-03T00:00:00Z' },
];

describe('library UI', () => {
  it('shows controls, filters with one pressed chip, and updates the count', () => {
    const state = setup(valid);
    initLibraryUi(state.root as never);
    expect(state.controls.hidden).toBe(false);
    state.product.listeners.get('click')?.();
    expect(state.product.setAttribute).toHaveBeenLastCalledWith('aria-pressed', 'true');
    expect(state.all.setAttribute).toHaveBeenLastCalledWith('aria-pressed', 'false');
    expect(state.cards.map(({ hidden }) => hidden)).toEqual([false, true, false]);
    expect(state.count.textContent).toBe('2');
  });

  it('sorts views by moving existing cards and never creates nodes', () => {
    const state = setup(valid);
    const createElement = vi.fn(() => { throw new Error('must not create'); });
    vi.stubGlobal('document', { createElement });
    initLibraryUi(state.root as never);
    state.appended.length = 0;
    state.select.textContent = 'views';
    (state.select as typeof state.select & { value: string }).value = 'views';
    state.select.listeners.get('change')?.();
    expect(state.appended.map(({ dataset }) => dataset.id)).toEqual(['b', 'a', 'c']);
    expect(createElement).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('skips malformed category and non-digit view records', () => {
    const state = setup([
      ...valid,
      { id: 'bad-category', category: 'nope', views: '8', published: '2026-01-04T00:00:00Z' },
      { id: 'bad-views', category: 'ugc', views: '12e3', published: '2026-01-05T00:00:00Z' },
      { id: 'bad-date', category: 'ugc', views: '8', published: 'not a date' },
    ]);
    initLibraryUi(state.root as never);
    expect(state.count.textContent).toBe('3');
    expect(state.cards.slice(3).map(({ hidden }) => hidden)).toEqual([true, true, true]);
    expect(state.appended.map(({ dataset }) => dataset.id)).not.toContain('bad-date');
    expect(state.appended.map(({ dataset }) => dataset.id)).not.toContain('bad-category');
    expect(state.appended.map(({ dataset }) => dataset.id)).not.toContain('bad-views');
  });

  it('does not reveal controls or add listeners when there are no cards', () => {
    const state = setup([]);
    initLibraryUi(state.root as never);
    expect(state.controls.hidden).toBe(true);
    expect(state.all.addEventListener).not.toHaveBeenCalled();
    expect(state.select.addEventListener).not.toHaveBeenCalled();
  });
});
