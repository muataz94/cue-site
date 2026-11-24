import { describe, expect, it, vi } from 'vitest';
import { initHeroDemo } from '../src/scripts/hero-demo';
import fixture from './fixtures/items.sample.json';

type Callback = () => void;

function setup(reduced: boolean, prompts = [fixture[3].prompt, fixture[2].prompt]) {
  const timers = new Map<number, Callback>();
  const delays: number[] = [];
  const cleared: number[] = [];
  let nextId = 1;
  const queries: string[] = [];
  const runtime = {
    matchMedia: (query: string) => {
      queries.push(query);
      return { matches: reduced };
    },
    setTimeout: (callback: Callback, delay: number) => {
      const id = nextId++;
      timers.set(id, callback);
      delays.push(delay);
      return id;
    },
    clearTimeout: (id: number) => {
      cleared.push(id);
      timers.delete(id);
    },
  };
  const panels = prompts.map((prompt, index) => {
    const live = { textContent: prompt };
    return { hidden: index !== 0, querySelector: (selector: string) => selector === '.demo-live' ? live : null, live };
  });
  const buttons = prompts.map((_prompt, index) => {
    const listeners = new Map<string, Callback>();
    return {
      dataset: { demoIndex: String(index) },
      attrs: new Map<string, string>(),
      addEventListener: (_type: string, handler: Callback) => listeners.set('click', handler),
      setAttribute(name: string, value: string) { this.attrs.set(name, value); },
      click: () => listeners.get('click')?.(),
    };
  });
  const picker = { hidden: true };
  const demo = {
    querySelectorAll: (selector: string) => selector === '[data-demo-panel]' ? panels : buttons,
    querySelector: (selector: string) => selector === '.demo-picker' ? picker : null,
  };
  const root = { querySelectorAll: () => [demo] };
  const runNext = () => {
    const first = timers.entries().next().value as [number, Callback] | undefined;
    if (!first) return false;
    timers.delete(first[0]);
    first[1]();
    return true;
  };
  return { root, runtime, panels, buttons, timers, delays, cleared, runNext, prompts, queries, picker };
}

describe('hero prompt demo', () => {
  it('shows full text immediately and creates no timer for reduced motion', () => {
    const state = setup(true);
    initHeroDemo(state.root as never, state.runtime as never);
    expect(state.timers.size).toBe(0);
    expect(state.panels[0].live.textContent).toBe(state.prompts[0]);
    expect(state.queries).toEqual(['(prefers-reduced-motion: reduce)']);
  });

  it('reveals the picker only from the script', () => {
    const state = setup(false);
    expect(state.picker.hidden).toBe(true);
    initHeroDemo(state.root as never, state.runtime as never);
    expect(state.picker.hidden).toBe(false);
  });

  it('types every character exactly on 100 ms ticks in no more than 20 steps', () => {
    const state = setup(false);
    initHeroDemo(state.root as never, state.runtime as never);
    let ticks = 0;
    while (state.runNext()) ticks += 1;
    expect(ticks).toBeLessThanOrEqual(20);
    expect(state.delays.every((delay) => delay === 100)).toBe(true);
    expect(state.panels[0].live.textContent).toBe(state.prompts[0]);
    expect(state.panels[0].live.textContent).toHaveLength(600);
    expect(state.panels[0].live.textContent).toContain('\n');
  });

  it('switches panels and pressed state, cancelling an in-flight run', () => {
    const state = setup(false);
    initHeroDemo(state.root as never, state.runtime as never);
    const firstTimer = [...state.timers.keys()][0];
    state.buttons[1].click();
    expect(state.panels.map(({ hidden }) => hidden)).toEqual([true, false]);
    expect(state.buttons[0].attrs.get('aria-pressed')).toBe('false');
    expect(state.buttons[1].attrs.get('aria-pressed')).toBe('true');
    expect(state.cleared).toContain(firstTimer);
  });

  it('does not create a timer when no demo exists', () => {
    const state = setup(false, []);
    initHeroDemo(state.root as never, state.runtime as never);
    expect(state.timers.size).toBe(0);
  });
});
