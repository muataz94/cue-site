import { describe, expect, it } from 'vitest';
import { expectHtmlPolicy } from './helpers/html-policy';

describe('shared HTML media and link policy', () => {
  it.each([
    '<img src="/cue-mark-for-dark.svg" alt="">',
    '<img src="https://i.ytimg.com/vi/sample00001/hqdefault.jpg" alt="">',
    '<link rel="stylesheet" href="/_astro/index.css">',
    '<script type="module" src="/_astro/x.js"></script>',
    '<a href="https://www.youtube.com/watch?v=sample00001">x</a>',
    '<a href="/en/p/x-sample00001/">x</a>',
    '<a href="/ar/c/ugc/">x</a>',
  ])('accepts %s', (html) => {
    expect(() => expectHtmlPolicy(html)).not.toThrow();
  });

  it.each([
    '<img src="//evil.example/x.png" alt="">',
    '<img src="https://evil.example/x.png" alt="">',
    '<link rel="preconnect" href="//www.youtube-nocookie.com">',
    '<script src="//evil.example/x.js"></script>',
    '<a href="//evil.example/">x</a>',
    '<a href="https://evil.example/">x</a>',
    '<iframe src="https://www.youtube.com/embed/sample00001?autoplay=1"></iframe>',
    '<iframe srcdoc="x"></iframe>',
    '<video></video>',
    '<img srcset="/x.png 2x" src="/x.png" alt="">',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="//www.youtube.com/watch?v=sample00001">x</a>',
    '<a href="https://www.youtube.com/watch?v=sample00001&list=x">x</a>',
    '<iframe src="//www.youtube-nocookie.com/embed/sample00001?autoplay=1"></iframe>',
    '<img src="//i.ytimg.com/vi/sample00001/hqdefault.jpg" alt="">',
  ])('rejects %s', (html) => {
    expect(() => expectHtmlPolicy(html)).toThrow();
  });
});
