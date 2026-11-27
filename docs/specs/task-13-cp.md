# Task 13 SPEC: Cue admin control panel (CP) with automation

Status: DRAFT by Opus 5.5, 2026-11-28. Not approved. No sub-task is authorised until the owner gives a go-ahead and a new Opus prompt for it (AGENTS.md authorises Tasks 1-12 only).

Covers plan Task 13 (API, D1, Access), Task 14 (panel), Task 15 (AI access). Adds public Skills/Templates pages, which no plan task defines. Based on main at 490fd03.

## 1. Goal and non-goals

Goal: one owner-only CP that controls every piece of content (prompts from Shorts, skills, templates) and every automation (YouTube sync, GitHub skill import, AI drafting, scheduling, placement). The static site keeps using the existing GitHub publish path.

Non-goals and anti-goals:
- Nothing becomes public without owner approval. Only exception: a per-source `auto_publish` flag the owner sets in the CP.
- No second publishing path. The Worker never writes to the repo and holds no GitHub write credential. The only writer stays `ingest.yml`: bot PR `ingest/<run id>`, required `ci`, squash auto-merge.
- No public accounts, comments, votes or counters. Never "most used" or "most copied".
- No video or large-file hosting. No paid service. No new npm dependency.
- AI tools never approve, publish, hide, delete, schedule or change placements.

## 2. Decisions made for the owner

| # | Decision | Reason | How to flip |
|---|---|---|---|
| D1 | Review queue for everything. `settings.youtube.auto_publish = 0` (also `skills.*`, `templates.*`). | Owner rule: AI changes and new content are drafts first. | CP Settings toggle. Exported, so the build honours it. No code change. |
| D2 | Two new Workers. `cue-cp` (CP UI + `/api/admin/*` + cron) fully behind Cloudflare Access (workers.dev Access toggle). `cue-ai` (`/mcp` + `/export/v1/*`) has no Access, token auth only. Both bind one D1 database `cue-cp`. The public `cue` Worker stays static-only. | Without a custom domain, Access on workers.dev is per hostname, not per path. Separation keeps the public site's attack surface unchanged. | After buying a domain, move to `cp.<domain>` and `api.<domain>` with path-based Access apps. |
| D3 | Publishing = pull. `ingest.yml` fetches `https://cue-ai.muatazthaaer.workers.dev/export/v1/site.json` (fixed constant), writes `data/cp/site.json` and `public/media/cp/<sha256>.<ext>`; the bot PR carries them. | The Worker holds no repo-write token. Reuses the proven PR and `ci` flow. | Not flippable without a new threat review. |
| D4 | Scheduling is evaluated when the export is built, not at Astro build time. The export includes only items live "now". | A static site only changes on a commit. A date that passes changes the export bytes, which creates a PR, which redeploys. | Cron frequency is a workflow change by PR. |
| D5 | Template downloads link to GitHub release assets: own templates in owner repo `muataz94/cue-templates`, curated ones on the third party's GitHub release or repo. Screenshots go through D1 (max 400 KB) and are committed to `public/media/cp/` by the bot; never hot-linked. | $0, CSP stays `img-src 'self'`, third-party files never rehosted (licences). | - |
| D6 | GitHub import is unauthenticated (60 requests/hour per egress IP), ETag caching, retry queue. | AGENTS.md section 4 forbids creating or using any PAT. | Owner question Q4. |
| D7 | AI drafting of skill text uses Workers AI free tier (10k neurons/day), no tools, strict JSON validation. If the sender is an AI tool, its own drafts are used and Workers AI is skipped. | $0, no key, owner checks quality. | `settings.ai.drafting = off`; fields stay empty and marked "write it". |
| D8 | Tests run D1 SQL on `node:sqlite` (Node 22 built-in) behind a small `D1Database`-shaped adapter. D1/Workers types hand-written in `worker/src/env.d.ts`. | No new dependency. | If `node:sqlite` fails in 13c step 0: stop and ask. |
| D9 | MCP is a minimal hand-written JSON-RPC handler (Streamable HTTP, JSON responses only, no SSE). No Agents SDK, no OAuth in this phase. | No new dependency. First client group works with bearer headers. | OAuth clients later with owner approval. |
| D10 | CP UI is English, built with Vite from `worker/cp-ui/`, plain TypeScript, no framework. Bilingual content fields use `dir="rtl"` for AR inputs and an RTL preview card. | Plan Task 14 says English only. Small bundle. | Q5. |
| D11 | "Search results" placement is stored and exported, but has no effect until a site search exists. | The site has no search today. | Deferred task. |
| D12 | YouTube approval is keyed by video ID. Later description edits flow through; the CP flags "changed since approval". | Owner's own account is the source; a typo fix should not hide a live item. | `settings.youtube.reapprove_on_edit = 1`. |

Where the owner's new requirements and the repo disagree with the plan:
1. Plan Task 13 step 5 says `POST /api/admin/publish` writes `data/*.json` and triggers the build. That needs a Worker with repo write access. Replaced by D3.
2. Plan and AGENTS.md: "every Short appears automatically". With D1 off, a Short with a `PROMPT:` block waits in the review queue. Today 0 of 13+ items have a prompt, so nothing live disappears.
3. Plan Task 13 step 4 puts `/admin*`, `/api/admin*`, `/mcp*` behind one Access app on one hostname. Not possible path-wise on workers.dev, and `/mcp` behind Access blocks token clients. Replaced by D2.
4. Plan Task 15 says Claude and ChatGPT connect through OAuth. Deferred (D9). ChatGPT and Gemini app are not in the first group.
5. Owner asked for GitHub facts via a read-only fine-grained token as a Worker secret. AGENTS.md forbids PATs. Default D6. The owner must amend AGENTS.md first (Q4).
6. AGENTS.md says ingest fetches only `https://www.youtube.com/feeds/videos.xml?...` and the auto-merge exception covers only `data/items.json` and `data/heartbeat.txt`. Both must be amended (13h) to allow the fixed export URL, `data/cp/site.json` and `public/media/cp/*`.
7. The plan has no public Skills or Templates pages. Placement flags need them: added as 13k and 13m.
8. Each 13x task needs its own owner go-ahead and its own prompt.

Owner-only open questions (default in bold):
- Q1. Confirm `auto_publish` off for YouTube Shorts? **Yes, off.**
- Q2. Template categories: **landing, portfolio, blog, store, dashboard, docs, other**. "Category pages" = Templates' own category pages (`/[lang]/templates/c/<cat>/`), not prompt categories.
- Q3. Use Workers AI for EN/AR drafts? **Yes, marked "check it".**
- Q4. Allow a read-only GitHub token (Worker secret, no repo permissions)? **No. Stay unauthenticated.**
- Q5. CP UI language? **English UI, bilingual content fields.**

## 3. Architecture

```
YouTube RSS ──(hourly :17)──> ingest.yml ──> data/items.json ─┐
cue-ai /export/v1/site.json ──(same run)──> data/cp/site.json ─┼─> bot PR ingest/<id> ─ci─> squash ─> Workers Builds ─> cue (static)
                     + media ──> public/media/cp/*.webp ──────┘
raw.githubusercontent.com/.../main/data/{items.json,cp/site.json} ──(cron :47)──> cue-cp
Owner ─Access login─> cue-cp (CP UI, /api/admin) ──┐
AI tools ─Bearer token─> cue-ai (/mcp: drafts only) ─┼─> D1 "cue-cp"
GitHub REST (api.github.com, unauth, read) <─ cue-cp (skill import)
Workers AI (no tools) <─ cue-cp (draft text only)
```

Short to site: a Short is published; the existing ingest (<= 1 h) adds it to `items.json` and the PR merges. The `cue-cp` cron (`47 * * * *`) or the CP "Sync now" button fetches raw `data/items.json` from main (fixed URL, 1 MB cap, validated with the same rules as `check-ingest-artifact.mjs`) and upserts `prompts`:
- No prompt: status `draft`, shown as "waiting for PROMPT: block", cannot be approved.
- Prompt present: `pending_review`, or `approved` if `auto_publish`.

The owner approves (optional category override). The next ingest pulls the export and `site.json` lists the ID. The PR goes through `ci`, merges and deploys. Cron then sees the ID in raw `data/cp/site.json`, sets the item `published` and logs it in `sync_runs`.
- Build rule: visible if `!item.hidden && (cp.youtube.autoPublish || cp.prompts has id)`.
- Latency after approval: usually 10-75 min, worse when GitHub delays scheduled runs (already observed). "Publish now" in the CP links to the ingest "Run workflow" page. Short to queue: <= 2 h.

GitHub link to skill draft: link comes from `POST /api/admin/skills/import` or MCP tool `import_skill`. Strict parse, then `GET /repos/{o}/{r}` and `GET /repos/{o}/{r}/readme` (raw, 256 KB cap). Facts stored. Install command extracted from README. AI fields come from the tool's payload or Workers AI. Result: skill with status `pending_review`, `needs_check = [description_en, description_ar, category, tags, install_command]`. Approve, then export and PR as above. Facts refresh: cron updates the oldest stale skill (> 24 h) each run, using ETag.

Template CRUD: owner creates a draft, uploads screenshots (D1 `media`), sets download, placements, language, dates and order, then approves:
- Shown as Scheduled when `show_from > now`, otherwise Live.
- Export includes it only while `show_from <= now < hide_after`.
- Ingest writes JSON and media; the build renders placements.
- The site changes within about 75 min of a scheduled time.

AI tool to draft: MCP call with bearer token checks token hash, enabled, not revoked/expired, scope and rate limit. It writes a `proposals` row `pending` (create, update or delete) and an audit entry. Owner sees it in the Review queue with a diff, approves (applied with a `rev` check) or rejects.

## 4. D1 schema (`worker/migrations/0001_init.sql`)

Common columns on `skills` and `templates`:
- `id TEXT PRIMARY KEY` (`sk_`/`tp_` + 26 Crockford base32)
- `status TEXT NOT NULL CHECK(status IN ('draft','pending_review','approved','published','rejected','hidden'))`
- `rev INTEGER NOT NULL DEFAULT 1`, `published_rev INTEGER`
- `created_by TEXT NOT NULL` (`owner` | `token:<id>`)
- `needs_check TEXT NOT NULL DEFAULT '[]'`
- `created_at`, `updated_at TEXT NOT NULL` (ISO UTC)
- `deleted_at TEXT` (soft delete)

```sql
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL);
-- seeded: youtube.auto_publish=0, skills.auto_publish=0, templates.auto_publish=0,
-- youtube.reapprove_on_edit=0, ai.drafting=workers_ai
CREATE TABLE prompts(video_id TEXT PRIMARY KEY CHECK(length(video_id)=11),
  title TEXT NOT NULL, has_prompt INTEGER NOT NULL CHECK(has_prompt IN(0,1)),
  prompt_sha256 TEXT, approved_sha256 TEXT, category TEXT NOT NULL, category_override TEXT,
  published_at TEXT NOT NULL, status TEXT NOT NULL CHECK(...same 6...),
  rev INTEGER NOT NULL DEFAULT 1, published_rev INTEGER, first_seen_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX prompts_status ON prompts(status, published_at DESC);
CREATE TABLE skills(<common>, repo_id INTEGER UNIQUE, repo_owner TEXT NOT NULL, repo_name TEXT NOT NULL,
  display_name TEXT NOT NULL, description_en TEXT NOT NULL DEFAULT '', description_ar TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]', license_spdx TEXT, stars INTEGER, forks INTEGER,
  pushed_at TEXT, archived INTEGER NOT NULL DEFAULT 0, is_fork INTEGER NOT NULL DEFAULT 0, homepage_url TEXT,
  install_command TEXT, facts_status TEXT NOT NULL CHECK(facts_status IN('ok','pending','rate_limited','not_found')),
  facts_fetched_at TEXT, place_skills_page INTEGER NOT NULL DEFAULT 1, place_home INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT 'en_ar' CHECK(language IN('en_ar','en','ar')),
  pinned INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 1000 CHECK(sort_order BETWEEN 0 AND 9999));
CREATE UNIQUE INDEX skills_repo ON skills(lower(repo_owner), lower(repo_name)) WHERE deleted_at IS NULL;
CREATE INDEX skills_status ON skills(status, pinned DESC, sort_order);
CREATE TABLE templates(<common>, slug TEXT NOT NULL UNIQUE CHECK(slug GLOB '[a-z0-9]*'),
  kind TEXT NOT NULL CHECK(kind IN('own','curated')), name_en TEXT, name_ar TEXT, desc_en TEXT, desc_ar TEXT,
  category TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '[]', preview_url TEXT, download_url TEXT,
  download_bytes INTEGER CHECK(download_bytes IS NULL OR download_bytes BETWEEN 1 AND 2147483648),
  license_spdx TEXT, place_templates_page INTEGER NOT NULL DEFAULT 1, place_home INTEGER NOT NULL DEFAULT 0,
  place_category INTEGER NOT NULL DEFAULT 1, place_search INTEGER NOT NULL DEFAULT 1,
  language TEXT NOT NULL DEFAULT 'en_ar' CHECK(...), show_from TEXT, hide_after TEXT,
  pinned INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 1000 CHECK(...),
  CHECK(hide_after IS NULL OR show_from IS NULL OR hide_after > show_from));
CREATE INDEX templates_live ON templates(status, show_from, hide_after);
CREATE TABLE media(sha256 TEXT PRIMARY KEY CHECK(length(sha256)=64), mime TEXT NOT NULL
  CHECK(mime IN('image/webp','image/png','image/jpeg')), bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 409600),
  width INTEGER NOT NULL, height INTEGER NOT NULL, data BLOB NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE template_media(template_id TEXT NOT NULL REFERENCES templates(id), slot TEXT NOT NULL
  CHECK(slot IN('desktop','phone')), sha256 TEXT NOT NULL REFERENCES media(sha256), PRIMARY KEY(template_id, slot));
CREATE TABLE proposals(id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN('prompt','skill','template')),
  target_id TEXT, action TEXT NOT NULL CHECK(action IN('create','update','delete')), base_rev INTEGER,
  payload TEXT NOT NULL CHECK(length(payload) <= 65536), reason TEXT CHECK(length(reason) <= 500),
  status TEXT NOT NULL CHECK(status IN('pending','approved','rejected','conflict','withdrawn')),
  token_id TEXT NOT NULL REFERENCES tool_tokens(id), created_at TEXT NOT NULL, decided_at TEXT);
CREATE INDEX proposals_queue ON proposals(status, created_at);
CREATE INDEX proposals_token ON proposals(token_id, status);
CREATE TABLE tool_tokens(id TEXT PRIMARY KEY, tool TEXT NOT NULL CHECK(tool IN
  ('claude_code','codex','opencode','gemini_cli','claude','chatgpt','gemini')), label TEXT NOT NULL,
  prefix TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, scope TEXT NOT NULL CHECK(scope IN('read','draft')),
  enabled INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, expires_at TEXT NOT NULL,
  last_used_at TEXT, revoked_at TEXT);
CREATE TABLE rate_limits(bucket TEXT NOT NULL, window_start INTEGER NOT NULL, count INTEGER NOT NULL,
  PRIMARY KEY(bucket, window_start));
CREATE TABLE audit_log(id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor TEXT NOT NULL,
  action TEXT NOT NULL, kind TEXT, target_id TEXT, detail TEXT NOT NULL DEFAULT '{}' CHECK(length(detail) <= 4096), ray TEXT);
CREATE INDEX audit_at ON audit_log(at DESC);
CREATE INDEX audit_target ON audit_log(target_id);
CREATE TABLE sync_runs(id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL CHECK(source IN
  ('youtube','publish_check','skill_facts')), started_at TEXT NOT NULL, finished_at TEXT,
  status TEXT CHECK(status IN('ok','no_change','error')), found INTEGER, added INTEGER, updated INTEGER, error_code TEXT);
CREATE TABLE github_cache(key TEXT PRIMARY KEY, etag TEXT, body TEXT CHECK(length(body) <= 300000),
  http_status INTEGER, fetched_at TEXT NOT NULL);
```

State machine (`worker/src/state.ts`, one table of allowed `(from, to, actor)`):
- `draft -> pending_review` (owner or token)
- `pending_review -> approved | rejected` (owner only). Approval guards: prompt requires `has_prompt=1`; template requires a valid Live field set (section 6); skill requires `facts_status='ok'`.
- `pending_review -> draft` (owner)
- `approved -> published` (system, when `published_rev = rev` is seen on main)
- `approved | published -> hidden` (owner)
- `hidden -> approved` (owner)
- `rejected -> draft` (owner)

Any owner edit of an approved/published row bumps `rev` and keeps `approved` (the owner is the approver). An approved proposal applies only if `base_rev = rev`; otherwise its status becomes `conflict`. Delete = soft delete (`deleted_at`), excluded from export. Scheduled is never stored; it is derived from dates.

Migrations: numbered, forward-only, additive. Destructive changes use two steps. Tests apply every file in order to `node:sqlite`. Production: owner changes the `cue-cp` deploy command once to `npx --yes wrangler@4.168.0 d1 migrations apply cue-cp --remote && npx --yes wrangler@4.168.0 deploy -c worker/wrangler.cp.jsonc`. [verify] the build token has D1 edit permission; if not, the owner runs it from the dashboard.

Free-tier check [verify current numbers]. D1: 5 M rows read/day, 100k rows written/day, 500 MB per database.
- Writes: ~24 sync runs + upserts + ~200 audit rows + ~1 rate-limit write per AI call: under 2k/day.
- Reads: export ~1k rows x 24/day.
- Storage: 100 templates x 2 x 400 KB = 80 MB.
- Workers: 100k requests/day per account; static assets not counted; 10 ms CPU per request (RS256 via crypto.subtle is native; JSON parse of a 1 MB cap ~1-3 ms; no XML parsing in Workers).

## 5. API surface

Error format everywhere: `{"error":{"code":"<snake>","message":"<plain EN>","fields":{"<name>":"<rule>"}}}`. Codes: `unauthorized` 401, `forbidden` 403, `not_found` 404, `conflict` 409 (includes `current_rev`), `validation_failed` 400, `too_large` 413, `rate_limited` 429 (`Retry-After`), `upstream_unavailable` 502, `internal` 500 (generic message). Never echo input text in `message`.

Body limits: JSON <= 64 KB (Content-Length and streamed count). Images <= 400 KB. Unknown JSON keys give 400.

`cue-cp` (Access JWT, owner email, CSRF guard on every non-GET):

| Route | Purpose |
|---|---|
| `GET /api/admin/overview` | Counts by status, last `sync_runs`, pending proposals, export vs main rev |
| `GET /api/admin/{prompts\|skills\|templates}?status=&cursor=` | List (cursor = `updated_at,id`, 50 per page) |
| `GET/PATCH/DELETE /api/admin/{kind}/:id` | PATCH body `{rev, fields:{...}}`, owner field allowlist per kind |
| `POST /api/admin/{skills\|templates}` | Create draft |
| `POST /api/admin/{kind}/:id/transition` | `{to, rev}` |
| `GET /api/admin/review` | Pending entities and proposals with field diffs |
| `POST /api/admin/proposals/:id/{approve\|reject}` | `{note?}` |
| `POST /api/admin/skills/import` | `{url}` returns `{skill}` or `{error}` |
| `PUT /api/admin/templates/:id/media/:slot` | Raw image body |
| `POST /api/admin/templates/:id/download/refresh` | Re-read release asset size |
| `POST /api/admin/sync/youtube`, `GET /api/admin/sync/runs` | Sync now, history |
| `GET/POST /api/admin/tokens`, `PATCH /api/admin/tokens/:id`, `POST .../revoke` | Create returns the secret once |
| `GET/PATCH /api/admin/settings` | Enumerated keys only |
| `GET /api/admin/audit?cursor=&target=` | Audit log |
| `GET /media/:sha256` | CP-only preview of uploaded images |

Owner rate limit: 600 requests per 10 min.

`cue-ai` (no Access):
- `POST /mcp`: JSON-RPC 2.0 (`initialize`, `tools/list`, `tools/call`). Requires `Authorization: Bearer cue_<tool>_<43 base64url>` and checks `Origin` (absent or allowlisted; browsers refused).
- Tools (scope `read` gets the first two only): `list_items{kind,status:"live"|"mine"}`, `get_item{kind,id}`, `import_skill{url, draft?:{description_en,description_ar,category,tags}}`, `propose_create{kind:"skill"|"template",fields}`, `propose_update{kind,id,base_rev,fields}`, `propose_delete{kind,id,reason}`, `list_my_proposals{}`, `withdraw_proposal{id}` (own pending only).
- Token field allowlist is content only (names, descriptions, category, tags, preview/download URLs, license). Never accepted from a token: status, placements, language, dates, pin, order, `auto_publish`, media.
- Limits per token: 60 calls/10 min, 30 proposals/day, 20 imports/day. Per IP before auth: 30 failed auths/10 min, then 429.
- `GET /export/v1/site.json`: public, deterministic, no timestamps. Shape `{version:1, youtube:{autoPublish}, prompts:[{id,category|null,rev}], skills:[...live public fields, rev], templates:[...live public fields, media:{desktop,phone}, rev]}`. Sorted by id, stable key order. 60 s in-isolate memo.
- `GET /export/v1/media/:sha256`: only media referenced by a live template. Content-Type from stored mime, `X-Content-Type-Options: nosniff`.

Validation (shared `src/lib/cp/validate.ts`, used by Worker, ingest checker and build):
- Text: NFC, existing `clean-text.ts` (strips C0/C1 controls and bidi overrides), no `<` or `>` in single-line names, caps (names 80, descriptions 280, tags <= 8 x `^[a-z0-9][a-z0-9-]{0,23}$`, install command <= 300 printable ASCII, one line).
- URLs: `https:` only, no userinfo, no IP literal, no `localhost`, <= 300 chars.
- Enums exact. Dates ISO UTC `Z`.

## 6. Templates settings model

| Field | Values / rule | Required for Live |
|---|---|---|
| `kind` | `own` \| `curated` | yes |
| `name_en`, `name_ar` | <= 80, single line | per `language` |
| `desc_en`, `desc_ar` | <= 280, up to 3 lines | per `language` |
| `category` | Q2 enum | yes |
| `tags` | <= 8 slugs | no |
| `preview_url` | https URL, shown as link (`rel="noopener noreferrer nofollow ugc"`, `target=_blank`), never iframed or fetched | yes |
| screenshots | `desktop` required, `phone` optional; webp/png/jpeg by magic bytes, <= 400 KB, <= 2560x2560 from header, SVG refused | desktop |
| `download_url` | `own`: `^https://github\.com/muataz94/cue-templates/releases/download/[\w.-]{1,64}/[\w.-]{1,128}$`. `curated`: same pattern for any owner/repo, or `https://github.com/<o>/<r>` ("Get it on GitHub", no size) | yes |
| `download_bytes` | auto-filled from `GET /repos/{o}/{r}/releases/tags/{tag}` asset size; owner may override | yes if a file |
| `license_spdx` | fixed list (MIT, Apache-2.0, BSD-2/3-Clause, ISC, MPL-2.0, GPL-3.0, CC-BY-4.0, CC0-1.0, Unlicense, Proprietary-free-use) | yes |
| placements | `place_templates_page`, `place_home`, `place_category`, `place_search` | at least 1 |
| `language` | `en_ar` \| `en` \| `ar` | yes |
| CP status | Draft = `draft`/`pending_review`; Scheduled = approved and `show_from > now`; Live = approved/published in window; Hidden = `hidden`, or "Ended" when `hide_after <= now` | - |
| `show_from`, `hide_after` | ISO UTC or null; `hide_after > show_from` | - |
| `pinned`, `sort_order` | boolean, 0-9999 | - |

The download follow-gate from the prototype stays as decided (honour system, client-side, not a security control).

Placement to site mapping (build reads `data/cp/site.json`; `L` = page language; a template is included in `L` only if `language` is `en_ar` or equals `L`):
- Detail page `/[L]/templates/<slug>/` built for every exported template in `L`, whatever the placements. In the sitemap. hreflang lists only existing languages.
- Templates page `/[L]/templates/`: `place_templates_page`, order `pinned DESC, sort_order ASC, slug ASC`.
- Home featured row on `/[L]/`: `place_home`, same order, max 6; not rendered when empty.
- Category pages `/[L]/templates/c/<category>/`: `place_category && category = c`; built only when at least one matches.
- Search: exported `place_search`, no effect (D11).
- Skills: same pattern: `/[L]/skills/`, `/[L]/skills/<owner>-<repo>/`, home teaser (`place_home`, max 4). Sort options Latest and Stars only.

## 7. Security and threat model

| # | Threat | Mitigation | Test |
|---|---|---|---|
| 1 | JWT validation mistakes (`alg:none`/HS256, wrong `aud`/`iss`, expired, cookie-only, unknown `kid`) | RS256 only. `kid` must be in `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs` (cache 1 h, refetch on unknown `kid` at most once per 5 min). `iss` = team domain, `aud` includes `ACCESS_AUD`, `exp`/`nbf` with 60 s skew, lower-cased `email` equals `OWNER_EMAIL`. Header `Cf-Access-Jwt-Assertion` only. Team, AUD, owner email are Worker secrets. | `auth.test`: none/HS256/wrong-aud/wrong-iss/expired/other-key/no-header give 401; other email 403; owner 200; certs fetched once for 2 requests |
| 2 | CSRF on CP | Non-GET requires `Content-Type: application/json` (or `image/*` on media route), `X-Cue-CSRF: 1`, `Origin` = CP origin, `Sec-Fetch-Site: same-origin` when present | `csrf.test`: form-encoded, missing header or foreign Origin gives 403 even with valid JWT |
| 3 | IDOR via AI tokens | Tokens edit only their own `pending` proposals; `get_item` returns only live items or own proposals | `mcp-idor.test`: token B withdrawing/reading token A's proposal gets 404 |
| 4 | Mass assignment | Per-actor field allowlists, unknown keys 400, `status` changes only via `/transition` | `mass-assign.test`: PATCH `{status:'approved'}` 400; token `propose_update` with `place_home` 400; stale `rev` 409 |
| 5 | SSRF via GitHub import or templates | Regex `^https://github\.com/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/([A-Za-z0-9._-]{1,100})(?:\.git)?(?:/tree/[^?#]{1,200})?/?$`, repo not `.`/`..`. Requests only to built `api.github.com` URLs, `redirect:'manual'`, at most 1 redirect, followed only to `https://api.github.com/repositories/\d+(/readme)?`. 5 s timeout, streamed byte caps. `preview_url`/`homepage` never fetched | `github-url.test`: `http:`, `github.com.evil`, `@` userinfo, `%2e%2e`, gist, raw, IP rejected; `import.test`: redirect to another host not followed -> `upstream_unavailable` |
| 6 | Stored XSS from prompt, README or AI text | Site: Astro text only. CP: `textContent` only; `no-unsafe-html` test extended to `worker/`. CP CSP `default-src 'self'; script-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'`. Export rejects `<`/`>` in names | `cp-render.test`: `<img onerror>` shown literally; `no-unsafe-html` scans `worker/**` |
| 7 | Prompt injection in README to Workers AI | No tools or bindings in the call. README passed as a delimited data block (16 KB excerpt). Output parsed as JSON against a schema: descriptions <= 280 with no URLs (`/https?:\|www\./i` rejects), category enum, tags pattern. Any failure leaves fields empty with "write it". Output only fills draft fields | `ai-draft.test`: fake AI returning `{"status":"approved"}` or a URL gives empty fields, status `pending_review`, one AI call with no tools |
| 8 | Token leakage or abuse | 256-bit random secret shown once. SHA-256 hash stored, constant-time compare. Expiry 90 days. Per-tool enable/revoke. Rate limits. `last_used_at`. Never logged; audit stores token `id` only | `tokens.test`: DB has no secret; revoked/disabled/expired 401; 61st call 429; `read` scope calling `propose_create` 403 |
| 9 | Injection (SQL, workflow) | Only `prepare().bind()`. Test bans template-string SQL. Ingest uses no `${{ }}` in `run:`. Export content written by Node, never a shell | `sql-static.test`; `workflows.test` passes `workflow-policy` |
| 10 | Supply chain / poisoned export | Ingest re-validates `site.json` with the shared validator plus media sha256, magic bytes, size. Path allowlist: `data/cp/site.json`, `public/media/cp/<64hex>.(webp\|png\|jpg)`. No new dependency. Install command is text only, never run | `check-ingest-artifact.test`: extra key, `javascript:` URL, SVG, sha mismatch, path outside allowlist rejects the whole artifact |

Extra: preview builds of PR code bind the same D1. Mitigation: Access on for `cue-cp` workers.dev and its Preview URLs [verify toggle]; cron does not run on previews.

## 8. Task breakdown

All tasks: branch `task-13x-<name>`, TDD, squash, `ci` required, each needs owner go-ahead and its own prompt; agents never merge or change settings.

- **13a CP validators (pure, tiny).** Sonnet, S, deps none. Files: `src/lib/cp/validate.ts`, `tests/cp-validate.test.ts`, `docs/specs/task-13-cp.md`, AGENTS.md line "13a authorised". Interfaces: `validateText(s,{max,singleLine})`, `validateHttpsUrl(s)`, `parseGithubRepoUrl(s)`, `validateReleaseUrl(s,kind)`, `validateTags(a)`, `validateSpdx(s)`. Failing tests: hostile URL set (threat 5); `<b>` in a name rejected; bidi override stripped; caps at max+1. Acceptance: green; no I/O.
- **13b Export contract.** Sonnet, S, deps 13a. Files: `src/lib/cp/site-data.ts`, `data/cp/site.json` (empty, `autoPublish:false`), `tests/cp-site-data.test.ts`. `parseCpSite(text)` throws on extra keys; `serializeCpSite(x)` stable, LF. Tests: byte-identical round-trip; extra key throws; 2 MB cap.
- **13c D1 schema and repository.** Opus schema, Sonnet rest, M, deps 13a. Files: `worker/migrations/0001_init.sql`, `worker/src/db.ts`, `worker/src/state.ts`, `tests/helpers/d1-sqlite.ts`, `worker/tests/db.test.ts`, `worker/tests/state.test.ts`, `vitest.config.ts` include `worker/tests/**`. Step 0: prove `node:sqlite` loads on Node 22. Tests: every CHECK rejects a bad row; each allowed/disallowed transition; `rev` conflict; soft delete excluded.
- **13d Access auth and CSRF.** Opus, M, deps 13c. Files: `worker/src/auth.ts`, `worker/src/csrf.ts`, tests. `verifyAccessJwt(req,env)`, `requireOwner(req,env)`. Tests: threats 1-2 with locally generated RSA keys.
- **13e `cue-cp` Worker core.** Sonnet, M, deps 13d. Files: `worker/src/cp.ts`, `worker/src/http.ts`, `worker/src/routes/admin-*.ts`, `worker/src/audit.ts`, `worker/wrangler.cp.jsonc`, `docs/cp-setup.md` (owner clicks: create D1, two Workers Builds projects, Access toggle, secrets). Tests: CRUD skills/templates; 404 unknown id; every write adds an audit row; 64 KB+1 gives 413; mass assignment.
- **13f YouTube sync and review queue.** Sonnet, M, deps 13e. Files: `worker/src/sync.ts`, cron in `wrangler.cp.jsonc`, tests. `syncFromMain(fetchText, db, now)`. Tests: no-prompt item draft; prompt item `pending_review` or `approved` with `auto_publish`; second run `no_change`; malformed file records error run, changes nothing; changed `prompt_sha256` sets flag; publish check marks published.
- **13g `cue-ai` export.** Sonnet, S, deps 13b, 13f. Files: `worker/src/ai.ts`, `worker/src/export.ts`, `worker/wrangler.ai.jsonc`, tests. Tests: scheduled template absent before `show_from`, present after, absent after `hide_after`; hidden/deleted absent; stable bytes; media endpoint 404 for unreferenced media.
- **13h Ingest pulls the export.** Opus, L, deps 13g. Files: `scripts/cp-pull.ts`, `.github/workflows/ingest.yml`, `scripts/ci/check-ingest-artifact.mjs`, tests, AGENTS.md amendments (items 6-7 of section 2). Tests: Worker down keeps `data/cp`, exits 0; poisoned export rejected (threat 10); media prune only inside `public/media/cp/`; idempotent second run. Acceptance: owner-dispatched run produces a bot PR that merges.
- **13i Build visibility gate.** Sonnet, S, deps 13h, 13f live. Files: `src/lib/visible-items.ts`, `tests/visible-items-cp.test.ts`; `hidden-items.test.ts` unchanged. `visibleItems(items, cp)`. Tests: unapproved hidden; approved shown; `autoPublish` shows all non-hidden; category override; hidden always wins.
- **13j Templates API.** Sonnet, M, deps 13e. Files: `worker/src/routes/admin-templates-media.ts`, `worker/src/image-meta.ts`, `worker/src/release.ts`, tests. Tests: SVG and polyglot rejected; 400 KB+1 rejected; dimensions from header; release size auto-filled with fake fetch; Live guard lists missing fields.
- **13k Public Templates pages.** Sonnet, M, deps 13b, 13j. Files: `src/pages/[lang]/templates/index.astro`, `[slug].astro`, `c/[category].astro`, home row, i18n keys, `tests/templates-render.test.ts`. Tests: placement/language matrix; no iframe; one ember per page; no "most used"/"most copied".
- **13l Skill import and AI drafting.** Opus, L, deps 13e. Files: `worker/src/github.ts`, `worker/src/readme.ts`, `worker/src/ai-draft.ts`, tests. Tests: threats 5 and 7; private/missing repo gives "not found or private"; archived/fork gives `needs_check` warning; no licence gives warning and approval needs `approve_anyway`; 403/429 sets `rate_limited` and cron retries; ETag 304 uses cache; rename redirect followed once; README over 256 KB truncated.
- **13m Public Skills pages and facts refresh.** Sonnet, M, deps 13l, 13h. Tests: render as text; Stars sort; teaser max 4.
- **13n Tokens and MCP.** Opus, L, deps 13e, 13l. Files: `worker/src/tokens.ts`, `worker/src/mcp.ts`, `worker/src/ratelimit.ts`, tests. `createToken(db,tool,label,scope)`, `revokeToken`. Tests: threats 3, 4, 8; no tool can approve/publish/hide/delete; `tools/list` for `read` token omits write tools; proposal created `pending`, entity unchanged.
- **13o CP UI part 1.** Sonnet, M, deps 13e, 13f. Files: `worker/cp-ui/` (Vite config, `index.html`, `overview.ts`, `review.ts`, `sync.ts`, `audit.ts`), `tests/cp-ui.test.ts`. Screens: shell, Overview, Review queue (diff), YouTube sync, Audit. Tests: plan Task 14 assertions (required-field message; "Confirm delete" within 4 s; approve removes item from queue; count badge); text-only rendering.
- **13p CP UI part 2 and client docs.** Sonnet builds, Haiku writes `docs/ai-access.md`, M, deps 13j, 13l, 13n, 13o. Screens: Prompts, Skills, Templates editors (all section 6 fields, RTL AR inputs), AI access (create, show once, revoke, per-tool toggle), Settings. Docs: configs for Claude Code, Codex, OpenCode, Gemini CLI. Acceptance: owner live check per client against `cue-ai`.

## 9. CP UI: screens to API

| Preview screen | API |
|---|---|
| Overview | `GET overview` |
| YouTube sync | `POST sync/youtube`, `GET sync/runs`, `GET/PATCH settings` (`auto_publish`) |
| Review queue | `GET review`, `POST .../transition`, `POST proposals/:id/approve\|reject` |
| Prompts | `GET/PATCH prompts` (category override, hide) |
| Skills | `POST skills/import`, CRUD, transition |
| Templates | CRUD, `PUT media/:slot`, `download/refresh`, transition |
| AI access | tokens routes |

Missing from the preview: login (Access page, plus logout link `/cdn-cgi/access/logout`); sync history table; audit log with filters; publish status ("approved, waiting for site", "live on site since ...", "Publish now" link); Settings screen; empty states for every list; error banners mapped from `error.code` incl. 409 "changed elsewhere, reload"; rate-limit notice; "check it" badges; Arabic RTL editor fields and RTL card preview; keyboard-only flow; `noindex` everywhere.

AI integration reality: first group is Claude Code, Codex CLI, OpenCode, Gemini CLI. All four support remote HTTP MCP with a custom header [verify each client's current config key in 13p]. Claude (web/desktop), ChatGPT and the Gemini app need OAuth connectors or custom GPT Actions (paid-plan features, own limits): deferred. Until then they can produce text the owner pastes into the CP.

## 10. Risks, limits, rollback, deferred

Risks:
- Workers 100k requests/day is per account. Flooding the `cue-ai` export or `/mcp` 401 path could exhaust it and take the CP down for the day. Static site unaffected. Mitigation: auth-fail limits; after a domain exists, a WAF rate rule.
- GitHub unauthenticated 60/h on shared egress IPs: imports may be `rate_limited` and are retried hourly.
- GitHub cron irregularity (already observed) stretches publish latency.
- Workers AI Arabic quality: everything marked "check it".
- Preview builds share D1 (section 7).
- `node:sqlite` availability (13c step 0).
- Workers Builds: two extra projects from one repo [verify root and config flags].

Rollback:
- Each task is one squash commit; revert the PR.
- The site gate (13i) reverts to `!hidden`. `youtube.auto_publish = 1` restores today's behaviour with no deploy.
- D1 is forward-only; restore with D1 Time Travel (free, ~7 days [verify]).
- Turn off `cue-ai` in the dashboard to stop all AI writes.

Deferred: OAuth MCP for Claude, ChatGPT and Gemini web; site search (and the placement flag's effect); custom domain with path-based Access and WAF; authenticated GitHub token (needs Q4 and an AGENTS.md change); analytics or counters (phase 2); hosting template files (never).
