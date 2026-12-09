import { guardAdminRequest } from './auth';
import { createAccessKeyCache, getAccessKeys, type AccessKeyCache } from './access-certs';
import type { CpEnv, ExecutionContextLike, ScheduledControllerLike } from './env';
import type { CsrfBody } from './csrf';
import { cpSecurityHeaders, errorResponse, readJsonBody } from './http';
import { hitRateLimit, pruneRateLimits } from './ratelimit';
import { getSettings } from './db';
import { refreshStaleSkill } from './skill-facts';
import { retryPendingFacts } from './skill-import';
import { syncFromMain } from './sync';
import { readAudit } from './routes/admin-audit';
import { createItem, deleteItem, getItem, listItems, patchItem, transitionItem } from './routes/admin-items';
import { readMediaPreview } from './routes/admin-media-preview';
import { readOverview } from './routes/admin-overview';
import { readReview } from './routes/admin-review';
import { adminTokens } from './routes/admin-tokens';
import { adminProposals } from './routes/admin-proposals';
import { postSkillImport } from './routes/admin-skills-import';
import { patchSettings, readSettings } from './routes/admin-settings';
import { makeFetchText, readSyncRuns, runSync } from './routes/admin-sync';
import { deleteTemplateMedia, putTemplateMedia, refreshTemplateDownload } from './routes/admin-templates-media';
import { isoNow } from './clock';

type AppDeps = {
  env: CpEnv;
  fetchFn: typeof fetch;
  clock: () => number;
  random: (n: number) => Uint8Array;
  keyCache: AccessKeyCache;
};

const kindOf = (segment: string): 'prompt' | 'skill' | 'template' | null =>
  segment === 'prompts' ? 'prompt' : segment === 'skills' ? 'skill' : segment === 'templates' ? 'template' : null;
const validId = (kind: 'prompt' | 'skill' | 'template', id: string): boolean =>
  kind === 'prompt' ? /^[A-Za-z0-9_-]{11}$/.test(id)
    : kind === 'skill' ? /^sk_[0-9A-HJKMNP-TV-Z]{26}$/.test(id) : /^tp_[0-9A-HJKMNP-TV-Z]{26}$/.test(id);

export function createCpApp(deps: AppDeps): { fetch(req: Request): Promise<Response>; scheduled(): Promise<void> } {
  // The one Access owner check, shared by the API and the UI assets: null means the owner passed.
  const ownerCheck = async (req: Request, nowMs: number, bodyType: CsrfBody): Promise<Response | null> => {
    let loaded = await getAccessKeys(deps.keyCache, deps.env, deps.fetchFn, nowMs, { force: false });
    if (!loaded.ok) return errorResponse('upstream_unavailable');
    let guarded = await guardAdminRequest(req, deps.env, { keys: loaded.keys, now: Math.floor(nowMs / 1000) }, bodyType);
    if (!guarded.ok && 'reason' in guarded && guarded.reason === 'unknown_kid') {
      loaded = await getAccessKeys(deps.keyCache, deps.env, deps.fetchFn, nowMs, { force: true });
      if (!loaded.ok) return errorResponse('upstream_unavailable');
      guarded = await guardAdminRequest(req, deps.env, { keys: loaded.keys, now: Math.floor(nowMs / 1000) }, bodyType);
    }
    return guarded.ok ? null : errorResponse(guarded.status === 401 ? 'unauthorized' : guarded.status === 403 ? 'forbidden' : 'internal');
  };
  // 13o P5: CP UI files from the ASSETS binding, owner only. No rate limit or other D1 work here:
  // a page load is about 15 files and each would cost a D1 write.
  const serveUi = async (req: Request): Promise<Response> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return errorResponse('not_found');
    const denied = await ownerCheck(req, deps.clock(), 'json');
    if (denied !== null) return denied;
    if (deps.env.ASSETS === undefined) return errorResponse('not_found');
    const asset = await deps.env.ASSETS.fetch(req);
    if (asset.status !== 200) return errorResponse('not_found');
    const headers = new Headers();
    const type = asset.headers.get('Content-Type');
    if (type !== null) headers.set('Content-Type', type);
    for (const [name, value] of Object.entries(cpSecurityHeaders)) headers.set(name, value);
    return new Response(req.method === 'HEAD' ? null : asset.body, { status: asset.status, headers });
  };
  const fetchRequest = async (req: Request): Promise<Response> => {
    try {
      const url = new URL(req.url);
      const protectedPath = url.pathname === '/media' || /^\/media\//.test(url.pathname) ||
        url.pathname === '/api/admin' || /^\/api\/admin\//.test(url.pathname);
      if (!protectedPath && (url.pathname === '/' || /^\/(?:lib\/)?[a-z0-9-]{1,40}\.(?:html|js|css)$/.test(url.pathname))) return await serveUi(req);
      if (!protectedPath) return errorResponse('not_found');

      const nowMs = deps.clock();
      const bodyType = req.method === 'PUT' && /^\/api\/admin\/templates\/[^/]+\/media\/(?:desktop|phone)$/.test(url.pathname) ? 'image' : 'json';
      const denied = await ownerCheck(req, nowMs, bodyType);
      if (denied !== null) return denied;

      const limited = await hitRateLimit(deps.env.DB, 'owner', 600, 600, nowMs / 1000);
      if (!limited.ok) return errorResponse('rate_limited', { retryAfter: limited.retryAfter });

      const segments = url.pathname.split('/').filter((segment) => segment !== '');
      const now = isoNow(nowMs);
      const ray = req.headers.get('Cf-Ray');
      const context = { db: deps.env.DB, now, nowMs, random: deps.random, actor: 'owner', ray };

      if ((req.method === 'GET' || req.method === 'HEAD') && segments[0] === 'media' && segments.length === 2) {
        const sha = segments[1];
        return sha === undefined ? errorResponse('not_found') : readMediaPreview(deps.env.DB, sha, req.method === 'HEAD');
      }
      if (segments[0] !== 'api' || segments[1] !== 'admin') return errorResponse('not_found');
      const decision = segments[4];
      if (req.method === 'POST' && segments.length === 5 && segments[2] === 'proposals' && (decision === 'approve' || decision === 'reject')) {
        return adminProposals(req, segments[3] ?? '', decision, { db: deps.env.DB, clock: deps.clock, random: deps.random });
      }
      if (segments[2] === 'tokens' && (segments.length === 3 || segments.length === 4 || (segments.length === 5 && segments[4] === 'revoke'))) {
        return adminTokens(req, segments[3], segments[4] === 'revoke', { db: deps.env.DB, clock: deps.clock, random: deps.random });
      }
      if (req.method === 'GET' && segments.length === 3 && segments[2] === 'overview') return readOverview(deps.env.DB);
      if (req.method === 'GET' && segments.length === 3 && segments[2] === 'settings') return readSettings(deps.env.DB);
      if (req.method === 'GET' && segments.length === 3 && segments[2] === 'audit') return readAudit(deps.env.DB, url);
      if (req.method === 'GET' && segments.length === 3 && segments[2] === 'review') return readReview(deps.env.DB);
      if (req.method === 'GET' && segments.length === 4 && segments[2] === 'sync' && segments[3] === 'runs') return readSyncRuns(deps.env.DB);
      if (req.method === 'POST' && segments.length === 4 && segments[2] === 'sync' && segments[3] === 'youtube') {
        const read = await readJsonBody(req);
        if (!read.ok) return errorResponse(read.code);
        if (Object.keys(read.value).length !== 0) return errorResponse('validation_failed', { fields: { body: 'unknown_key' } });
        return runSync(deps.env.DB, deps.fetchFn, now, Math.floor(nowMs / 1000));
      }
      if (req.method === 'PATCH' && segments.length === 3 && segments[2] === 'settings') {
        const read = await readJsonBody(req);
        return read.ok ? patchSettings(deps.env.DB, read.value, { now, actor: 'owner', ray }) : errorResponse(read.code);
      }

      if (req.method === 'POST' && segments.length === 4 && segments[2] === 'skills' && segments[3] === 'import') {
        return postSkillImport(req, { db: deps.env.DB, fetchFn: deps.fetchFn, ai: deps.env.AI, now, nowMs, random: deps.random, actor: 'owner', ray });
      }

      const group = segments[2];
      if (group === undefined) return errorResponse('not_found');
      const kind = kindOf(group);
      if (kind === null) return errorResponse('not_found');
      if (req.method === 'GET' && segments.length === 3) return listItems(kind, url, context);
      const id = segments[3];
      if (id === undefined || !validId(kind, id)) {
        if (req.method === 'POST' && segments.length === 3 && kind !== 'prompt') {
          const read = await readJsonBody(req);
          if (!read.ok) return errorResponse(read.code);
          return createItem(kind, read.value, context);
        }
        return errorResponse('not_found');
      }
      if (kind === 'template' && segments.length === 6 && segments[4] === 'media') {
        const slot = segments[5];
        if (slot === undefined) return errorResponse('not_found');
        const routeContext = { db: deps.env.DB, now, actor: 'owner', ray, fetchFn: deps.fetchFn };
        if (req.method === 'PUT') return putTemplateMedia(req, id, slot, url.searchParams.get('rev') === null ? undefined : Number(url.searchParams.get('rev')), routeContext);
        if (req.method === 'DELETE') return deleteTemplateMedia(req, id, slot, routeContext);
      }
      if (kind === 'template' && segments.length === 6 && segments[4] === 'download' && segments[5] === 'refresh' && req.method === 'POST') {
        return refreshTemplateDownload(req, id, { db: deps.env.DB, now, actor: 'owner', ray, fetchFn: deps.fetchFn });
      }
      if (req.method === 'GET' && segments.length === 4) return getItem(kind, id, context);
      if (req.method === 'PATCH' && segments.length === 4) {
        const read = await readJsonBody(req);
        return read.ok ? patchItem(kind, id, read.value, context) : errorResponse(read.code);
      }
      if (req.method === 'DELETE' && segments.length === 4) {
        const read = await readJsonBody(req);
        return read.ok ? deleteItem(kind, id, read.value, context) : errorResponse(read.code);
      }
      if (req.method === 'POST' && segments.length === 5 && segments[4] === 'transition') {
        const read = await readJsonBody(req);
        return read.ok ? transitionItem(kind, id, read.value, context) : errorResponse(read.code);
      }
      return errorResponse('not_found');
    } catch {
      return errorResponse('internal');
    }
  };
  const scheduled = async (): Promise<void> => {
    const nowMs = deps.clock();
    const now = isoNow(nowMs);
    await syncFromMain(makeFetchText(deps.fetchFn), deps.env.DB, now);
    // One skill per run: the oldest whose GitHub facts are still pending or rate limited. A failure here never stops the pruning.
    try {
      const settings = await getSettings(deps.env.DB);
      await retryPendingFacts({
        db: deps.env.DB,
        fetchFn: deps.fetchFn,
        ai: deps.env.AI,
        clock: deps.clock,
        random: deps.random,
        settings: settings.ok ? settings.value : { aiDrafting: 'off' },
      });
    } catch {
      // retried on the next run
    }
    // 13m: then refresh at most one stale ok skill; a failure here never stops the pruning either.
    try {
      await refreshStaleSkill({ db: deps.env.DB, fetchFn: deps.fetchFn, clock: deps.clock });
    } catch {
      // retried on the next run
    }
    await pruneRateLimits(deps.env.DB, Math.floor(nowMs / 1000) - 86400);
  };
  return { fetch: fetchRequest, scheduled };
}

const keyCache = createAccessKeyCache();
const worker = {
  fetch(req: Request, env: CpEnv): Promise<Response> {
    return createCpApp({
      env,
      fetchFn: fetch,
      clock: Date.now,
      random: (length) => crypto.getRandomValues(new Uint8Array(length)),
      keyCache,
    }).fetch(req);
  },
  scheduled(_controller: ScheduledControllerLike, env: CpEnv, ctx: ExecutionContextLike): void {
    ctx.waitUntil(createCpApp({
      env,
      fetchFn: fetch,
      clock: Date.now,
      random: (length) => crypto.getRandomValues(new Uint8Array(length)),
      keyCache,
    }).scheduled());
  },
};

export default worker;
