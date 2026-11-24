const invisibleCharacters =
  /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\uFEFF\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/gu;

export type TextCleanStats = { invisibleCharsRemoved: number };

export function cleanText(value: string, stats?: TextCleanStats): string {
  return value.replace(invisibleCharacters, () => {
    if (stats !== undefined) stats.invisibleCharsRemoved += 1;
    return '';
  });
}
