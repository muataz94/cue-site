export type RedirectRule = { from: string; to: string; code: number };

export function parseRedirectsFile(text: string): RedirectRule[] {
  const rules: RedirectRule[] = [];
  for (const rawLine of text.replace(/\r\n?/gu, '\n').split('\n')) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    const parts = line.split(/\s+/gu);
    if (parts.length < 2 || parts.length > 3) throw new Error('invalid redirect rule');
    const [from, to, rawCode = '302'] = parts;
    if (from === undefined || to === undefined || !/^\d{3}$/u.test(rawCode)) {
      throw new Error('invalid redirect rule');
    }
    rules.push({ from, to, code: Number(rawCode) });
  }
  return rules;
}
