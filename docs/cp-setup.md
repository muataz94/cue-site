# Control panel setup

**MED-1 review guard (bundle B follow-ups PR).** Until that PR is merged: do not deploy or use `cue-ai` `/mcp` or `cue-cp` live, do not create AI tokens, keep every `auto_publish` at 0. After it is merged, you may do these as the Bundle C steps describe; data PRs that add or change a URL then wait for your review (see `docs/data-pr-review.md`).

1. Owner: Create the free D1 database named `cue-cp` in the Cloudflare dashboard. Give its database ID to Claude for a one-line placeholder replacement PR. The ID is not a secret.
2. Owner: Create Workers Builds projects for `muataz94/cue-site`, with the repository root as the root directory and non-production branch builds off [verify].
   - `cue-cp`: `npx --yes wrangler@4.168.0 d1 migrations apply cue-cp --remote -c worker/wrangler.cp.jsonc && npx --yes wrangler@4.168.0 deploy -c worker/wrangler.cp.jsonc`
   - `cue-ai`: `npx --yes wrangler@4.168.0 deploy -c worker/wrangler.ai.jsonc`
3. Owner: Turn on Cloudflare Access for the `cue-cp` workers.dev hostname. Keep `cue-ai` without Access. Copy the AUD tag without posting it in chat.
4. Owner: Add `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` and `OWNER_EMAIL` to `cue-cp` as encrypted secrets, never vars. Never commit or paste their values.
5. Owner: Optionally give the build token D1 migration permission [verify], or apply the migration from the dashboard.
6. Owner: After first deploy, verify the Access JWT header and payload, AUD format, certs JSON, Public Suffix List status, `CF_Authorization` SameSite value, D1 BLOB result type, free-tier limits and sync CPU near 1 MB.
   - [verify] M4: D1 queries per Worker invocation on the free plan. The sync loop runs 1-2 queries per item and export runs one per template; cron may fail around 45 items. Check live. Result: pending.
   - [verify] Free-tier numbers (Workers requests and CPU time, D1 rows read and written, D1 storage). Result: pending.
   - [verify] Sync CPU near 1 MB of items.json. Result: pending.
   - [verify] D1 Time Travel availability on the free plan. Result: pending.
   - [verify] Workers Builds root directory and the non-production branch build flags for both projects. Result: pending.
7. Owner: Remember that same-site sibling Workers make the exact Origin check important. `skills.auto_publish` and `templates.auto_publish` have no effect yet. Upload screenshots, not camera photos, because EXIF/XMP is retained. Unauthenticated GitHub is limited to 60 requests per hour. Roll back by disabling `cue-ai`; D1 Time Travel availability remains [verify].

## Bundle B (publish pull, build gate, Templates pages, skill import)

Every step below is an owner step. Merging bundle B changes nothing visible on its own: while `data/cp/site.json` is still the 13b seed, the build gate stays off (seed guard), and a pull that would empty the site is rejected (counts guard).

1. Owner: Before the first ingest after the merge, set `youtube.auto_publish = 1` in the CP, or approve the items you want live. Then open `https://cue-ai.muatazthaaer.workers.dev/export/v1/site.json` in a browser and check that `youtube.autoPublish` and `prompts` show what you expect. If `cue-ai` is not deployed yet, skip this: the site keeps showing every item that is not hidden.
2. Owner: After the merge, open Actions, run `ingest` with "Run workflow" on `main`, and check that the bot pull request changes only `data/items.json`, `data/heartbeat.txt`, `data/cp/site.json` and files named `public/media/cp/<64 hex>.(webp|png|jpg)`. Let it auto-merge, then check that `/en/` still lists the items you expect.
   - If the run prints `WARN cp-pull: export rejected would_empty_site`, approve items or turn on `youtube.auto_publish`, then run it again. This is the 13h acceptance check: an owner-dispatched run produces a bot pull request that merges.
   - If it prints `WARN cp-pull: export unavailable` or `export rejected <code>`, the data was kept as it was and the YouTube update still went through.
3. Owner: Workers AI needs nothing to be created. The `AI` binding appears after the next `cue-cp` deploy [verify the free tier of about 10k neurons per day and the model name `@cf/meta/llama-3.1-8b-instruct-fast`]. To turn drafting off, set `ai.drafting = off` in Settings: an import then makes no model call and leaves the text fields empty for you to write. Drafts are always marked "check it" (the field names are listed in the skill's `needs_check`).
4. Owner: Live checks, all pending. Report each result back:
   - [verify] The export URL answers 200 from GitHub's runners (the first dispatched ingest shows it). Result: pending.
   - [verify] Sync CPU at about 1 MB of `items.json` (carried over from bundle A). Result: pending.
   - [verify] GitHub's unauthenticated limit for `cue-cp`, and whether a 304 still counts against it. Result: pending.
   - [verify] The shape of GitHub's rename redirect for a renamed repository (`api.github.com/repositories/<id>`). Result: pending.
   - [verify] `@astrojs/sitemap` alternates when only one language has a Templates page: the repo's own check found no alternate to a page that was not built. Confirm on the live sitemap after the first template is exported. Result: pending.
   - [verify] Workers AI Arabic quality for `descriptionAr`. Result: pending.
5. Owner: Skill import is `POST /api/admin/skills/import` with `{ "url": "https://github.com/<owner>/<repo>" }`. It creates a `pending_review` skill with facts from GitHub and drafted text. It needs no GitHub token and never runs the install command it extracts. A skill with no known licence is approved only with `approveAnyway: true` in the transition request. There is no CP screen for this yet (that is 13o).
6. Owner: Rollback. Revert the bundle B pull request and the build gate goes back to "visible unless hidden". Setting `youtube.auto_publish = 1` restores today's visibility with no deploy. Turn off `cue-ai` to stop the export from changing.

## Bundle C

Every step below is an owner step.

1. Owner: **Before anything live:** the MED-1 follow-up PR (no auto-merge for bot PRs that add or change a URL in `data/cp/site.json`) must be merged first. Status: merged as `ff41c7a` (PR #32, 2026-12-05). Data PRs that add or change a URL now wait for your review (see `docs/data-pr-review.md`); keep every `auto_publish` at 0 until you have reviewed what each bundle C PR adds.

### 13m (public Skills pages and facts refresh)

Merging 13m changes nothing visible while `data/cp/site.json` has no skills: the Skills pages are built only for exported skills, the index and Stars pages only when a skill is placed on the Skills page, and the home row only for `place_home` skills (at most 4).

1. Owner: After the merge, approve a skill in the CP and set its placements; the next ingest exports it and the next build adds `/en/skills/`, `/en/skills/stars/` and `/en/skills/<owner>-<repo>/` (and the Arabic pages when the skill's language allows).
2. Owner: The `cue-cp` cron now also refreshes the GitHub facts (stars, forks, last update, archived, fork) of at most one skill per run, the one checked longest ago (24 h or more). It writes them only when they moved enough (archived or fork changed, stars or forks by at least max(10, 10%), last update by 7 days or more), so a small change does not open a bot PR. A repository that is gone shows `not_found` in the CP; nothing is hidden automatically. Each refresh adds one `skill_facts` row to `sync_runs`.
   - [verify] GitHub unauthenticated limits with the facts refresh (one extra request per cron run, with the cached ETag). Result: pending.
3. Owner: Rollback: revert the PR.

### 13n (AI tokens, MCP and proposal decisions)

1. Owner: Complete the separate 13n security audit and review this PR before live use. MED-1 is merged as `ff41c7a` (PR #32); data PRs that add or change URLs still require your review. Keep every `auto_publish` at 0 until you have reviewed the resulting content.
2. Owner: `cue-ai`: Access stays OFF on `cue-ai` (token auth only). Turn OFF preview URLs for `cue-ai` (HANDOFF B84) [verify the setting name and live state]. The config already has `preview_urls: false`; clients must use only the production hostname.
3. Owner: Tokens are for Claude Code, Codex, OpenCode and Gemini CLI. Scope `read` reads; `draft` means "Read and propose". The secret is shown only at creation, expires after 90 days and cannot be recovered. At most 3 active tokens per tool. Revoke is permanent. The AI access screen/client configs are deferred to 13p; the owner API is behind Access and CSRF.
4. Owner: Review proposals through `GET /api/admin/review`; approve/reject through the owner proposal routes. Approving a create produces a token-owned draft with facts pending (skills); it never publishes the entity. Set placements/media and approve the entity separately. Existing approved entities keep their approval under the owner-edit rule. Stale revisions require a new proposal; other apply failures return the proposal to pending.
5. Owner: Live checks, all pending: [verify] the MCP protocol revision each client sends; [verify] `CF-Connecting-IP` present on `cue-ai` (report presence only); [verify] Workers CPU and D1 invocation limits for real calls. No live token, client or Worker was used by Codex.
6. Owner (PR #35 audit, L-3): Unauthenticated `/mcp` requests with a bad token each write one D1 row; an attacker rotating IPv6 addresses can use up the free D1 daily writes shared with cue-cp; clients on the same public IP (for example mobile carrier NAT) can block your tools for up to 10 minutes. Watch D1 usage; a rate-limiting rule needs a custom domain (owner decision later).
7. Owner (PR #35 audit, I-4): Skills a token imports with empty text are drafted later by the cue-cp cron with Workers AI when AI drafting is on; turn AI drafting off to avoid that cost.
8. Owner (PR #35 audit, L-1): Review shows each proposal's reason and token; proposals from a revoked token cannot be approved (reject them). Review lists at most 200 pending proposals (`proposalsTruncated` true when more exist); decide the oldest first.
9. Owner (PR #35 re-audit, N-1): AI token reads are capped by D1 Free daily reads (5M rows). Live lists come from a 60-second cached export, so a new or changed live item can take up to a minute to show to tools. Watch D1 rows read for the first days after tokens go live. Removed or unpublished items can stay visible to token reads for up to a minute, the same as the public export.
10. Owner (PR #35 re-audit, N-3): Keep fewer than 20 live templates until the export media fix lands (Bundle A M4): above that, live tool reads and the export fail.
11. Owner: Rollback: revert the PR. Revoke all tokens in AI access (or turn off `cue-ai`) to stop every AI write at once. Until the 13p screen exists, use the owner token revoke API. Tables/migrations are unchanged.

### 13o (CP UI part 1)

1. Owner: After merge, the next `cue-cp` deploy serves the UI from `worker/cp-ui/` (no build command; the deploy command is unchanged) [verify that Workers Builds for `cue-cp` uses `worker/wrangler.cp.jsonc` and `assets.directory` resolves to `worker/cp-ui`]. Open the `cue-cp` workers.dev URL, sign in through Access, check Overview loads, Log out works.
2. Owner: The same deploy command runs `d1 migrations apply` first, so migration `0002_created_by_indexes.sql` (two indexes, no data change) is applied then if the build token has D1 permission [verify]; otherwise apply it from the dashboard. Item 11 of 13n ("Tables/migrations are unchanged") is superseded by this line.
3. Owner: Live checks, pending [verify]: the `assets` keys and `run_worker_first`; the CSP blocks nothing in the UI (browser console); module scripts served as JavaScript; Access also covers the `cue-cp` preview URLs; Workers Free requests with the UI (each asset request runs the Worker).
4. Owner: Keep every `auto_publish` at 0 (owner decision); the toggle exists but needs a 4-second confirm.
5. Owner: Rollback: revert the PR (the indexes may stay; they are harmless).
6. Owner: `/index.html` may answer 404 after the L-3 patch; open the CP at `/` [verify].

### 13p (CP UI part 2)

1. Owner: After merge, the next `cue-cp` deploy serves the new screens (no build step). Open the CP at `/` and check that Prompts, Skills, Templates, AI access and Settings load; do one keyboard-only pass (Tab, Enter, Space, Escape) through each screen [verify].
2. Owner: Keep every `auto_publish` at 0; the Settings toggles for skills and templates need a 4-second "Confirm turn on".
3. Owner: AI clients, only after you decide to issue tokens: create one `read` token per client in AI access, configure the client with `docs/ai-access.md`, run its test prompt and record the result in HANDOFF section 6 (13p acceptance, pending) [verify each client's config key].
4. Owner: Live checks, pending [verify]: screenshot upload through Access (the CSRF `image/*` rule and the `?rev=` query), the clipboard prompt on "Copy", RTL rendering of the Arabic inputs, and Back/address bar after "Open" on Skills and Templates rows.
5. Owner: Rollback: revert the PR (no data change).
