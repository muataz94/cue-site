import { describe, expect, it, vi } from 'vitest';
import { embedSrc, initVideoFacades } from '../src/scripts/video-facade';

function setup(id: string) {
  let click: ((event: Record<string, unknown>) => void) | undefined;
  const frame = {
    attributes: new Map<string, string>(),
    setAttribute(name: string, value: string) { this.attributes.set(name, value); },
    focus: vi.fn(),
  };
  const facade = {
    dataset: { videoId: id, frameTitle: 'YouTube video player' },
    addEventListener: (_type: string, handler: typeof click) => { click = handler; },
    replaceWith: vi.fn(),
  };
  const document = { createElement: vi.fn(() => frame) };
  const root = { querySelectorAll: () => [facade] };
  initVideoFacades(root as never, document as never);
  return { click: (overrides = {}) => {
    const event = { button: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: vi.fn(), ...overrides };
    click?.(event);
    return event;
  }, facade, frame, document };
}

describe('video facade', () => {
  it('builds embed URLs only for exact YouTube IDs', () => {
    expect(embedSrc('sample00001')).toBe('https://www.youtube-nocookie.com/embed/sample00001?autoplay=1');
    expect(embedSrc('abc_DEF-123')).toBe('https://www.youtube-nocookie.com/embed/abc_DEF-123?autoplay=1');
    expect(embedSrc('short00001')).toBeNull();
    expect(embedSrc('sample000012')).toBeNull();
    expect(embedSrc('-sample00001')).toBeNull();
    expect(embedSrc('sample00001\n')).toBeNull();
    expect(embedSrc('x" onload="a')).toBeNull();
  });

  it('replaces a valid plain-click facade with one strictly attributed focused iframe', () => {
    const state = setup('sample00001');
    const event = state.click();
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(state.document.createElement).toHaveBeenCalledWith('iframe');
    expect(Object.fromEntries(state.frame.attributes)).toEqual({
      src: 'https://www.youtube-nocookie.com/embed/sample00001?autoplay=1',
      title: 'YouTube video player',
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
      allowfullscreen: '',
      referrerpolicy: 'strict-origin-when-cross-origin',
      class: 'video-frame',
    });
    expect(state.facade.replaceWith).toHaveBeenCalledWith(state.frame);
    expect(state.frame.focus).toHaveBeenCalledOnce();
  });

  it.each(['x" onload="a', 'tenchars10', 'sample000012'])('leaves invalid ID %s as a normal link', (id) => {
    const state = setup(id);
    const event = state.click();
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(state.document.createElement).not.toHaveBeenCalled();
  });

  it.each([
    { ctrlKey: true },
    { metaKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ])('preserves modified navigation for $ctrlKey$metaKey$shiftKey$altKey$button', (modifier) => {
    const state = setup('sample00001');
    const event = state.click(modifier);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(state.document.createElement).not.toHaveBeenCalled();
  });
});
