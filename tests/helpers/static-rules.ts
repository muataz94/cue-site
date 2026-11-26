export type RedirectRule = { from: string; to: string; code: number };
export type HeaderRule = { pattern: string; headers: [string, string][] };

export function parseHeadersFile(text: string): HeaderRule[] {
  const rules: HeaderRule[] = [];
  let current: HeaderRule | undefined;
  for (const rawLine of text.replace(/\r\n?/gu, '\n').split('\n')) {
    if (rawLine.trim() === '' || rawLine.trimStart().startsWith('#')) continue;
    if (/^\s/u.test(rawLine)) {
      if (current === undefined) throw new Error('header before pattern');
      const line = rawLine.trim();
      const colon = line.indexOf(':');
      if (colon < 1 || line.slice(colon + 1).trim() === '') throw new Error('invalid header');
      current.headers.push([line.slice(0, colon).trim(), line.slice(colon + 1).trim()]);
      continue;
    }
    const pattern = rawLine.trim();
    if (!pattern.startsWith('/')) throw new Error('invalid header pattern');
    current = { pattern, headers: [] };
    rules.push(current);
  }
  return rules;
}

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
