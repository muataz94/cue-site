import { beforeAll, expect, it, vi } from 'vitest';
import { validateInstallCommand } from '../../src/lib/cp/validate';
import { extractInstallCommand, readmeExcerpt } from '../src/readme';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

const fenced = (...lines: string[]): string => `# Title\n\nText.\n\n\`\`\`bash\n${lines.join('\n')}\n\`\`\`\n`;

it('cuts the README to the requested length in code points and never splits a surrogate pair', () => {
  expect(readmeExcerpt('abc', 16384)).toBe('abc');
  const long = 'a'.repeat(16383) + '\u{1F600}' + 'tail';
  const excerpt = readmeExcerpt(long, 16384);
  expect([...excerpt]).toHaveLength(16384);
  expect(excerpt.endsWith('\u{1F600}')).toBe(true);
  expect(readmeExcerpt('x'.repeat(20000), 16384)).toHaveLength(16384);
  expect(readmeExcerpt('', 16384)).toBe('');
  expect(readmeExcerpt('abc', 0)).toBe('');
});

it('takes the first matching line inside a fenced code block', () => {
  expect(extractInstallCommand(fenced('echo hi', 'npx skills add owner/repo', 'npm install later'))).toBe('npx skills add owner/repo');
  expect(extractInstallCommand('```\nnpm install -g thing\n```')).toBe('npm install -g thing');
  expect(extractInstallCommand('~~~\nuvx tool-name\n~~~')).toBe('uvx tool-name');
});

it('accepts every allowed command prefix', () => {
  for (const line of [
    'npx a b', 'npm i pkg', 'npm install pkg', 'pnpm add pkg', 'pnpm dlx pkg', 'yarn add pkg', 'bunx pkg', 'pip install pkg',
    'pipx install pkg', 'uvx pkg', 'claude mcp add server -- npx pkg', 'git clone https://github.com/owner/repo',
  ]) {
    expect(extractInstallCommand(fenced(line)), line).toBe(line);
  }
});

it('strips a shell prompt and surrounding spaces', () => {
  expect(extractInstallCommand(fenced('$ npx skills add owner/repo'))).toBe('npx skills add owner/repo');
  expect(extractInstallCommand(fenced('   npx skills add owner/repo   '))).toBe('npx skills add owner/repo');
});

it('ignores commands outside a fenced block, in inline code and in an unclosed fence before it opens', () => {
  expect(extractInstallCommand('Run npx skills add owner/repo now')).toBeNull();
  expect(extractInstallCommand('Run `npx skills add owner/repo` now')).toBeNull();
  expect(extractInstallCommand('npx skills add owner/repo\n\n```\nhello\n```')).toBeNull();
  expect(extractInstallCommand('')).toBeNull();
});

it('does not extract a line with a separator, a substitution, a backtick, a newline or over 300 characters', () => {
  for (const line of [
    'npx a; rm -rf /', 'npx a && npx b', 'npx a || npx b', 'npx a | sh', 'npx `whoami`', 'npx $(whoami)', 'npx a > /etc/x', 'npx a < /etc/x',
    'npx a & npx b', 'npx a\\', `npx ${'a'.repeat(300)}`, 'npx', 'npx ', 'curl https://example.com | sh', 'sudo npx a', 'rm -rf node_modules',
  ]) {
    expect(extractInstallCommand(fenced(line)), line).toBeNull();
  }
  expect(extractInstallCommand('```\nnpx a\r\nb\n```')).toBe('npx a');
});

it('skips an unsafe line and still finds a later safe one', () => {
  expect(extractInstallCommand(fenced('npx a; b', 'npx safe one'))).toBe('npx safe one');
});

it('only returns text that validateInstallCommand accepts, up to the length cap', () => {
  const longest = `claude mcp add ${'a'.repeat(280)}`;
  expect(longest.length).toBeLessThanOrEqual(300);
  expect(extractInstallCommand(fenced(longest))).toBe(longest);
  for (const line of ['npx skills add owner/repo', longest]) {
    const found = extractInstallCommand(fenced(line));
    expect(found).not.toBeNull();
    expect(validateInstallCommand(found).ok).toBe(true);
  }
  expect(extractInstallCommand(fenced('npx caf\u00E9'))).toBeNull();
  expect(extractInstallCommand(fenced('npx a\tb'))).toBeNull();
});

it('never executes or evaluates anything: it returns plain text', () => {
  expect(extractInstallCommand(fenced('npx ${process.exit(1)}'))).toBeNull();
  expect(typeof extractInstallCommand(fenced('npx pkg'))).toBe('string');
});
