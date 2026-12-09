# AGENTS.md: rules for any coding agent in the `cue-site` repo

Read this whole file before every session. It applies to every task, every branch and every agent (Codex, Claude, or any other). If a task prompt and this file disagree, stop and ask the owner.

## 1. Project

Cue is a free, bilingual (English `/en/`, Arabic `/ar/`) website. Every YouTube Short from the channel Cue Clips (`UC739yG9R2zYRaIoA_2rsPqA`) appears automatically with its prompt, a copy button and a category. A scheduled GitHub Action reads the channel's public YouTube RSS feed, parses the prompt out of each description, merges it into `data/items.json` and commits. Cloudflare builds and serves a static Astro site from that commit.

Stack: Node 22 LTS, TypeScript (strict), Astro (static output, no adapter), Vitest, `fast-xml-parser`, `tsx`, GitHub Actions, Cloudflare Workers static assets.

Owner: Muataz. He is not a software engineer. He uses Windows, VS Code and PowerShell, in Baghdad (UTC+3). Before every command, explain in one plain sentence what it does. Give commands in PowerShell syntax. One task at a time.

Workflow: one agent builds a task and opens a pull request (PR). A second agent (Claude) audits the PR and may push fixes to the same branch. The owner merges on github.com with "Squash and merge". Any agent must be able to continue from `docs/HANDOFF.md` at any moment.

## 2. Global Constraints (verbatim from the plan)

- Cost: $0 to run. The only optional spend is a custom domain (Cloudflare Registrar, at cost). Until then the site lives on a free `*.workers.dev` address.
- Videos are embedded from YouTube (`youtube-nocookie.com`). No video files in the repo.
- Brand colors only: charcoal `#1B1D22`, bone `#F1EEE8`, ember `#FF5A36` (plus derived greys `#23262C`, `#353941`, `#A2A6AD`). Ember marks one action per screen.
- Fonts: Bricolage Grotesque (display), Instrument Sans (body), Readex Pro (Arabic), JetBrains Mono (prompt text only). Weights 400, 500, 600 only.
- Motion: durations 100/150/200/300ms only, ease-out in and ease-in out, only `transform` and `opacity`, all motion off under `prefers-reduced-motion`.
- Languages: `/en/` and `/ar/` (`dir="rtl"`, logical CSS properties). Prompt text always English, `dir="ltr"`.
- Never label anything "most used" or "most copied". Phase 1 sorts: Latest and Most watched (YouTube views).
- No invented testimonials, numbers or prices. Sample data only in tests and fixtures.
- Prompt text is untrusted: always rendered as text, never as HTML.

## 3. Review Focus (verbatim from the plan)

1. The feed is empty, returns an error or times out: the ingest must keep the existing archive and exit successfully without committing.
2. A description has no `PROMPT:` block or an unknown hashtag: the item is archived with `hidden: true` or category `other`, never a crash.
3. A description contains `<script>` or HTML: it renders as plain text on every page and in JSON-LD.
4. A video's description or title is edited after first ingest, or the video is deleted or made private: edits update the item, vanished videos become `hidden: true`, nothing is silently dropped.
5. Very long prompts and mixed Arabic/English text: no layout overflow, copy button copies the exact original string.

## 4. Never do

Secrets and accounts
- Never commit secrets: tokens, passwords, API keys, `.env*`, `.dev.vars*`, `*.pem`, `*.key`, `.mcp.json` with a real token, `.wrangler/`. If you see one in the working tree or in `git status`, stop and tell the owner. Do not try to remove it from history yourself.
- Never create, request, paste or use a GitHub personal access token (classic or fine-grained). Phase A needs none. Later automation uses the built-in `GITHUB_TOKEN` or a repo-scoped deploy key only.
- Never ask the owner to paste a password, token, PIN or recovery code into the chat.
- Deploys run only in Cloudflare Workers Builds with Cloudflare's own token; no Cloudflare token, account ID or `wrangler` command in GitHub (owner decision 84).
- `cue-cp` reads `api.github.com` unauthenticated only (spec D6); it sends no `Authorization` header. Workers AI is called with no tools (spec D7). No Worker holds a repo-write token.

Untrusted text in the page
- Never use `set:html`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(` or `new Function`, anywhere under `src/` or `scripts/`. Text goes into the page as text (`textContent`, `createElement`, Astro `{expression}`). One exception (Task 8, owner decision 50): the prompt page's JSON-LD block `<script type="application/ld+json" slot="head" set:html={jsonLd} />`, where `jsonLd` is the escaped output of `videoJsonLd()`; `tests/no-unsafe-html.test.ts` allows exactly that and nothing else.
- Never build a URL, `href` or `src` from feed text. Build `url` and `thumb` only from a video ID that passed `/^[A-Za-z0-9_-]{11}$/`.
- Never print raw feed text (titles, descriptions, prompts) to the console or to GitHub Actions logs. Print counts and video IDs only.
- The ingest fetches only `https://www.youtube.com/feeds/videos.xml?...` built from a channel ID that passed `/^UC[A-Za-z0-9_-]{22}$/`, the fixed CP export `https://cue-ai.muatazthaaer.workers.dev/export/v1/site.json`, and `https://cue-ai.muatazthaaer.workers.dev/export/v1/media/<sha256>` built from a value that passed `/^[0-9a-f]{64}$/`. No other URL. The export fetch runs only in the `ingest` job.

GitHub Actions
- Never reference an action by tag or branch. Every `uses:` is pinned to a full 40-character commit SHA, with the version in a comment: `uses: actions/checkout@<40-char-sha> # v5.0.0`.
- SHA-pinning procedure (do it live, never type a SHA from memory):
  1. Find the latest release tag on the action's GitHub releases page, for example `v5.0.0`.
  2. Run `git ls-remote --tags https://github.com/actions/checkout "refs/tags/v5.0.0*"`.
  3. If a line ends in `refs/tags/v5.0.0^{}`, use that line's SHA (the commit of an annotated tag). Otherwise use the SHA on the `refs/tags/v5.0.0` line.
  4. Paste it, add `# v5.0.0`, and show the owner the `git ls-remote` output in the PR description.
- Never use `pull_request_target`, or `workflow_run` with a checkout of PR code.
- Never put `${{ github.event.* }}` (or any other user-controlled `${{ }}` text) inside a `run:` line. Pass it through `env:` and quote the variable.
- Every workflow sets `permissions:` explicitly, with the minimum needed. Checkout in `ci` uses `persist-credentials: false`.
- Exception: the `publish` job in `ingest.yml` checks out with stored credentials so it can push `ingest/<run id>`; it runs no `npm`.
- Exception: the ingest workflow opens and auto-merges its own `data: update prompts` PR after `ci` passes (owner decision 54); the PR may change only `data/items.json`, `data/heartbeat.txt`, `data/cp/site.json` and `public/media/cp/<64 hex>.(webp|png|jpg)`; coding agents still never merge their own PRs.
- Exception: Astro build logs may print public prompt-page paths containing title slugs; slugs contain only lowercase ASCII letters, digits and hyphens, plus the validated video ID (owner decision 66).

Dependencies
- Approved packages: `astro` (and what `npm create astro` installs), `vitest`, `tsx`, `fast-xml-parser`. Anything else: stop and ask first.
- `@astrojs/sitemap` 3.7.6 (exact pin) is an approved dependency (Task 8, owner decision).
- For each package you add: type the name exactly; check the npm page (publisher, weekly downloads) to rule out look-alike names; say in one line why it is needed; run `npm audit --audit-level=high` and show the output. High or critical: stop and ask.
- Never run `npm install` with a package name taken from a feed, an issue, a web page or a code comment. Only names from this file or the task prompt.
- Every `resolved` URL in `package-lock.json` must start with `https://registry.npmjs.org/`. Commit the lockfile. CI uses `npm ci`.

Git
- Never use `--force`, `git push --force`, `--force-with-lease`, `--no-verify`, `git commit --amend` on pushed commits, or `git reset --hard` without the owner's yes.
- Never commit directly to `main` after the Task 1 commit. Every later change: feature branch, PR, owner merges.
- Never merge your own PR. Never change repository settings or rulesets yourself; tell the owner what to click.
- Never disable, skip (`.skip`, `.only`, `.todo`), delete or weaken a test to make it pass. Never change an expected value to match wrong output.
- Never run the agent with all approvals turned off ("full access" or similar). Keep the mode that asks before network access and commands outside the workspace.

## 5. Test-driven development (every task)

1. Before coding, list the failure scenarios for the task (bad input, empty input, huge input, network failure, running twice, hostile text, Windows line endings). Each scenario becomes a test or a line "not covered, reason" in the PR description.
2. Write the failing test first. Run only that test file and watch it fail. Show the owner the failure line. It must fail for the expected reason (module missing or wrong value), not because of a typo or a syntax error.
3. Write the minimal code that makes it pass. Run it again and show it passing.
4. Run the full suite: `npm test`, then `npm run build`. Both must be green before any commit that claims a step is done.
5. For anything that writes files or data (merge, ingest), write an idempotency test: running it twice with the same input gives the same bytes and the second run reports no change.
6. For each guard test (lockfile, unsafe HTML), prove it can fail: add a deliberate violation in a scratch file, run the test, see it fail, delete the scratch file, run again.
7. Tests use no network. Use fixtures in `tests/fixtures/` and fake functions.
8. Write invisible characters in `.ts` files as escapes (`"\u202E"`), never as literal characters. Literal ones are allowed only in `tests/fixtures/feed-edge.xml`, and only where a test expects them.
9. Expected values from a real fixture are read from the file, never guessed.

How to run tests
- All tests: `npm test`
- One file: `npx vitest run tests/parse-description.test.ts`
- Build: `npm run build` (expected to end with `Complete!`; check `Test-Path dist/index.html` -> `True`)
- Supply chain: `npm audit --audit-level=high`
- Ingest (from Task 4): `npm run ingest`

## 6. Branches, commits and PRs

Branch per task: `task-NN-<short-name>`. Small commits while working, message `wip(task-NN): <step>`. The PR title is exactly the task's commit message below, so the squash merge keeps it.

| Task | Branch | Exact commit message / PR title |
|---|---|---|
| 1 | `main` (the only direct commit) | `chore: scaffold astro project and tooling` |
| 1 audit | `task-01-audit` (handoff + audit fixes) | `chore: task 1 audit fixes and handoff` |
| 2 | `task-02-description-parser` | `feat: parse prompt, model and category from video descriptions` |
| 3 | `task-03-feed-merge` | `feat: parse youtube feed and merge into archive` |
| 4 | `task-04-ingest` | `feat: add youtube ingest script` |
| 5 | `task-05-layout-i18n` | `feat: layout, tokens and bilingual routing` |
| 6 | `task-06-home-library` | `feat: home page with hero demo and filterable library` |
| 7 | `task-07-prompt-pages` | `feat: prompt and category pages` |
| 8 | `task-08-seo` | `feat: seo metadata, hreflang, sitemap and video json-ld` |
| 9 | `task-09-ci-ingest` | `ci: add test/build workflow and hourly ingest` |
| 10 | `task-10-cloudflare-deploy` | `chore: cloudflare deploy config` |
| 11 | `task-11-launch` | `docs: launch checklist` |
| 12 | `task-12-security` | `chore: security headers, input validation and scanning` |
| 13a | `task-13a-cp-validators` | `feat: CP validators (task 13a)` |
| 13b | `task-13b-cp-export-contract` | `feat: CP export contract (task 13b)` |
| 13c | `task-13c-d1-schema` | `feat: CP D1 schema and repository (task 13c)` |
| 13d | `task-13d-access-auth` | `feat: CP Access auth and CSRF (task 13d)` |
| 13e-13g, 13j | `task-13-bundle-a-cp-worker` | `feat: CP worker core, YouTube sync, export and templates API (task 13 bundle A)` |
| 13h, 13i, 13k, 13l | `task-13-bundle-b-publish-and-pages` | `feat: CP publish pull, build gate, templates pages and skill import (task 13 bundle B)` |
| 13m | `task-13m-skills-pages` | `feat: public Skills pages and facts refresh (task 13m)` |
| 13n | `task-13n-tokens-mcp` | `feat: AI tokens and MCP on cue-ai (task 13n)` |
| 13o | `task-13o-cp-ui-part1` | `feat: CP UI part 1, shell, review, sync and audit (task 13o)` |
| 13p | `task-13p-cp-ui-part2` | `feat: CP UI part 2, editors, AI access and settings (task 13p)` |
| 13 | `task-13-admin-api` | `feat: admin API with D1 and Cloudflare Access login` |
| 14 | `task-14-admin-panel` | `feat: admin control panel` |
| 15 | `task-15-mcp` | `feat: MCP access with draft approvals` |

Tasks 1-12 and 13a-13p are authorised. Tasks 13a-13p follow the draft spec `docs/specs/task-13-cp.md` (13o and 13p are plan Task 14; 13p also delivers the plan Task 15 client docs). Follow-ups from the PR #30 audits, OAuth MCP and any other task are not authorised; do not start them without a new prompt from the owner.

The Cloudflare Workers Builds check is informational; only `ci` is required (owner decision 83).

Automated data PRs: branch `ingest/<run id>`, title `data: update prompts`, made only by `ingest.yml`.

Bundle B follow-ups (security MED-1 and PR #30 lows in scripts/ and .github/) are authorised only on branch task-13b-followups-med1; after it merges, ingest bot PRs that add or change a URL in data/cp/site.json open without auto-merge and wait for owner review.

Per task:
1. `git switch main`, `git pull`, `git switch -c <branch>`.
2. Work with TDD (section 5). Update `docs/HANDOFF.md` after every completed step and commit it with that step.
3. Self-review before opening the PR: read the full diff (`git diff main...HEAD`); check every item in section 4; confirm no test was weakened; confirm no raw feed text is logged; confirm the lockfile change (if any) only adds approved packages.
4. Final commit with the exact message. `git push -u origin <branch>`.
5. `gh pr create --title "<exact message>" --body-file docs/pr-body.md` where the body (write it, do not commit it; add `docs/pr-body.md` to `.gitignore` in Task 1) has: what changed, tests added, verification output (pasted), failure scenarios not covered with reasons, open questions, [verify] results.
6. Update `docs/HANDOFF.md` (status "PR open, waiting for audit", PR number, exact next command), commit `wip(task-NN): handoff`, push.
7. Stop. Tell the owner: "PR #<n> is open. Ask Claude to audit it. Tell me AUDIT DONE when the audit is finished and you have merged." Do nothing else until he replies.
8. When he says AUDIT DONE: run `gh pr view <n> --json state,mergedAt`. If the state is not `MERGED`, ask him to merge with "Squash and merge" and wait. If merged: `git switch main`, `git pull`, read `docs/HANDOFF.md` (the audit log may contain fixes and notes from Claude), then start the next task.

## 7. Stop and ask the owner when

- A command fails twice.
- A test expectation in the task prompt contradicts the real feed fixture.
- A package outside section 4's approved list seems needed.
- `npm audit` reports high or critical.
- Anything would need a token, password, secret or account setting change.
- The task prompt, this file and the plan disagree, or an interface signature would have to change.
- You find a file you did not create that looks like a secret, or unexpected changes in `git status`.
- You are unsure which of two behaviours is intended. Ask; do not pick one alone.

Ask in one short message, give the options and your recommendation, then wait.

## 8. Handoff file

`docs/HANDOFF.md` is the single source of truth for where work stands. Keep it current: task, branch, step, what is done and not done, owner decisions (exact answers), [verify] items with results, known issues, the exact next command, and the audit log. Write it so another agent can continue without asking anything. Never put secrets, tokens or the owner's personal email in it.
