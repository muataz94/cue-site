# Security policy

Cue is a free, static, bilingual prompt library. This file says how to report a security problem, what is checked automatically, which account settings protect the project, and the bug-hunt checklist every pull request (PR) uses.

## 1. Report a vulnerability

- Use GitHub private vulnerability reporting: open this repository on github.com, select the Security tab, then select "Report a vulnerability".
- Never open a public issue, discussion or PR for a security problem, and never post exploit details anywhere public.
- Describe what you found, the page or file, and how to reproduce it. Do not include real tokens or passwords; if you found one, say where it is without copying it.
- Reports are read by the owner. Expect a first answer within 7 days. This is a free project with no bug bounty.

## 2. Scope

In scope:

- This repository: source, tests, scripts, data files and configuration.
- Its GitHub Actions workflows (`ci`, `ingest`, `security`) and Dependabot configuration.
- The live site on its `workers.dev` address and its pull request previews.

Out of scope:

- YouTube, GitHub and Cloudflare themselves. Report problems in their platforms to them.
- Denial of service, spam, social engineering and findings that need a compromised device.

## 3. Automated gates

Blocks a merge today (required check):

- `ci`: `npm ci`, `npm audit --audit-level=high`, the full test suite (including the workflow, header, feed and build-hygiene guards) and the production build. It runs on every PR, on every push to `main` and for bot data PRs through the ingest bridge.

Informational (visible, not required yet):

- `security`: `npm audit --audit-level=high`, a gitleaks scan of the whole git history (official release binary, checked against its SHA-256 before use, output redacted) and CodeQL code scanning for JavaScript and TypeScript (`security-extended` queries). It runs on human and Dependabot PRs, on push to `main`, weekly and by manual dispatch. It is not required because bot data PRs cannot trigger it; making it required needs an ingest bridge first (open owner decision).
- Cloudflare Workers Builds check on each PR.
- Dependabot version-update PRs for npm and GitHub Actions (weekly, at most 5 open per ecosystem, 7-day cooldown). They are proposals only: never auto-merged. Many will fail `ci` on purpose, because tests pin exact action SHAs and package versions; a human updates those pins in a reviewed PR.

## 4. Account settings checklist

The owner clicks these settings; agents never change them. Each line is done (with date), pending (with who) or N/A (with reason).

- [x] GitHub account two-factor authentication or a passkey is on (done 2026-11-27)
- [x] Repository ruleset on `main` requires a PR and requires `ci` (done 2026-11-27)
- [x] Repository ruleset on `main` blocks force pushes and deletion (done 2026-11-27)
- [x] Private vulnerability reporting is enabled (done 2026-11-27)
- [x] Dependency graph is on (done 2026-11-27)
- [x] Dependabot alerts are enabled (done 2026-11-27)
- [x] Dependabot security updates are enabled (done 2026-11-27)
- [x] Secret scanning is enabled (done 2026-11-27)
- [x] Push protection for secret scanning is enabled (done 2026-11-27)
- [x] Code scanning default setup stays off, because the `security` workflow is the advanced setup (done 2026-11-27)
- [x] Cloudflare account two-factor authentication is on (done 2026-11-27)
- [x] Cloudflare Worker has only its `workers.dev` route and no custom domain (done 2026-11-27)
- [ ] Cloudflare Always Use HTTPS (N/A: no custom domain; `workers.dev` has no zone in this account)
- [ ] Cloudflare zone HSTS (N/A: no custom domain; HSTS is sent by `public/_headers`)
- [ ] Cloudflare WAF managed rules (N/A: no custom domain)
- [ ] Cloudflare Bot Fight Mode (N/A: no custom domain)
- [ ] Domain registrar transfer lock (N/A: no domain bought)
- [ ] Domain registrar account two-factor authentication (N/A: no domain bought)

## 5. Bug-hunt checklist for every PR

- Unsafe HTML: `git grep -nE "set:html|innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function" -- src scripts` finds only the one JSON-LD `set:html` line.
- URLs from feed text: `url` and `thumb` are built only from a video ID that passed `/^[A-Za-z0-9_-]{11}$/`; no feed URL reaches the page.
- Logs: every `console.*` line in `scripts` and `src` prints counts or video IDs only, never titles, descriptions or prompts.
- Workflows: no `uses:` by tag or branch; no `pull_request_target` or `workflow_run`; no `github.event` inside `run:`; permissions read once per job and kept minimal.
- Supply chain: `npm audit --audit-level=high` finds 0; `package.json` and `package-lock.json` change only with an approved package; every `resolved` URL is on `registry.npmjs.org`.
- Downloads: every file downloaded in a workflow is checked with `sha256sum --check` before it is extracted or run.
- Review Focus 1-5 from `AGENTS.md`: each item still has a named test that passes.
- Built site: `layout-dist`, `seo-dist`, `hidden-items` and `build-hygiene` pass; `dist` has no source map, `.env` file or secret-shaped text.
- Live headers: `/en/` sends the same CSP, nosniff, Referrer-Policy, X-Frame-Options, COOP, HSTS and Permissions-Policy as `public/_headers` and no `x-robots-tag`; `/robots.txt` and `/sitemap-index.xml` return 200.
- Secrets: the PR diff holds no token, key, account ID, email address, `.env`, `.dev.vars` or `.wrangler/` file.
- Popularity labels are phase 2; no new copy labels anything by popularity.
- CP export URLs: ingest data PRs that add or change URL-bearing CP values require owner review and do not auto-merge.
