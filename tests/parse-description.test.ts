import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { parseDescription } from '../src/lib/parse-description';

describe('parseDescription', () => {
  it('parses the prompt, model, and category from a complete description', () => {
    expect(
      parseDescription('PROMPT:\nA red fox, macro.\nMODEL: Veo 3\n#wildlife #shorts'),
    ).toEqual({
      prompt: 'A red fox, macro.',
      model: 'Veo 3',
      category: 'wildlife',
    });
  });

  it('keeps inner newlines and trims outer prompt whitespace', () => {
    expect(parseDescription('PROMPT:   \n  First line\nSecond line  \n\nMODEL: Sora').prompt).toBe(
      'First line\nSecond line',
    );
  });

  it('returns a null prompt when PROMPT is absent', () => {
    expect(parseDescription('MODEL: Veo 3\n#wildlife')).toEqual({
      prompt: null,
      model: 'Veo 3',
      category: 'wildlife',
    });
  });

  it('maps unknown hashtags to other', () => {
    expect(parseDescription('PROMPT: Test\n#cinematic #shorts').category).toBe('other');
  });

  it('returns script-like prompt text verbatim', () => {
    expect(parseDescription('PROMPT: <script>alert(1)</script>').prompt).toBe(
      '<script>alert(1)</script>',
    );
  });

  it('normalizes CRLF and bare CR before parsing', () => {
    expect(parseDescription('PROMPT:\r\nLine one\rLine two\r\nMODEL: Veo 3')).toEqual({
      prompt: 'Line one\nLine two',
      model: 'Veo 3',
      category: 'other',
    });
  });

  it.each([
    ['', { prompt: null, model: null, category: 'other' as const }],
    ['   \n\t ', { prompt: null, model: null, category: 'other' as const }],
    ['PROMPT:', { prompt: null, model: null, category: 'other' as const }],
    ['PROMPT:   \nMODEL:   ', { prompt: null, model: null, category: 'other' as const }],
  ])('handles empty content %# without throwing', (description, expected) => {
    expect(() => parseDescription(description)).not.toThrow();
    expect(parseDescription(description)).toEqual(expected);
  });

  it('includes text after an inline PROMPT marker', () => {
    expect(parseDescription('  prompt: inline text').prompt).toBe('inline text');
  });

  it('matches category hashtags case-insensitively', () => {
    expect(parseDescription('PROMPT: Test\n#WILDLIFE').category).toBe('wildlife');
  });

  it('uses the first recognized hashtag in description order', () => {
    expect(parseDescription('#asmr #ugc\nPROMPT: Test').category).toBe('asmr');
  });

  it('ends a prompt before a hashtag-only line', () => {
    expect(parseDescription('PROMPT:\nLine one\nLine two\n  #ugc #shorts  \nMore').prompt).toBe(
      'Line one\nLine two',
    );
  });

  it('ends a prompt at a hashtag-only line separated by Unicode spaces', () => {
    expect(parseDescription('PROMPT:\nLine one\n\u00A0#ugc\u2003#shorts\u00A0\nMore').prompt).toBe(
      'Line one',
    );
  });

  it('still finds a model after a hashtag-only prompt terminator', () => {
    expect(parseDescription('PROMPT: Test\n#ugc\nMODEL: Veo 3').model).toBe('Veo 3');
  });

  it('does not end a prompt for a line that merely contains a hashtag', () => {
    expect(parseDescription('PROMPT:\nA scene with #wildlife in view\nFinal line').prompt).toBe(
      'A scene with #wildlife in view\nFinal line',
    );
  });

  it('uses the first MODEL line and treats an empty model as null', () => {
    expect(parseDescription('MODEL: First\nMODEL: Second\nPROMPT: Test').model).toBe('First');
    expect(parseDescription('MODEL:   \nMODEL: Second\nPROMPT: Test').model).toBeNull();
  });

  it('preserves a 4,000-character prompt exactly', () => {
    const prompt = 'x'.repeat(4_000);
    expect(parseDescription(`PROMPT: ${prompt}`).prompt).toBe(prompt);
  });

  it('preserves mixed Arabic and English text', () => {
    const prompt = '\u0644\u0642\u0637\u0629 \u0633\u064A\u0646\u0645\u0627\u0626\u064A\u0629 \u0644\u0645\u062F\u064A\u0646\u0629 \u0628\u063A\u062F\u0627\u062F at golden hour \u{1F307}';
    expect(parseDescription(`PROMPT: ${prompt}`).prompt).toBe(prompt);
  });

  it.each([
    ['C0 control', '\u0007'],
    ['bidi override', '\u202E'],
    ['bidi isolate', '\u2066'],
    ['zero-width space', '\u200B'],
    ['byte-order mark', '\uFEFF'],
    ['Unicode tag', '\u{E0041}'],
  ])('removes %s from stored text', (_label, invisible) => {
    expect(parseDescription(`PROMPT: before${invisible}after\nMODEL: V${invisible}eo`).prompt).toBe(
      'beforeafter',
    );
    expect(parseDescription(`PROMPT: Test\nMODEL: V${invisible}eo`).model).toBe('Veo');
  });

  it('removes C1 control characters', () => {
    expect(parseDescription('PROMPT: before\u0085\u009Fafter').prompt).toBe('beforeafter');
  });

  it('parses PROMPT and MODEL lines that contain U+2028 or U+2029', () => {
    expect(parseDescription('PROMPT: one\u2028two\nMODEL: Veo\u20293')).toEqual({
      prompt: 'one\u2028two',
      model: 'Veo\u20293',
      category: 'other',
    });
  });

  it('keeps zero-width joiner and right-to-left mark', () => {
    const prompt = 'before\u200Dmiddle\u200Fafter';
    expect(parseDescription(`PROMPT: ${prompt}`).prompt).toBe(prompt);
  });

  it('accepts productshot as an alias for product', () => {
    expect(parseDescription('PROMPT: Test\n#productshot').category).toBe('product');
  });

  it('recognizes every supported primary category tag', () => {
    const categories = ['ugc', 'product', 'portrait', 'asmr', 'wildlife'] as const;
    for (const category of categories) {
      expect(parseDescription(`PROMPT: Test\n#${category}`).category).toBe(category);
    }
  });

  it('parses a 200 KB description in under 100 ms', () => {
    const description = `PROMPT: ${'a'.repeat(200 * 1024)}`;
    const startedAt = performance.now();
    const result = parseDescription(description);
    const elapsed = performance.now() - startedAt;

    expect(result.prompt).toHaveLength(200 * 1024);
    expect(elapsed).toBeLessThan(100);
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf', 'isPrototypeOf'])(
    'maps the Object.prototype name #%s to other',
    (name) => {
      expect(parseDescription(`PROMPT: Test\n#${name}`).category).toBe('other');
    },
  );

  it('skips inherited names and uses the first known hashtag', () => {
    expect(
      parseDescription('PROMPT: Test\n#constructor #__proto__ #toString #hasOwnProperty #portrait')
        .category,
    ).toBe('portrait');
  });

  it('still maps known hashtags after inherited names are ignored', () => {
    expect(parseDescription('#toString #productshot').category).toBe('product');
    expect(parseDescription('#ugc #constructor').category).toBe('ugc');
    expect(parseDescription('#CONSTRUCTOR #Wildlife').category).toBe('wildlife');
  });
});
