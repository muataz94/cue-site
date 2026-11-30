# Control panel setup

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
