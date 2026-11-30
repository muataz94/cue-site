import { validateInstallCommand } from '../../src/lib/cp/validate';

// Pure README helpers (Task 13l). The README is untrusted text: it is cut, scanned and returned as text, never run.

// The first max code points, so a surrogate pair is never split.
export function readmeExcerpt(text: string, max: number): string {
  if (max <= 0) return '';
  const points = Array.from(text);
  return points.length <= max ? text : points.slice(0, max).join('');
}

const COMMAND = /^(npx|npm (i|install)|pnpm (add|dlx)|yarn add|bunx|pip install|pipx install|uvx|claude mcp add|git clone) [\x21-\x7E ]{1,280}$/;
// The prompt rule allows these printable characters, but a command is shown to people: refuse separators, substitutions,
// redirections and escapes outright.
const UNSAFE = /[;&|`$<>\\]/;
const FENCE = /^ {0,3}(```|~~~)/;

// The first line inside a fenced code block that is a known install command and passes validateInstallCommand.
export function extractInstallCommand(text: string): string | null {
  let marker: string | null = null;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const fence = FENCE.exec(raw);
    if (fence !== null) {
      if (marker === null) marker = fence[1] ?? null;
      else if (fence[1] === marker) marker = null;
      continue;
    }
    if (marker === null) continue;
    let line = raw.trim();
    if (line.startsWith('$ ')) line = line.slice(2).trim();
    if (UNSAFE.test(line) || !COMMAND.test(line)) continue;
    const checked = validateInstallCommand(line);
    if (checked.ok) return checked.value;
  }
  return null;
}
