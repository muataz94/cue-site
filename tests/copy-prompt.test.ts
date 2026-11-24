import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../src/lib/types';
import fixture from './fixtures/items.sample.json';

// Runs src/scripts/copy-prompt.ts against small fakes of `document`, `navigator` and
// `getSelection`, with fake timers, so the copy button is tested without a browser.
const items = fixture as Item[];
const longPrompt = (items.find((item) => item.prompt.length === 600) as Item).prompt;
const markupPrompt = (items.find((item) => item.prompt.includes('<b>x</b>')) as Item).prompt;
const COPIED = 'Copied';
const FAILED = 'Copy did not work. Select the prompt text and copy it by hand.';

type Clipboard = { writeText: (text: string) => Promise<void> } | undefined;

async function load(options: { prompt?: string; clipboard?: Clipboard; withButton?: boolean; withTarget?: boolean } = {}) {
  const prompt = options.prompt ?? longPrompt;
  const preWrites: string[] = [];
  const pre = {
    get textContent() {
      return prompt;
    },
    set textContent(value: string) {
      preWrites.push(value);
    },
  };
  const status = { textContent: '' };
  const handlers: (() => Promise<void> | void)[] = [];
  const button = {
    hidden: true,
    dataset: { copyTarget: 'prompt-full', copied: COPIED, failed: FAILED } as Record<string, string | undefined>,
    parentElement: { querySelector: (selector: string) => (selector === '.copy-status' ? status : null) },
    addEventListener: (type: string, handler: () => Promise<void> | void) => {
      if (type === 'click') handlers.push(handler);
    },
  };
  const selection = { selectAllChildren: vi.fn() };
  vi.resetModules();
  vi.useFakeTimers();
  vi.stubGlobal('document', {
    querySelectorAll: () => (options.withButton === false ? [] : [button]),
    getElementById: (id: string) => (options.withTarget !== false && id === 'prompt-full' ? pre : null),
  });
  vi.stubGlobal('navigator', options.clipboard === undefined ? {} : { clipboard: options.clipboard });
  vi.stubGlobal('getSelection', () => selection);
  const module = await import('../src/scripts/copy-prompt');
  const click = async () => {
    await Promise.all(handlers.map((handler) => handler()));
  };
  return { module, button, status, pre, preWrites, selection, handlers, click };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('copyText', () => {
  it('writes the exact text and reports success', async () => {
    const { module } = await load();
    const writeText = vi.fn(async () => undefined);
    await expect(module.copyText(longPrompt, { writeText })).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith(longPrompt);
  });

  it('reports failure without throwing when the API is missing, rejects or throws', async () => {
    const { module } = await load();
    await expect(module.copyText('x', undefined)).resolves.toBe(false);
    await expect(module.copyText('x', { writeText: () => Promise.reject(new Error('denied')) })).resolves.toBe(false);
    await expect(module.copyText('x', { writeText: () => { throw new Error('sync'); } })).resolves.toBe(false);
  });
});

describe('copy button', () => {
  it('reveals the button and copies the exact 600-character prompt with its line break', async () => {
    const writeText = vi.fn(async () => undefined);
    const state = await load({ clipboard: { writeText } });
    expect(state.button.hidden).toBe(false);
    expect(state.handlers).toHaveLength(1);
    await state.click();
    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText).toHaveBeenCalledWith(longPrompt);
    expect(longPrompt).toHaveLength(600);
    expect(longPrompt).toContain('\n');
  });

  it('copies markup literally', async () => {
    const writeText = vi.fn(async () => undefined);
    const state = await load({ prompt: markupPrompt, clipboard: { writeText } });
    await state.click();
    expect(writeText).toHaveBeenCalledWith(markupPrompt);
    expect(markupPrompt).toContain('<b>x</b>');
  });

  it('shows Copied and the copied state, then clears both after 2000 ms', async () => {
    const state = await load({ clipboard: { writeText: async () => undefined } });
    await state.click();
    expect(state.status.textContent).toBe(COPIED);
    expect(state.button.dataset.state).toBe('copied');
    vi.advanceTimersByTime(1999);
    expect(state.status.textContent).toBe(COPIED);
    vi.advanceTimersByTime(1);
    expect(state.status.textContent).toBe('');
    expect(state.button.dataset.state).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps only one pending timer after two clicks, including overlapping ones', async () => {
    const state = await load({ clipboard: { writeText: async () => undefined } });
    await state.click();
    await state.click();
    expect(vi.getTimerCount()).toBe(1);
    await Promise.all([state.click(), state.click()]);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(2000);
    expect(state.status.textContent).toBe('');
  });

  it('drops the copied state when a later click fails', async () => {
    let fail = false;
    const state = await load({ clipboard: { writeText: () => (fail ? Promise.reject(new Error('denied')) : Promise.resolve()) } });
    await state.click();
    expect(state.button.dataset.state).toBe('copied');
    fail = true;
    await state.click();
    expect(state.status.textContent).toBe(FAILED);
    expect(state.button.dataset.state).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lets the latest click decide the result when an earlier write settles late', async () => {
    let rejectFirst: (error: Error) => void = () => undefined;
    let calls = 0;
    const writeText = () => {
      calls += 1;
      if (calls === 1) return new Promise<void>((_resolve, reject) => { rejectFirst = reject; });
      return Promise.resolve();
    };
    const state = await load({ clipboard: { writeText } });
    const first = state.click();
    await state.click();
    expect(state.status.textContent).toBe(COPIED);
    rejectFirst(new Error('late'));
    await first;
    expect(state.status.textContent).toBe(COPIED);
    expect(state.button.dataset.state).toBe('copied');
    expect(state.selection.selectAllChildren).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(2000);
    expect(state.status.textContent).toBe('');
  });

  it.each([
    ['a rejected write', { writeText: () => Promise.reject(new Error('denied')) }],
    ['a throwing write', { writeText: () => { throw new Error('sync'); } }],
    ['a missing clipboard', undefined],
  ] as const)('shows the failure text and selects the prompt for %s', async (_label, clipboard) => {
    const state = await load({ clipboard: clipboard as Clipboard });
    await expect(state.click()).resolves.toBeUndefined();
    expect(state.status.textContent).toBe(FAILED);
    expect(state.button.dataset.state).toBeUndefined();
    expect(state.selection.selectAllChildren).toHaveBeenCalledWith(state.pre);
    vi.advanceTimersByTime(5000);
    expect(state.status.textContent).toBe(FAILED);
  });

  it('never writes the prompt element', async () => {
    const ok = await load({ clipboard: { writeText: async () => undefined } });
    await ok.click();
    const failed = await load({ clipboard: undefined });
    await failed.click();
    expect(ok.preWrites).toEqual([]);
    expect(failed.preWrites).toEqual([]);
  });

  it('adds no listener without a button or without its target', async () => {
    expect((await load({ withButton: false })).handlers).toHaveLength(0);
    const noTarget = await load({ withTarget: false });
    expect(noTarget.handlers).toHaveLength(0);
    expect(noTarget.button.hidden).toBe(true);
  });

  it('uses no HTML writes, legacy copy, storage or network in its source', () => {
    const source = readFileSync(join(resolve(import.meta.dirname, '..'), 'src', 'scripts', 'copy-prompt.ts'), 'utf8');
    for (const banned of ['execCommand', 'createElement', 'innerHTML', 'localStorage', 'sessionStorage', 'fetch', 'XMLHttpRequest', 'location']) {
      expect(source, banned).not.toContain(banned);
    }
    expect(source).not.toMatch(/\.slice\(|\.trim\(|\.substring\(/u);
  });
});
