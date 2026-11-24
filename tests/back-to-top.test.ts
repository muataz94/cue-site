import { afterEach, describe, expect, it, vi } from 'vitest';

// Runs src/scripts/back-to-top.ts against small fakes of `window` and `document`,
// so the floating control is tested without a browser or jsdom.
type Listener = { type: string; handler: () => void; options: unknown };

async function load(options: { scrollY: number; innerHeight: number; withLink?: boolean }) {
  const link = { hidden: true };
  const listeners: Listener[] = [];
  const frames: (() => void)[] = [];
  const fakeWindow = {
    scrollY: options.scrollY,
    innerHeight: options.innerHeight,
    requestAnimationFrame: (callback: () => void) => {
      frames.push(callback);
      return frames.length;
    },
    addEventListener: (type: string, handler: () => void, listenerOptions: unknown) => {
      listeners.push({ type, handler, options: listenerOptions });
    },
  };
  const fakeDocument = {
    querySelector: (selector: string) =>
      selector === '.to-top' && options.withLink !== false ? link : null,
  };
  vi.resetModules();
  vi.stubGlobal('window', fakeWindow);
  vi.stubGlobal('document', fakeDocument);
  await import('../src/scripts/back-to-top');
  const runFrames = () => frames.splice(0).forEach((frame) => frame());
  return { link, listeners, frames, fakeWindow, runFrames };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('floating back-to-top control', () => {
  it('stays hidden at the top and up to exactly one viewport of scroll', async () => {
    expect((await load({ scrollY: 0, innerHeight: 600 })).link.hidden).toBe(true);
    expect((await load({ scrollY: 600, innerHeight: 600 })).link.hidden).toBe(true);
  });

  it('shows on load when the page is already scrolled past one viewport', async () => {
    expect((await load({ scrollY: 601, innerHeight: 600 })).link.hidden).toBe(false);
  });

  it('registers exactly one passive scroll and one passive resize listener', async () => {
    const { listeners } = await load({ scrollY: 0, innerHeight: 600 });
    expect(listeners).toEqual([
      expect.objectContaining({ type: 'scroll', options: { passive: true } }),
      expect.objectContaining({ type: 'resize', options: { passive: true } }),
    ]);
  });

  it('updates after a resize crosses the one-viewport threshold', async () => {
    const { link, listeners, fakeWindow, runFrames } = await load({ scrollY: 500, innerHeight: 600 });
    fakeWindow.innerHeight = 400;
    listeners.find(({ type }) => type === 'resize')?.handler();
    expect(link.hidden).toBe(true);
    runFrames();
    expect(link.hidden).toBe(false);
  });

  it('updates in an animation frame, once per frame, then hides again near the top', async () => {
    const { link, listeners, frames, fakeWindow, runFrames } = await load({
      scrollY: 0,
      innerHeight: 600,
    });
    const onScroll = listeners[0].handler;

    fakeWindow.scrollY = 1200;
    onScroll();
    onScroll();
    expect(frames).toHaveLength(1);
    expect(link.hidden).toBe(true);
    runFrames();
    expect(link.hidden).toBe(false);

    fakeWindow.scrollY = 100;
    onScroll();
    expect(frames).toHaveLength(1);
    runFrames();
    expect(link.hidden).toBe(true);
  });

  it('does nothing when the page has no control', async () => {
    const { listeners } = await load({ scrollY: 5000, innerHeight: 600, withLink: false });
    expect(listeners).toHaveLength(0);
  });
});
