import type { AiEnv } from './env';
import { buildExport, createExportMemo, type ExportResult } from './export';
import { getMediaBytes } from './media-store';
import { isoNow } from './clock';
import { handleMcp } from './mcp';

type AiDeps = { env: AiEnv; clock: () => number; random?: (length: number) => Uint8Array; fetchFn?: typeof fetch };

const jsonError = (status: number, code: string): Response => new Response(JSON.stringify({ error: { code, message: code === 'internal' ? 'Internal server error.' : code === 'not_found' ? 'Not found.' : 'Method not allowed.' } }), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Content-Type-Options': 'nosniff' },
});

export function createAiApp(deps: AiDeps): { fetch(req: Request): Promise<Response> } {
  const memo = createExportMemo();
  const live = async (): Promise<ExportResult> => {
    const epochMs = deps.clock();
    if (memo.current !== null && epochMs - memo.current.at < 60000) return memo.current.value;
    const value = await buildExport(deps.env.DB, isoNow(epochMs));
    if (value.ok) memo.current = { at: epochMs, value };
    return value;
  };
  const fetchRequest = async (req: Request): Promise<Response> => {
    const url = new URL(req.url);
    if (url.pathname === '/mcp') return handleMcp(req, {
      db: deps.env.DB, clock: deps.clock,
      random: deps.random ?? ((length) => crypto.getRandomValues(new Uint8Array(length))),
      fetchFn: deps.fetchFn ?? fetch,
      live,
    });
    const segments = url.pathname.split('/').filter((segment) => segment !== '');
    const siteRoute = segments.length === 3 && segments[0] === 'export' && segments[1] === 'v1' && segments[2] === 'site.json';
    const mediaRoute = segments.length === 4 && segments[0] === 'export' && segments[1] === 'v1' && segments[2] === 'media';
    if (!siteRoute && !mediaRoute) return jsonError(404, 'not_found');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const response = jsonError(405, 'method_not_allowed');
      response.headers.set('Allow', 'GET, HEAD');
      return response;
    }
    const exported = await live();
    if (!exported.ok) return jsonError(500, 'internal');
    if (siteRoute) return new Response(req.method === 'HEAD' ? null : exported.text, {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' },
    });
    const sha = segments[3];
    if (sha === undefined || !/^[0-9a-f]{64}$/.test(sha) || !exported.media.has(sha)) return jsonError(404, 'not_found');
    const media = await getMediaBytes(deps.env.DB, sha);
    if (media === null) return jsonError(404, 'not_found');
    return new Response(req.method === 'HEAD' ? null : media.data, {
      status: 200,
      headers: { 'Content-Type': media.mime, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' },
    });
  };
  return { fetch: fetchRequest };
}

let app: ReturnType<typeof createAiApp> | null = null;

const worker = {
  fetch(req: Request, env: AiEnv): Promise<Response> {
    app = app ?? createAiApp({ env, clock: Date.now });
    return app.fetch(req);
  },
};

export default worker;
