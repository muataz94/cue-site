// Text-only fakes for the 13l tests: a recording fetch that stands in for api.github.com, and a fake Workers AI binding.
// Nothing here touches the network. Arabic is written as \u escapes.

export type Call = { url: string; init: RequestInit | undefined };
export type AiCall = { model: string; input: unknown };
export type FakeAi = { run(model: string, input: unknown): Promise<unknown> };

export const REPO_URL = 'https://api.github.com/repos/owner/repo';
export const README_URL = `${REPO_URL}/readme`;
export const README = '# Repo\n\nA tool.\n\n```bash\nnpx skills add owner/repo\n```\n';
export const GOOD_DRAFT = {
  descriptionEn: 'Helpful skills for coding agents.',
  descriptionAr: '\u0645\u0647\u0627\u0631\u0627\u062A \u0645\u0641\u064A\u062F\u0629 \u0644\u0644\u0648\u0643\u0644\u0627\u0621.',
  category: 'agents',
  tags: ['claude', 'agents'],
};

export function repoJson(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 4242,
    name: 'repo',
    owner: { login: 'owner' },
    description: 'A skills repository',
    license: { spdx_id: 'MIT' },
    stargazers_count: 12,
    forks_count: 3,
    pushed_at: '2026-11-01T12:30:00Z',
    archived: false,
    fork: false,
    homepage: 'https://example.com/docs',
    ...over,
  };
}

export const aiReply = (draft: unknown): { response: string } => ({ response: JSON.stringify(draft) });

export function recorder(handler: (url: string, count: number) => Response | Promise<Response>): { fetchFn: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, calls.length);
  };
  return { fetchFn, calls };
}

// 200 for the repo and readme of owner/repo with the given bodies; any other URL is a 404.
export function githubOk(options: { repo?: Record<string, unknown>; readme?: string; repoEtag?: string } = {}) {
  return recorder((url) => {
    if (url === REPO_URL) {
      return Response.json(options.repo ?? repoJson(), { headers: options.repoEtag === undefined ? {} : { ETag: options.repoEtag } });
    }
    if (url === README_URL) return new Response(options.readme ?? README, { headers: { 'Content-Type': 'text/plain' } });
    return new Response('', { status: 404 });
  });
}

export function aiFake(reply: unknown | (() => unknown | Promise<unknown>)): { ai: FakeAi; calls: AiCall[] } {
  const calls: AiCall[] = [];
  const ai: FakeAi = {
    async run(model, input) {
      calls.push({ model, input });
      return typeof reply === 'function' ? (reply as () => unknown)() : reply;
    },
  };
  return { ai, calls };
}
