# HANDOFF

Copy this file to `docs/HANDOFF.md` in the `cue-site` repo. Every agent updates it after every completed step. Any model must be able to continue from this file alone, together with `AGENTS.md` and the task prompt.

Last updated: 2026-12-14 (UTC+3) by Codex, B96 D1 query budget (fix/b96-d1-query-budget).

## 1. Where we are

| Field | Value |
|---|---|
| Phase | B96 D1 query budget, P4 |
| Current task | Keep cue-cp sync and cue-ai export under 50 D1 queries per invocation |
| Branch | `fix/b96-d1-query-budget`, base `4439f8d`, worktree `E:\Cue Clips Website\cue-site-b96` |
| Step | P4 pushed after owner-approved load check and full G3; final report to owner |
| Status | P1-P4 pushed; G3 passed. Claude opens the PR; no PR action by Codex. Next command for Claude: `git log --oneline 4439f8d..fix/b96-d1-query-budget`. |
| PR | none yet; Claude opens it |
| Agent | Codex, B96 builder; one agent in this worktree |
| PR body and squash message | Final section 11 report; no PR action by Codex |
| Task prompt | CODEX-TASK-B96-D1-QUERY-BUDGET.md (verified SHA256), owner amendments 1 and 2 |
| Previous | Main `4439f8d`, PR #42 |

## 2. Done in this task

- [x] Step 0: verified Task 2 PR #2 merged as `551be90`, fast-forwarded `main`, read the merged audit commits, and created `task-03-feed-merge`.
- [x] Task 2 audit: Claude added coverage for C1 controls and U+2028/U+2029 around marker lines, then fixed marker matching; merged commits `eb30661` and `ee04ad3` (audit log in section 9).
- [x] Task 3 failure scenarios identified: malformed/empty/garbage XML, DOCTYPE/ENTITY, invalid IDs, hostile thumbnails, missing prompts/statistics, entity double-decoding, invisible title controls, feed failure, empty incoming feeds, edited title/prompt fields, vanished items inside/outside the date window, reappearing videos, stable sorting, and idempotent merges.
- [x] Step 1: captured the real uploads fixture with 13 entries; first ID `mQK7ZMZd8vw`, first views `24`; descriptions and statistics present; views are under `media:community/media:statistics/@views`; thumbnail hosts are `i1`-`i4.ytimg.com`.
- [x] Step 1: Shorts-only feed works with 13 validated IDs identical to uploads. Owner's prior answer selects it for Task 4.
- [x] Step 2: added seven-entry `feed-edge.xml` sample fixture for missing prompt, script text, once-decoded title, invalid ID, hostile thumbnail, Arabic bidi control, and missing statistics.
- [x] Step 3: wrote failing feed and merge suites covering all specified behavior plus empty incoming and stable-field preservation.
- [x] Step 4: focused run failed as expected because `src/lib/parse-feed` and `src/lib/merge-items` do not exist.
- [x] Step 5: verified `fast-xml-parser` 5.12.1 (`NaturalIntelligence/fast-xml-parser`, maintainer amitgupta, about 99M weekly downloads), installed the exact approved name, and confirmed `npm audit --audit-level=high` found 0 vulnerabilities.
- [x] Step 5: implemented shared text cleaning, strict XML validation and entity handling, validated-ID URL construction, stable Item key order, immutable merge updates, vanished-window hiding, stable sorting, and idempotency.
- [x] Step 6: focused feed/merge suites passed 23 tests. Full suite passed 6 files/58 tests; build ended `Complete!`; output exists; audit found 0 vulnerabilities; whitespace check passed.
- [x] Step 6: added explicit long mixed Arabic/English prompt merge and JSON round-trip coverage. Optional standalone `tsc` check was unavailable locally; no unapproved dependency was added.
- [x] Step 7: reviewed the complete branch diff and dependency lockfile, found no secrets or unsafe logging, pushed the branch, and opened PR #3 with the exact required title and verification body.
- [x] Task 3 audit: owner applied Claude's six audit commits, 75 tests and build passed, branch pushed, CI passed, and PR #3 squash-merged as `3d8ec41`.
- [x] Task 4 setup: created fresh `task-04-ingest` from updated `main` after verifying PR #3 merged.
- [x] Independent live feed recheck: fetched uploads and Shorts feeds again; each had 13 validated IDs, the sets were identical, and there were zero IDs unique to either feed.
- [x] Closed section 7 Unicode-space issue with a failing test then Unicode `White_Space` hashtag-line matching.
- [x] Closed numeric-reference issue with failing decode-once tests, disabled parser entity processing, and one explicit XML named/numeric entity pass; double-encoded references remain encoded.
- [x] Closed text-date issue with a failing mixed-offset test and instant-based merge sorting/window comparisons.
- [x] Mitigated recent dependency risk with a failing policy test and exact `fast-xml-parser` pin `5.12.1`; lock integrity and audit remain green.
- [x] Open-item verification: focused 4 files/77 tests passed; full suite 6 files/79 tests passed; build complete; audit 0 vulnerabilities; diff check passed.
- [x] Step 1: documented all required ingest/CLI failure scenarios and coverage plans in ignored `docs/pr-body.md`.
- [x] Step 2: added `data/channels.json` with the owner-selected Shorts feed and LF-terminated empty `data/items.json`.
- [x] Step 3: wrote `tests/ingest.test.ts` covering rejected/empty/HTML/truncated/oversized feeds, successful and repeated runs, stable LF serialization, exact Shorts URL, invalid/multiple channels, views-only policy, malformed local files, feed warnings, stale tmp replacement, exclusive locking, and log privacy.
- [x] Step 4: focused ingest run failed as expected: `Cannot find module '../scripts/ingest'`.
- [x] Step 5: implemented validated Shorts URL construction, bounded/retried fetching, safe feed-failure handling, stable serialization, views-only daily policy, local JSON validation, exclusive locking, atomic replacement, and count-only CLI output.
- [x] Step 5: focused ingest suite passed 30 tests, including HTTP 404/429/500, timeout/network/redirect errors, 1 s/2 s retry waits, the 2 MB streaming bound, UTC-hour policy, CLI isolation, and log privacy.
- [x] Step 6: full suite passed 7 files/109 tests; build completed with `dist/index.html`; audit found 0 vulnerabilities.
- [x] Step 6: first real ingest wrote 13 items; second run reported no changes; `data/items.json` was the only changed data file.
- [x] Step 6: live uploads and Shorts feeds independently rechecked at 13 validated IDs each with identical sets and zero unique IDs on either side.
- [x] Step 6: sampled IDs `mQK7ZMZd8vw`, `MHzZEPYSvZU`, and `HsPsZrTG8-U`; all three canonical URLs resolved through YouTube oEmbed with HTTP 200 and author `Cue Clips`.
- [x] Step 6 finding: both live feeds currently contain 13 description elements but zero `PROMPT:` markers, so all 13 ingested records are correctly hidden with empty prompts under the agreed rules.
- [x] Step 7: owner approved committing the filled public archive. Added a shared immutable visibility filter and a guard suite that validates all 13 normalized records, proves all are filtered, builds the site, and proves no hidden video ID appears anywhere in `dist`.
- [x] Step 8: committed the filled archive and guard, pushed `task-04-ingest`, and opened PR #4 with the exact required title and completed verification body.
- [x] Task 5 Step 0: verified branch, merged PR #4, Node 22, and all eight owner-supplied reference assets; recorded all nine default decisions and the failure-scenario plan.
- [x] Task 5 Step 0: authorized Tasks 1-5 in `AGENTS.md`, ignored `docs/ref/`, and preserved all Task 4 section 7 notes.
- [x] Task 5 Step 1: i18n suite failed first because `src/i18n/en.json` was missing, then passed 12 tests after adding exact-key ASCII dictionaries, own-property translation lookup, language/path helpers, and approved social constants.
- [x] Task 5 Step 1 verification: full suite passed 9 files/152 tests and the production build ended `Complete!`.
- [x] Task 5 Step 2: verified all four exact Fontsource Variable packages report current version `5.3.0`; used `npm pack` only, copied the four specified WOFF2 files and OFL licences, and made no dependency or lockfile change.
- [x] Task 5 Step 2: token suite failed first on missing `tokens.css`/`fonts.css`, then passed 6 tests after adding approved color/type/space/motion tokens, four local font faces, logical base styles, focus treatment and reduced-motion rules.
- [x] Task 5 Step 2 verification: full suite passed 10 files/158 tests and the production build ended `Complete!`.
- [x] Task 5 Step 3: source/dist suites failed first because components, `/en/`, `/ar/`, redirect and built fonts were missing; after implementation both focused suites passed 14 tests.
- [x] Task 5 Step 3: added CSP-safe Base/Header/Footer/LangLink/SocialIcon/BackToTop components, external back-to-top module, minimal bilingual pages, Astro i18n/build settings, responsive logical CSS, Cue mark/favicon, and script-free root redirect.
- [x] Task 5 Step 3 guard proofs: temporary `Scratch.astro` failed on hardcoded `Hello` and `style="x"`, then passed after removal; temporary public JS containing `most used` failed the dist guard, then all 9 dist tests passed after removal.
- [x] Task 5 Step 4: full suite passed 12 files/172 tests; standalone build ended `Complete!`; audit found 0 vulnerabilities.
- [x] Task 5 Step 4 dist checks: `/en/`, `/ar/` and root redirect exist; Arabic is RTL; no inline style/event/script, banned copy, external font host or source map; exactly four WOFF2 files ship.
- [x] Task 5 Step 4 source check: no non-ASCII text outside the four binary fonts and the pre-existing feed fixtures explicitly allowed by `AGENTS.md`.
- [x] Task 5 Step 5: owner checked `/en/` and `/ar/` in Chrome at 390, 820 and 1440 px; responsive layout, sticky header, RTL mirroring, responsive follow label, keyboard flow, focus treatment, reduced motion, no-JS fallback, same-host network requests, approved social URLs and Arabic wording all passed with no blocking issue.
- [x] Task 5 Step 6: reviewed the complete diff and never-do rules; whitespace clean; no test weakened; hidden-item test, dependencies, lockfile, parsers, ingest, data and workflows unchanged; `docs/ref/` untracked; no unsafe API or secret found.
- [x] Task 5 Step 7: pushed `task-05-layout-i18n` and opened PR #5 with the exact required title and completed review body.
- [x] Task 5 audit: applied all six audit commits, passed 13 files/183 tests and the production build, pushed, and owner squash-merged PR #5 as `d3db4e1`.
- [x] Task 6 Step 0: verified `main` at `d3db4e1`, PR #5 merged, Node v22.23.5, both prototype references present, created `task-06-home-library`, and recorded all thirteen approved defaults.
- [x] Task 6 Step 1: focused tests first failed on missing `library`, `paths` and `format` modules; implemented immutable hidden-safe filtering, deterministic instant/view sorting, safe slugs, localized paths and compact Latin-digit view formatting; 25 focused tests, 208 full-suite tests and build passed.
- [x] Task 6 Step 2: extended the exact i18n contract, observed the required missing-key failure, then added approved English and Arabic home, library, video and FAQ copy; the focused suite passed 13 tests.
- [x] Task 6 Step 3: enabled Astro's Container API config after the existing 208-test suite passed; added the exact hostile sample fixture, shared HTML allowlist, bilingual render contracts, static hero/library/cards/video facade/FAQ, responsive home styles and the real-data page composition; 15 focused tests and the production build passed.
- [x] Task 6 Step 4: script tests first failed on the three missing browser modules and the absent resize listener; implemented validated existing-node library filtering/sorting, bounded 100 ms hero typing with reduced-motion handling, strict click-to-load no-cookie frames, and passive scroll/resize back-to-top updates; 37 focused render/script tests and the production build passed.
- [x] Task 6 Step 5: extended dist media/URL/home/script policy, the single archive-import boundary and ember-selector allowlist; fixed hardcoded FAQ text, one-import script blocks and approved numeric weights; proved all four guards fail on temporary external media, archive import, second ember selector and hidden-item leak mutations, deleted each scratch, then passed 48 focused tests.
- [x] Task 6 Step 6: full suite passed 20 files/248 tests, production build ended `Complete!` with 3 pages, `hidden-items.test.ts` stayed byte-for-byte unchanged, audit found 0 vulnerabilities, exact dist scans found no inline/media/banned-copy hits, locale pages contained one ember action each, and `dist/index.html` exists.
- [x] Task 6 Step 7: owner passed real-data EN/AR checks at 390/820/1440 px for responsive layout, empty library, FAQ, RTL, sticky-header library offset, same-origin network and no iframe; owner found the inherited sticky-header `#top` bug, so source/dist regressions were added and the target moved to a zero-height first-body element; owner retested both links in both languages at 390 px and confirmed `scrollY = 0`, focus on `#top`, and the floating control hides again.
- [x] Task 6 Step 8: owner passed sample EN/AR checks at 390/820/1440 px for eight safe cards, hostile/long/mixed text, keyboard chips/sort, exact demo typing, no-JS fallback and click-to-load network behavior; owner found hover zoom still applied under reduced motion and picker controls visible without JS, so failing token/source regressions were added, CSS was fixed, 23 focused tests passed and the owner confirmed both fixes on fresh EN/AR loads; temporary sample data was restored with no archive diff.
- [x] Task 6 Step 9: reviewed the complete source/test diff and never-do list; hardened archive-import and built-JS URL guards, removed stale CSS, found no secrets/unsafe APIs/test weakening/protected-path or dependency changes; final suite passed 20 files/251 tests, build ended `Complete!`, audit found 0 vulnerabilities and final dist scans were clean.
- [x] Task 6 Step 10: committed the final feature, pushed `task-06-home-library`, and opened PR #6 with the exact title and completed review body.
- [x] Task 6 Step 11: updated HANDOFF to PR-open/waiting-for-audit status with the exact next command; no Task 7 work started.
- [x] Task 6 audit: four audit commits applied; PR #6 squash-merged as `d68a957` with the audit fixes.
- [x] Task 7 Step 0: `main` at `d68a957`, PR #6 merged, Node v22.23.5; created `task-07-prompt-pages`; owner answered all twelve questions with the defaults (section 5, decisions 31-42); AGENTS.md now authorises Tasks 1-7.
- [x] Task 7 Step 1: `tests/routes.test.ts` failed first on the missing `src/lib/routes` module; added `routes.ts` (`presentCategories`, `relatedItems`, `promptRoutes` with the case-insensitive slug guard, `categoryRoutes`) and `categoryPath`/`libraryPath`; slug same-title case added (passes already, `slugFor` is from Task 6); full suite 22 files/304 tests and build passed.
- [x] Task 7 Step 2: extended the i18n key contract (14 keys), saw the missing-key failure, added English copy and Arabic (prototype where available, drafts otherwise) as `\uXXXX`; i18n suite 13 tests passed.
- [x] Task 7 Step 3: `tests/prompt-render.test.ts` failed first on the missing `CategoryView.astro`; added `Breadcrumbs`, `PromptView`, `CategoryView`, `prompt.css` and both pages. The render test found that Astro leaves `<` unescaped inside attribute values, so the facade's `aria-label` carried `<script>` from a hostile title (inert, but it trips every inline-script scan on sample data); the title moved into the facade's `sr-only` text (same accessible name) and a test bans `<` inside any rendered attribute. Shared Vite chunk for `video-facade` made the dist module test follow same-folder imports; archive-import allowlist extended to the two new pages. Full suite 23 files/349 tests passed; build `Complete!` with 3 pages and no `dist/en/p`.
- [x] Task 7 Step 4: `tests/copy-prompt.test.ts` failed first on the missing module and the new facade `altKey` case failed on `preventDefault`; added `src/scripts/copy-prompt.ts` (exact `textContent`, success state for 2000 ms with one timer even for overlapping clicks, failure text plus `selectAllChildren`, never throws, no `execCommand`) and the `altKey` ignore; wired the script into the prompt page. Full suite 24 files/362 tests passed; build `Complete!`.
- [x] Task 7 Step 5: new `tokens` (demo `pre` clipped) and `layout-source` (480x360 thumbnails) checks failed first, then the three Task 6 lows were fixed; extended `html-policy` (1 accepted, 4 rejected cases), `layout-source` (copy button hidden, `[hidden]` rule, no `user-select: none`, no head slot), `tokens` (full prompt without scroller, 44 px targets, opacity-only tick inside no-preference) and `layout-dist` (prompt/category folders equal real data, no hidden ID in any dist path, every same-origin link and fragment resolves, per-page ember/pre/language link/module checks with plain loops). All seven prompt-listed mutations failed the named tests and were reverted (PR body). Full suite 24 files/380 tests passed.
- [x] Task 7 Step 6: real data: full suite 24 files/380 tests passed; `hidden-items.test.ts`, fixture, `data/`, `package.json`, lockfile, `slug.ts`, `visible-items.ts`, `library.ts`, `Base.astro`, `scripts/` and `.github/` unchanged against `main`; build `Complete!` with 3 pages; audit 0 vulnerabilities; inline/media and banned-copy scans empty; the canonical/robots scan hits only the pre-existing Task 5 root redirect `dist/index.html`; `dist/{en,ar}/{p,c}` absent; non-ASCII only in the four fonts and the two feed fixtures.
- [x] Task 7 Step 7 (automated part): `astro preview` on real data served `/en/` and `/ar/` with 200 and `/en/p/x/`, `/en/c/ugc/`, `/ar/c/ugc/` with 404. Browser checks (layout, network tab) not run: the build agent had no browser.
- [x] Task 7 Step 8 (automated part): with `tests/fixtures/items.sample.json` copied over `data/items.json` the whole suite passed 24 files/380 tests (including `hidden-items` and the non-empty `layout-dist` branches); build `Complete!` with 31 pages (8 prompt pages and 6 category pages per language); one `btn-ember` on every prompt and home page, none on category pages; scans clean; no hidden ID in any dist file or path; three dist mutations (broken `#library` fragment, copy script on a category page, prompt page built for hidden items) failed `layout-dist`/`hidden-items`. Preview served prompt and category pages with 200 and an unknown slug with 404. `git restore data/items.json`; archive has no diff. Browser checks (390/820/1440 px, paste into Notepad, Narrator, keyboard, reduced motion, JavaScript off, network) are still owed by the owner.
- [x] Task 7 Step 9: reviewed the full diff and never-do list: no unsafe API, no URL from feed text, no new dependency, no test removed or weakened (removed lines are the planned allowlist extension, the dist module reader now also follows same-folder chunk imports, and the facade event fake gained `altKey`), `docs/ref/` untracked.
- [x] Task 7 Step 11: HANDOFF set to PR-open/waiting-for-audit with the exact next command; no Task 8 work started.
- [x] Task 8 Step 0: worktree from `origin/main` `498ab27`; `npm ci`; baseline 24 files/385 tests passed; build `Complete!` with 3 pages (all 13 real items hidden).
- [x] Task 8 Step 1: AGENTS.md now authorises Tasks 1-8; HANDOFF sections 1-4 corrected (Task 7 merged as PR #7).
- [x] Task 8 Step 2: tests written first and seen failing for the right reason: missing modules (`src/lib/jsonld`, `src/lib/seo`, `src/lib/site-url.mjs`), missing `og.imageAlt` key, no head slot on the prompt page, no `path` prop on `Base`.
- [x] Task 8 Step 3: `src/lib/site-url.mjs` (`DEFAULT_SITE_URL`, `siteUrl`), `src/lib/seo.ts`, `src/lib/jsonld.ts`, `Base` (required `path`, canonical, hreflang en/ar/x-default, Open Graph, `twitter:card`), the three pages pass `path`, the prompt page adds JSON-LD through the head slot, `astro.config.mjs` (`site`, `@astrojs/sitemap` 3.7.6 with i18n and a root filter), `src/pages/robots.txt.ts`, `public/og-default.png` (1200x630, 13.6 KB), `og.imageAlt` EN/AR, policy-helper exemptions, unsafe-HTML guard exception for the one JSON-LD block.
- [x] Task 8 Step 4: 28 files/518 tests passed; build `Complete!` (3 pages plus `robots.txt`, `sitemap-index.xml`, `sitemap-0.xml`, `og-default.png`); audit 0 vulnerabilities; built `/en/` and `/ar/` heads checked by hand. Same suite also passed with `SITE_URL=https://cue-site.example.workers.dev/`; `SITE_URL=http://...` fails the build on purpose.
- [x] Task 8 Step 5: sample data over `data/items.json`: 28 files/518 tests passed; 31 pages (16 prompt, 12 category, 2 home, 1 root); 16 JSON-LD blocks, all parse, none contains `<`; 121 canonical/hreflang links, 0 missing targets; sitemap 30 URLs (root excluded); 0 hidden-ID hits; `git restore data/items.json`, archive has no diff.
- [x] Task 8 mutation proofs: 16 mutations, all caught after two test fixes (PR body table).
- [x] Task 8 Windows fix: `seo-head` failed 30/31 on Windows because the Astro container writes hoisted-script `src` as an absolute filesystem path (`E:/...`; on Linux `/home/...` passed the same-origin rule by accident). The policy now rejects any unbundled `.astro?` src; the test-only `normalizeContainerScripts` rewrites only `<this checkout>/src/**.astro?astro&type=script&index=N&lang.ts` in container HTML (dist stays strict); reproduced with a Windows-style root, 7 helper mutations caught; 28 files/544 tests pass on real and sample data. The build warning `Could not render `` from route `/`` already exists on `main` `498ab27` (i18n root redirect vs `src/pages/index.astro`), not from Task 8.
- [x] Task 8 Windows fix 2: on the owner's PC (`E:/Cue Clips Website/cue-site`) `seo-head` failed 543/544 because its "foreign" Windows root was that exact path, so the default root (`PROJECT_ROOT`) normalised it and `toThrow()` failed (Linux passed only because the roots differ). The foreign root is now picked from `D:/other checkout/cue-site`/`F:/another checkout/cue-site` and asserted different from (and not nested in) `PROJECT_ROOT`, case-insensitively; new helpers `projectRootFrom(url, { windows })` and `containerScriptNormalizer(root)` simulate the owner's checkout on Linux (root derived from `file:///E:/Cue%20Clips%20Website/cue-site/...`, `E:`/`e:`/URL-encoded spaces, every page rendered under it passes; a foreign root still fails). Old test reproduced the owner failure with `PROJECT_ROOT` forced to `E:/Cue Clips Website/cue-site`; with `PROJECT_ROOT` forced to the owner, `D:/other checkout/cue-site` or `d:/Other Checkout/cue-site`, every container test passes except the one that reads real container output. Audit of Task 8 tests found no other checkout-path assumption. 28 files/579 tests pass on real and sample data; build passes.
- [x] Task 8 completion: owner approved the dependency and JSON-LD decisions, applied the fixes and audit, CI passed, and PR #8 squash-merged as `eddf1ea`.
- [x] Task 9 Step 0: verified `main` at `eddf1ea`, PR #8 merged, Node v22.23.5, baseline 28 files/579 tests and production build green; confirmed live ruleset 27892987 is active on the default branch with PR-only squash merges, required `ci`, no force push/deletion and no bypass actors; created `task-09-ci-ingest` and recorded all seventeen approved defaults.
- [x] Task 9 Step 1: heartbeat/artifact suites first failed on the two missing modules; implemented UTC/idempotent heartbeat writing and a Node-built-ins-only validator/CLI for changed paths, normalized item bytes, heartbeat bytes and artifact directories; generated LF-only `data/heartbeat.txt` (`2026-11`); focused 2 files/22 tests, full 30 files/601 tests and production build passed (`Complete!`, 3 pages); Windows symlink rejection executed and passed.
- [x] Task 9 Step 2: workflow-policy suite first failed on missing `tests/helpers/workflow-policy`; implemented CRLF-normalized line/indent helpers and fixed-code checks for action pins/allowlist, triggers, permissions, expressions, output channels, forbidden env/secrets, concurrency/timeouts, unsafe commands, checkout credentials and stop-command wrapping; focused 1 file/12 tests, full 31 files/613 tests and production build passed (`Complete!`, 3 pages).
- [x] Task 9 Step 3: real CI tests first failed on missing dispatch, concurrency, timeout, version output, blocking audit and stop-command wrappers; added exact PR/push/manual triggers, read-only permissions, PR-aware cancellation, 15-minute timeout, Node/npm version output, `npm ci`, blocking high audit and random-token output-command suspension around tests/build; focused 1 file/19 tests, full 31 files/620 tests and production build passed (`Complete!`, 3 pages); required job name `ci` and existing pins remain unchanged.
- [x] Task 9 Step 4: official latest releases were `actions/upload-artifact` v7.0.2 and `actions/download-artifact` v8.0.2; live tags resolved to `cf430e030ddbb5b0abf93d22962f4752f3646cd9` and `9000827ccba6bdab643e8b6fd33ac0654aef8333`. Real ingest tests first failed because `ingest.yml` was absent; implemented hourly/manual serialized read-only ingest plus artifact handoff and write-only publish with fixed warnings/summaries, stale-PR guard, exact bot branch/commit/PR, auto-merge and explicit CI dispatch; focused 1 file/31 tests, full 31 files/632 tests and build passed (`Complete!`, 3 pages).
- [x] Task 9 Step 5: added a real all-workflows policy assertion and proved the guards by isolated mutations: an extra workflow and an unpinned action were rejected; a direct event expression in `run`, `CUE_DATA_DIR`, a checkout without `persist-credentials: false`, `git add -A`, and a missing stop-command opener all failed the workflow suite; a widened `data/channels.json` artifact allowlist and local-time heartbeat month both failed their focused suites. Every mutation was reverted, and the clean focused run passed 3 files/54 tests.
- [x] Task 9 Step 6: full suite passed 31 files/633 tests; the protected-file diff against `main` was empty; production build ended `Complete!` with the expected root warning and 3 pages; audit found 0 vulnerabilities; action scan showed only the four allowlisted actions with 40-hex pins and version comments; forbidden-pattern and non-ASCII scans produced no output.
- [x] Task 9 Step 7: commit-range secrets scan found no secret-like additions, token, key or environment file; the only email is the public GitHub Actions bot noreply identity required for automated commits.
- [x] Task 9 Step 8: reviewed the complete diff and every never-do rule; no test was weakened, skipped or focused-only; no raw feed text is logged; no unsafe HTML/API or dynamic command construction was added; no dependency, lockfile, real archive, source or ingest implementation changed; only preserved user-owned patch/PR artifacts remain untracked. Replaced the stale ignored PR draft with the complete Task 9 evidence and owner post-merge checklist.
- [x] Task 9 Steps 9-10: pushed `task-09-ci-ingest`, opened PR #9 with the exact title and completed body, and verified the PR-triggered hardened `ci` passed all steps in 29 seconds (run `45587811697`). No ingest run occurred before merge; GitHub cannot address the new workflow by filename until it exists on the default branch, so the first definitive platform validation of `ingest.yml` is the required post-merge manual run.
- [x] Task 9 Step 11: set HANDOFF to PR-open/waiting-for-audit, closed the Task 9 UTC-hour and workflow-override requirements and their Task 4 audit rows, retained the lock-file and fsync lows, and recorded Tasks 10-12 follow-ups.
- [x] Task 9 audit/merge: Claude added 12 tests and fixes for fork-PR blocking, dash-form actions, `.yaml` workflows, exact permissions, YAML block variants, expression parsing, stop-command ordering/tokens, trigger forms, token placement, stale/exit guards, symlink testing, bash-only shells and CRLF workflow reads; 31 files/645 tests passed; PR #9 squash-merged as `f519581`.
- [x] Task 9 Step 12: repository settings were already correct (read-only default workflow permission, Actions may approve PRs, auto-merge on, delete merged branches on). Manual run `45609164336` on `main` passed in 17 seconds: `ingest: no changes`, `heartbeat: no change`, no emitted feed warning, changed-data steps and `publish` skipped, and no ingest PR was created.
- [x] Task 9 live failure diagnosis: scheduled run `45706368108` created PR #11 and dispatched CI run `45706480058`; CI passed on PR #11's exact head SHA, but PR status rollup stayed empty and auto-merge remained blocked. GitHub's official required-check troubleshooting documentation confirms `workflow_dispatch` job checks do not appear on a PR or satisfy ruleset checks. Later scheduled run `45753344625` correctly failed the stale-PR alarm.
- [x] Task 9 required-check fix: added a fail-closed run validator/payload builder, `checks: write` only in publish, a bridge that dispatches/waits/validates exact CI then creates the `ci` check through the GitHub Actions app, and stale-PR repair using the same path. Publish timeout is 20 minutes; raw commit statuses are forbidden. Focused 2 files/50 tests and full 32 files/651 tests passed; build complete; audit 0; protected diff and scans clean. Codex Security diff scan `9e031cc0-24aa-4bbe-9014-15bd62d9d76d` completed with zero findings across the six fix files; no live token mutation was performed.
- [x] Task 9 required-check fix PR: pushed `task-09-fix-ci-status`, opened PR #12, and its PR-attached required `ci` check passed on exact head SHA `b8a768f2a3214d769707dc59f87b39852c1aadb6` in 20 seconds.
- [x] Task 9 required-check audit/merge: Claude added four audit commits plus HANDOFF, CI passed, and PR #12 squash-merged as `7e87aa3`; the owner-authorized cleanup deleted leftover remote branch `ingest/45706368108` after verifying its exact merged head.
- [x] Task 10 Step 0: verified `main` at `7e87aa3`, Node v22.23.5, allowed bot PR #13 open, baseline 32 files/659 tests and production build green; archive has 14 items, all hidden.
- [x] Task 10 Step 0 live checks: ruleset 27892987 still requires only `ci` from GitHub Actions integration 15368 with squash-only PR merges and no bypass; Wrangler latest is 4.168.0, published 2026-11-24 by Cloudflare; official Cloudflare docs reconfirm static assets, custom 404, automatic trailing slashes and `.node-version` overrides.
- [x] Task 10 owner decisions: all defaults approved; public origin `https://cue.muatazthaaer.workers.dev`; no paid domain; end-to-end visible-prompt test deferred to Task 11; Arabic alt text, share image and JSON-LD exception remain open.
- [x] Task 10 Step 1 TDD: deploy-config suite first failed on missing `wrangler.jsonc`, `.node-version`, `_redirects`, the real origin and `assertDeploySite`; after implementation 1 file/5 tests passed. Full suite passed 33 files/664 tests; build `Complete!`; public/dist redirect SHA-256 values match.
- [x] Task 10 Step 1 implementation: exact static Worker config (`cue`, 2026-11-26 compatibility date, workers.dev/previews on, auto trailing slash, 404-page), Node 22 selector, root 301, real default origin and fail-closed Workers-build origin guard; no dependency or workflow change.
- [x] Task 10 Step 2 TDD: headers suite first failed only because `public/_headers` was absent; after adding the exact approved rules, 1 file/5 tests passed. Full suite passed 34 files/669 tests; build `Complete!`; public/dist header SHA-256 values match.
- [x] Task 10 Step 2 coverage: exact raw and parsed CSP, no unsafe/hash/nonce/wildcard/http sources, exact security/HSTS/Permissions-Policy, facade-derived iframe features, immutable hashed assets, CRLF parsing, malformed ordering, and built HTML/CSS resource compatibility.
- [x] Task 10 Step 3 TDD: the new not-found suite first failed all three tests because `dist/404.html` was absent. The first implementation run exposed a real page-wide `hreflang` mismatch from the shared language switch; a default-on component option now removes it only on the 404 page, and the focused 3-test suite passes.
- [x] Task 10 Step 3 implementation: added one bilingual English-shell/Arabic-block `404.astro`, five keys in both sorted dictionaries (Arabic as `\uXXXX`), noindex, links to both locale homes, exactly one ember library action, no canonical/hreflang/OG/JSON-LD, and an explicit sitemap exclusion.
- [x] Task 10 Step 3 verification: i18n plus 404 suites passed 16 tests; standalone build completed with `dist/404.html` and only the known root-route warning. Two full runs hit unrelated transient Windows subprocess timeout caps (hidden-item build, then ingest CLI); each affected behavior passed alone unchanged, no timeout/test was weakened, and the clean exact `npm test` rerun passed 35 files/672 tests.
- [x] Task 10 Step 4 TDD: six new workflow-policy cases first produced exactly two expected failures because Cloudflare credential names and Wrangler deploy commands were not guarded; all 45 existing cases passed in the red run.
- [x] Task 10 Step 4 implementation: the shared policy now reports `forbidden-workflow-env` for `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `CF_API_TOKEN`, and `forbidden-command` for direct, `npx`, `--yes` and version-pinned Wrangler deploy invocations. No workflow changed.
- [x] Task 10 Step 4 verification: focused workflow suite passed 47/47, exact full suite passed 35 files/672 tests, and production build completed with four pages and only the known root-route warning.
- [x] Task 10 Step 5 guard proofs 1-3: adding `'unsafe-inline'` failed two exact CSP checks; changing the root 301 to 302 failed the exact redirect check; removing `not_found_handling` failed the exact Wrangler object check. Each mutation was reverted before the next.
- [x] Task 10 Step 5 guard proof 4 found a real gap: with `DEFAULT_SITE_URL` mutated to the placeholder, `WORKERS_CI=1 npm run build` incorrectly succeeded because the guard compared only with the mutable default. Added a failing in-memory mutation regression, then made the placeholder independently undeployable; the repeated exact build fails during config load with `SITE_URL not deployable` and exit 1. The environment and real origin were restored.
- [x] Task 10 Step 5 guard proofs 5-7: `style="x"` on the 404 page failed source safety naming that file; a scratch workflow failed both the exact-directory and `forbidden-command` checks; Node selector 24 failed on `24\n` versus `22\n`. The style, scratch workflow and selector were all removed/restored.
- [x] Task 10 Step 5 clean verification: four guard suites passed 72/72; production build completed with four pages and only the known root warning. One full run hit two unrelated existing workflow subprocess timeouts after both cases had passed focused; no timeout was changed, and the unchanged exact rerun passed 35 files/673 tests.
- [x] Task 10 Step 6 real-data verification: exact full suite passed 35 files/673 tests; production build completed with four pages and only the known root warning; audit found 0 vulnerabilities; `dist/_headers`, `dist/_redirects` and `dist/404.html` exist; protected-path diff against `main` is empty.
- [x] Task 10 Step 6 sample verification: temporary approved fixture produced 8 visible/2 hidden items; exact full suite passed 35 files/673 tests; build completed with 32 HTML pages and 16 JSON-LD blocks; 0 hidden-ID hits, 0 `/404` sitemap hits, and source/dist `_headers` hashes match. Restored the real 14-item archive byte-for-byte at SHA-256 `91A394AE4188E642FE65C8F0D6E1C3EA19378DA20DF30F8410D5D602588E18BC` with no diff.
- [x] Task 10 Step 6 exact scans: placeholder appears only as `PLACEHOLDER_SITE_URL`; `.github` has no Cloudflare credential/account/Wrangler text; required new files are ASCII-only. Live ruleset remains active, squash-only, no bypass and requires only `ci` from integration 15368; only allowed bot data PR #13 is open.
- [x] Task 10 Steps 7-8 secrets/self-review: 22 expected files in the branch diff; no sensitive filename, secret-shaped value, email, dependency, lockfile, workflow, script, data, root-page, existing hidden guard or unsafe-HTML guard change; no skipped/focused test or existing timeout relaxation; complete diff and never-do rules reviewed; ignored PR body finalized with owner answers, exact assets, evidence, failure limits and post-merge steps.
- [x] Task 10 Steps 9-10: final commit `e001d6b`, branch pushed, and PR #14 opened with exact title/body. PR base/head/title and head SHA verified; required GitHub Actions `ci` run `45850934059` passed every step in 19 seconds; no Cloudflare check exists before the repository connection, as expected.
- [x] Task 10 Step 11: HANDOFF set to PR-open/waiting-for-audit. No Task 11 work or Cloudflare dashboard setting started.
- [x] Task 10 production deployment: Worker `cue` was created and connected to `muataz94/cue-site`; the first production build passed with Node 22.23.5 and no compatibility-date error; live `/` returned 301 and `/en` returned 307.
- [x] Task 10 preview diagnosis: docs-only PR #15 reached Workers Builds but `npx --yes wrangler@4.168.0 preview` failed because `wrangler.jsonc` had no top-level `previews` block; production `deploy` remained unaffected.
- [x] Task 10 preview fix TDD: the deploy-config test first failed because `previews` was missing, then passed its new exact-object assertions after adding the official empty top-level `"previews": {}` block; `assets`, `compatibility_date`, `workers_dev` and `preview_urls` remain top-level and unchanged.
- [x] Task 12 Step 0: fresh clone of `main` at `4861cc2`; Node v22.23.5; `npm ci`; `npx vitest run --testTimeout=30000` and `npm test` both 38 files/700 tests; build `Complete!`; audit 0; repo public; ruleset requires only `ci` (15368); no open PR. Owner answered all 13 questions "All defaults" (decisions 110-122). AGENTS.md authorisation line changed only.
- [x] Task 12 Step 1: live pins: `github/codeql-action` `v4.39.5` (annotated tag, `^{}` commit `915412f`); `gitleaks` `v8.30.1` checksums file read from the official release download URL; checkout/setup-node pins identical to `ci.yml`.
- [x] Task 12 Step 2: four new policy cases failed first (unknown CodeQL actions, missing codes), then `workflow-policy.ts` gained the two CodeQL actions and `security-events-outside-security`, `unverified-download`, `codeql-pin-mismatch`; full suite 38 files/704 tests.
- [x] Task 12 Step 3: `real security workflow` suite failed first (file missing), then `.github/workflows/security.yml` (one job `security`: audit, checksum-verified gitleaks, CodeQL) made it pass; 38 files/713 tests.
- [x] Task 12 Step 4: `tests/security-files.test.ts` failed first (files missing), then `.github/dependabot.yml` and `SECURITY.md` made it pass; 39 files/724 tests.
- [x] Task 12 Step 5: `tests/feed-validation.test.ts`, the headers `Task 12 plan contract` block and `tests/build-hygiene.test.ts` passed on first run (characterisation); the eight prompt mutations plus six extra guard mutations each failed and were reverted; 41 files/736 tests with both commands.
- [x] Task 12 Step 6: gitleaks 8.30.1 Linux release (SHA-256 verified) scanned the full history and the working tree: no leaks found.
- [x] Task 12 Step 7: bug hunt clean (section 6); live header check blocked by the builder's network policy (owner or auditor re-checks).

## 3. Not done yet

- [x] B96 Step 0: Node v22.23.5, base/origin main `4439f8d`, clean tree; npm ci 227 packages; build Complete! and dist/index.html True; audit exit 0 (4 moderate, no high/critical); strict TypeScript 5.9.3 total 53. Both full baseline runs: 103 files / 2530 tests, 2528 passed, 1 skipped, 1 frozen deploy-config.test.ts:125 timeout (35037ms, then 38353ms); isolated unchanged rerun 7/7 passed. Owner explicitly accepted this as a Step 0 exception on 2026-12-13; P1-P4 gates stay unchanged.
- [x] B96 P1 helper: red missing d1-count module; green 2/2 self-tests, including thrown calls and batch unwrapping. Characterization and budget tests next; no production edit yet.
- [x] B96 P1 characterization: helper commit `73f0ea3`; export T1 1/1 and sync T2 2/2 pass on old production code. T1 fixture corrected before commit: release-file download URL requires downloadBytes (10 in both seed and independent expected literal). Exact bytes/media, prompt rows, skill/template rows, sync runs, audit rows and repeat-run entity stability pinned.
- [x] B96 P1 red evidence after characterization commit `42a2736`: export T3 L=1/L=30 6/64 queries, P=1/P=260 4/9; sync new V=1/V=120 7/245, unchanged 6/125, publish small/large 9/305, scheduled V=E=120 369; T7 failure 241 queries. Exactly 2 export and 13 sync failures: over-budget counts or missing planBatches/SCHEDULED_QUERY_BUDGET/SCHEDULED_TAIL_RESERVE; T1/T2/T8 green. TypeScript 56 = baseline 53 + exactly those 3 missing-export TS2305 errors in sync-budget.test.ts.
- [x] B96 frozen tail, through countD1: success exactly 13, retry UNIQUE exactly 7, refresh write_failed exactly 6; all 3 reachable and green without frozen edits. The initial tail fixture at exactly 24h was not stale (`<`); corrected to never-fetched before commit. Tail maximum 15 = settings 1 + retry 7 + refresh 6 + prune 1; reserve pin is red until P3.
- [x] B96 P1 G1 passed and pushed `b5f876986358127eea80093f9e79098197f504ad`: targeted 3 files / 24 tests (15 expected failures, 9 passed); full 106 files / 2554 tests (15 identical expected failures, 2538 passed, 1 known skip), 350.45s. Every existing test passed, including deploy-config. Scope five allowed P1 files; clean status; all three commit trailers empty. P2 next.
- [x] B96 P2 implementation: additive allPromptRows/allSkillRows/allTemplateRows reuse the existing SQL and row mappers; allTemplateMedia selects metadata only, joined to non-deleted templates. Export now uses 5 queries at L=1/L=30 and P=1/P=260 (countD1); T1 exact bytes/media unchanged. Restored export/helper suite 2 files / 5 passed. db.ts 30 additions / 0 deletions.
- [x] B96 M1-M4 killed in export-budget only: M1 old per-template media reads -> T3 65 > 10; M2 deleted metadata -> T1 rejects template 21; M3 no hideAfter -> T1 finds expired template 22; M4 LIMIT 50 -> T1 and T3 P=260 lose rows. Every edit restored with git checkout to the staged intended implementation; unstaged source diff empty after each restore; no mutation staged or committed. P2 G2 and push pending.
- [x] B96 P2 first G2 at `c35159d`: 106 files / 2554 tests, 2539 passed, 14 failed, 1 skipped. The extra failure was frozen db.test.ts:739 (`prepare-argument`): all prepare arguments must be SQL.name. Corrected only the new appended reader with a local static SQL object; SQL bytes unchanged, original db.ts lines untouched (33 additions / 0 deletions). Corrected db/export/helper check: 3 files / 192 passed, export 5/5 queries. Repeated M2 on the relocated SQL: T1 still kills it; restored. No test edited. Fresh G2 required; no P2 push yet.
- B96 scan interpretation: the prescribed case-insensitive LIKE/GLOB scan reports the two new vi.stubGlobal lines (GLOB substring), not SQL patterns. No new SQL LIKE/GLOB or secret-shaped text; the Worker pattern guard remains unchanged.
- B96 P2 stop at code head `9547f7682399208397df8f04c967da61ef19e5f1`: corrected full G2 106 files / 2554 tests, 2538 passed, 15 failed, 1 skipped (722.15s). Thirteen sync failures match G1; two extra frozen timeouts: deploy-config.test.ts:125 at 34746ms and hidden-items.test.ts:69 at 37273ms. Build Complete!, dist True; audit exit 0 (4 moderate); tsc 56 with only the 3 authorized missing sync exports; db.ts 33 additions / 0 deletions; no non-ASCII, no new SQL operators/secrets, empty trailers, clean code tree. The allowed isolated deploy-config rerun failed again: 6/7 passed, timeout 38948ms. Stopped under task section 8 / AGENTS section 7; owner asked to allow one more unchanged retry cycle or stop. No answer recorded yet. Hidden-items isolated rerun and final full retry have not run. P2 gate FAIL, no P2 push; P3/P4 and M5-M15 not started. If the owner allows: `npx vitest run --testTimeout=30000 tests/deploy-config.test.ts`, then `npx vitest run --testTimeout=30000 tests/hidden-items.test.ts`, then full G2; stop on a repeated failure. Do not waive the P2 amendment 2 requirements.
- B96 owner answer, 2026-12-13: "Allow one more unchanged retry cycle (recommended when the PC is quiet)". One additional deploy-config-alone, hidden-items-alone, full-G2 cycle authorized. The 30000ms cap, frozen files and all P2 amendment 2 requirements remain unchanged. Stop again if the failure repeats; no P2 push before the gate passes.
- B96 owner decision, 2026-12-14: the four-run HEAD/base/HEAD/base check passed 11/11 each; full P2 G2 had only the 13 expected sync-budget reds and TypeScript 56 (baseline 53 plus 3 missing sync exports), accepted under amendment 2. Build Complete!, dist True, audit exit 0, db.ts 33 additions/0 deletions, scope and scans clean. Push P2; P3 G2 and final G3 require zero failing tests, TypeScript at most 53 and zero new errors. A later frozen timeout gets one unchanged isolated rerun; a second failure stops the task. The 45-query budget and 15-query tail reserve remain unchanged.
- [x] B96 P2 pushed at `d4d1495` after the owner accepted amendment 2; B166 records the paired timeout check. P3 committed at `f294c50`: one bulk prompt read, batched sync and publish writes, 45-query scheduled budget with 15 reserved for the tail, and resumable `query_budget` runs. T6 near-limit input: 4,128 items, 1,048,514 bytes, 3 runs, 2,648 ms focused test. M5-M14 all killed and restored: M5 T4, M6/M7 T5, M8 T6, M9 T8, M10 T2, M11 T4, M12/M13 helper self-tests, M14 constant pin. P3 G2: 106 files/2,554 passed/1 known skip/0 failures, build Complete!, dist True, audit exit 0 (4 moderate), tsc 53 baseline/0 changed-file errors, db.ts 42 additions/0 deletions, scope/scans/trailers/status clean. Push P3 next.
- [x] B96 P3 pushed at `9043867`. P4 tests committed at `17b26a9`: T9 cue-ai site export L=1/L=30 costs 5/5; MCP live list costs 9/9. Growth guard covers export, site and MCP at P/S/T=1/120 and sync/scheduled at V=1/120. Scratch per-template query made the guard fail at 125 versus 6; after restoring export.ts it passed 7/7. P4 docs update B96 and B167-B170, cp-setup lines 13 and 65, and one owner [verify] line; G3 and P4 push pending.
- B96 P4 G3 stop at local docs head `0f90271`: full 106 files/2,562 tests, 2,558 passed, 3 failed, 1 known skip (668.29s). Frozen `deploy-config.test.ts:125` timed out at 42,169 ms, unchanged isolated rerun 7/7 passed (24.09s total). Frozen `hidden-items.test.ts:69` timed out at 52,951 ms, unchanged isolated rerun 4/4 passed (10.83s total). Frozen `cp-site-data.test.ts:334` failed its performance assertion, `expected 1608.4184999999998 to be less than 1000`; this is an assertion, not an authorised timeout exception. No code/test edit or P4 push. Final G3 build, audit, tsc and scope checks not run because the test gate failed. Owner decision pending.
- [x] B96 owner load-flake decision, 2026-12-14: unchanged `cp-site-data.test.ts` passed 81/81 three times at HEAD and three at base `4439f8d` (B171); it directly exercises only `src/lib/cp/site-data.ts`, not B96 db/sync/export. The repeat full G3 passed 106 files/2,561 tests, 1 known skip, 0 failures in 202.76s. Build Complete!, dist True, audit exit 0 (4 moderate), tsc 53 baseline with 0 changed-file errors; db.ts 42 additions/0 deletions, scope/scans/trailers/status clean. No code/test/frozen edit; P4 pushed at `2273801`.
- [ ] B96 P1-P4 gates/pushes, mutations M1-M15, final report; no live call, deploy, token or PR action authorised.

- [x] Task 4 audit patch applied; 8 files/132 tests and build passed; audit commits pushed.
- [x] Owner security scan completed with no unfixed high or medium findings; PR #4 squash-merged as `6927c44`.
- [x] Old local `task-04-ingest` branch deleted; its remote branch was already absent.
- [x] Fresh `task-05-layout-i18n` branch created from updated `main` at `6927c44`.
- [x] Task 5 Step 5: owner manual browser checks passed with no blocking issue.
- [x] Task 5 Steps 6-8: self-review, final feature commit, push and PR handoff completed.
- [x] Owner/Claude audit PR #5 completed; audit fixes passed locally and in CI; PR squash-merged as `d3db4e1`.
- [x] Owner/Claude audit PR #6, owner Arabic copy review, and owner squash-merge (`d68a957`).
- [x] Task 7 Steps 0-9 and the handoff (commits on `task-07-prompt-pages`).
- [x] Branch pushed and PR #7 opened; Claude audit done (section 9).
- [x] Task 7 audit patch applied and pushed; PR #7 squash-merged as `498ab27`.
- [ ] Task 7 browser checks of task prompt steps 7-8 and the Arabic wording choices in section 9 (owner; not recorded as done).
- [x] Task 8 Steps 0-7 (patch `task-08.patch` and PR body `pr-08-body.md` delivered).
- [x] Owner applied the Task 8 patches, approved the open dependency/JSON-LD decisions, pushed, passed CI and squash-merged PR #8 as `eddf1ea`.
- [x] Task 9 Steps 1-11: heartbeat/artifact/workflows, guards, local verification, PR and CI complete.
- [x] Task 9 audit/merge and Step 12: settings verified and first manual ingest run green on `main`.
- [x] Task 10 audit patch applied, `ci` green, PR #14 squash-merged (owner).
- [x] Task 10 Step 12 production connection and primary live checks recorded in section 6.
- [x] Task 10 PR #16 audited and squash-merged as `73e49fa`.
- [x] Task 11 tests, checklist, local sample checks and live read-only checks recorded in `docs/launch-checklist.md`.
- [x] Task 11 PR #17 squash-merged as `387eedc`.
- [x] Ingest bridge fix PR #18 squash-merged as `1eaa7de`; its first live run exposed a second lookup race at `gh run watch`.
- [x] Whole-run polling fix PR #19 squash-merged as `6861268`; Opus audited and live-checked the helper against a real run.
- [x] Next-PR preview verification (done 2026-11-27 on the Task 12 closeout PR #22): Workers Builds preview passes and `https://task-12-closeout-cue.muatazthaaer.workers.dev/en/` returned HTTP 200 with `x-robots-tag: noindex`, a CSP header and `x-content-type-options: nosniff`. The Cloudflare check linked only dashboard pages, not the preview URL.
- [x] Live 404 routing verified 2026-11-26: `/404/` and `/404.html` redirect to `/404` (200, noindex meta); recorded only, not changed.
- [x] PR #19 bridge verified live on the stale-repair path: scheduled ingest run #7 (`45908107789`, on `6861268`) dispatched `ci` run `45908187880`, posted the bridge check, and PR #13 auto-merged as `4284e34`.
- [ ] PR #19 bridge new-PR path not yet seen live: the next bot PR that ingest opens must get the bridge check and auto-merge.
- [ ] Owner decision: delete the leftover branch `ingest/45833401114` (PR #13 is merged; the branch still exists).
- [ ] Owner decision on stale docs-only PR #15.
- [ ] Separate Search Console tag PR after the owner supplies the verification code.
- [ ] Task 11 owner steps (Lighthouse, YouTube edits, Search Console, avatar, share preview) and the results PR; see `docs/launch-checklist.md` sections 2-9.
- [ ] `task-11-launch-results` docs PR after the remaining launch checks.
- [ ] Separate fix for the known Windows default-timeout failure at `tests/deploy-config.test.ts:120`.
- [x] Task 12 Steps 0-7 built locally on `task-12-security` (Claude Opus 5.5).
- [x] Task 12 Step 8 (done 2026-11-27): PR #21 squash-merged as `ff6b1cd`; `ci`, `security` and Dependabot green on main. Ruleset 27892987: PR required, 0 approvals, squash only, required check `ci` only, no bypass; `security` is intentionally not required because bot `ingest/*` PRs cannot trigger it. Private vulnerability reporting enabled. Owner confirmed GitHub 2FA, Cloudflare 2FA and workers.dev-only route; Dependabot alerts, security updates, secret scanning and push protection read from the GitHub API (alerts 204) and ticked with the owner's approval on 2026-11-27. Owner confirmed dependency graph on and code scanning default setup off (Advanced setup via `security.yml`) on 2026-11-27. Default `npm test` times out at 5 s on Windows in `tests/deploy-config.test.ts:120`; with `--testTimeout=30000` all 41 files / 736 tests pass.
- [x] Task 12 Steps 9-11: files applied on `task-12-security` through the GitHub web editor, PR #21 opened, `ci`, `security` and CodeQL passed. Preview noindex check done, see step row.
- [x] Task 12 live header re-check against production (done 2026-11-27, through Claude in Chrome, not by the owner): CSP, HSTS, nosniff, referrer policy and permissions policy present; no `x-robots-tag`; robots.txt and sitemap 200; `/_headers` 404.
- [x] 2026-11-28: Task 12 post-merge verification - Dependabot npm and github-actions update jobs succeeded; security.yml on main passed. Test-infra fix: raised timeouts for slow build-based tests (branch fix-test-timeout).
- [x] Task 13a setup: PR #23 was merged as `490fd03`; clean `main` fast-forwarded and `task-13a-cp-validators` created.
- [x] Task 13a TDD: listed validator failure scenarios; focused run failed on missing `src/lib/cp/validate.ts`, then passed 26 tests after the pure implementation.
- [x] Task 13a docs/rules: copied the draft spec byte-for-byte (SHA-256 `B10C74A282F5EE3FB915D91A78762709C8359A16D6D1EF824587236A38FEAF59`) and authorised only Task 13a in `AGENTS.md`.
- [x] Task 13a verification: full suite passed 42 files/762 tests; production build ended `Complete!`; `npm audit --audit-level=high` found 0 vulnerabilities.
- [x] Task 13a self-review: exact five-file scope; no dependency, I/O, Worker, D1, workflow, data, public asset or settings change; PR #24 opened with exact title and verification body.
- [x] Task 13a audit (Opus, 2026-11-28): scope, spec hash, AGENTS.md change and CI clean; fixed U+2028/U+2029 line-break bypass and the 300-character cap on the normalised URL; five regression tests added (42 files, 767 tests); low notes deferred to Task 13l (odd GitHub tree-path forms, unknown release kind, missing options, extra invisible characters in URLs).
- [ ] Owner decision: make `security` a required check (needs an ingest bridge first; later prompt).
- [ ] Tasks 13a-13n authorised; 13o-13p, PR #30 audit follow-ups and OAuth MCP not authorised without a new owner prompt.
- [x] Task 13a PR #24 squash-merged as `e75959e` (audit fixes included).
- [x] Task 13b step 0: fresh clone, `main` at `e75959e`, no tracked changes, no open PRs, Node v22.23.5, `npm ci`, baseline 42 files/767 tests, build `Complete!`; branch `task-13b-cp-export-contract` created.
- [x] Task 13b questions 1-12: recommended defaults applied by owner delegation (rows 139-150).
- [x] Task 13b TDD: failure scenarios listed in the ignored local `docs/pr-body.md` (not committed; the PR #25 body does not repeat them); `tests/cp-site-data.test.ts` failed on the missing module (`Cannot find module '../src/lib/cp/site-data'`), then 77 tests passed after `src/lib/cp/site-data.ts` and the empty `data/cp/site.json`.
- [x] Task 13b mutation check: ten deliberate breaks in `site-data.ts` (tab check, exact-output check, UTF-8 cap, unknown keys, route collision, code-unit sort, canonical check, download-bytes rule, placement rule, date round-trip) each failed the new tests; all reverted.
- [x] Task 13b verification: 43 files/844 tests passed; build `Complete!`; `npm audit --audit-level=high` 0 vulnerabilities; diff limited to the five allowed files; no non-ASCII in the three new files.
- [x] Task 13b PR #25 squash-merged as `e2354ca` (audit fixes included).
- [x] Task 13c step 0: clean `main` at `e2354ca`; no open PRs; Node v22.23.5; `npm ci` found 0 vulnerabilities; baseline build `Complete!`; SQLite 3.54.1 returned JSON/GLOB results and `foreign_keys=1`; branch `task-13c-d1-schema` created. Baseline `npm test` counted 43 files/848 tests, with known Windows load timeouts at `tests/deploy-config.test.ts:125` and `tests/workflows.test.ts:664,693` (845 passed); no timeout changed.
- [x] Task 13c questions 1-12: owner answered `Approved: all 12 Task 13c defaults` (rows 151-162).
- [x] Task 13c state TDD red: `worker/tests/state.test.ts` failed with `Cannot find module '../src/state'`.
- [x] Task 13c database TDD red: `worker/tests/db.test.ts` loaded `node:sqlite` (expected ExperimentalWarning), then failed with `Cannot find module '../src/db'`.
- [x] Task 13c TDD green: fixed migration, pure state machine, node:sqlite D1 adapter and repository implemented; focused suite 2 files/188 tests (nullable-row regression included).
- [x] Task 13c guard proofs: scratch migration hash, CHECK count, literal prepared SQL and fourth import violations each failed their named guard and were reverted.
- [x] Task 13c mutation check (builder): dropped CHECK, non-partial template slug, missing revision predicate, token approval, skipped approved-template-edit guard and lossy null-to-empty row mapping each failed a test and were reverted. Opus audit found more survivors (see section 9).
- [x] Task 13c verification: plain `npm test` passed 45 files/1036 tests with the expected node:sqlite ExperimentalWarning; build ended `Complete!` with 4 pages; audit found 0 vulnerabilities; migration SHA-256 is `324D9EE68F387A44117448DD46FA984C33DCED6F7304113F3B1D975C4945093C`.
- [x] Task 13c self-review: only the nine allowed committed paths changed; protected 13a/13b source, data and tests have no diff; new worker/helper files are ASCII; LF and whitespace checks pass; no live D1, Wrangler, dependency, workflow or settings change.
- [x] Task 13c branch pushed and PR #26 opened with the exact title and completed evidence body.
- [x] Task 13c: PR #26 audit fixes applied (head `577deb1`); owner said `merge PR #26`; squash-merged as `34f9a26`; ci, security and Workers Builds passed on it.
- [ ] Deferred from the PR #26 audit: 13f published_rev lost update (add status to the UPDATE WHERE) and clean prompt titles; 13e SQL-side list paging plus a (updated_at, id) index and Promise-only D1 types; 13j putMedia ON CONFLICT DO NOTHING and a download_bytes override flag; 13l/13e text-type and tag-element checks on read; 13n proposal payload bytes, kind/target prefix, decided_at order and decision note.
- [x] Task 13d step 0 (Claude Opus 5.5, Linux build sandbox, because Codex is not building 13d): fresh clone, `main` at `4edd816` (`git log` top three `4edd816`, `34f9a26`, `e2354ca`), no tracked changes, Node v22.23.5, `npm ci` 0 vulnerabilities, baseline `npm test` 45 files/1044 tests with no timeout failure (Linux), build `Complete!`; `worker` and `tests/helpers` held only the 13c files; branch `task-13d-access-auth` created. The sandbox cannot push, so no `git push`, `gh pr create` or `docs/pr-body.md`; the PR body is prepared outside the repo.
- [x] Task 13d questions 1-12: owner delegation, "Approved: all 12 Task 13d defaults, applied by owner delegation" (rows 163-174).
- [x] Task 13d CSRF TDD red: `npx vitest run worker/tests/csrf.test.ts` failed with `Error: Cannot find module '../src/csrf' imported from .../worker/tests/csrf.test.ts` (commit `wip(task-13d): red csrf tests`); green with `worker/src/csrf.ts`, 200 tests. The `post`/`get` method cases were moved to a raw-method helper after the red commit, because Node's `Request` upper-cases them (see section 9 deviations).
- [x] Task 13d auth TDD red: `npx vitest run worker/tests/auth.test.ts` failed with `Error: Cannot find module '../src/auth' imported from .../worker/tests/auth.test.ts` (commit `wip(task-13d): red auth tests`); a scratch test (deleted) loaded `tests/helpers/access-jwt.ts` and generated an RSA key inside Vitest, so the red line is not a `node:crypto` failure. Green with `worker/src/auth.ts`: focused 2 files/427 tests (csrf 200, auth 227).
- [x] Task 13d guard proofs: the `source guards` tests carry permanent scratch-violation checks (26 module lines plus header-name and constant-time removals, 6 file checks); a manual scratch `console.log(1);` in `csrf.ts` failed `auth.ts and csrf.ts pass every module rule`, and a non-ASCII CRLF line in the helper failed `every new Task 13d file is ASCII, LF, and free of keys, tokens and real emails`; both reverted.
- [x] Task 13d mutation check: all 22 prompt mutations plus the `===` call-site check each failed a named test and were reverted (table in section 9).
- [x] Task 13d verification: plain `npm test` 47 files/1471 tests (Linux, no timeout flake); `npm run build` `Complete!` (4 pages, `dist/index.html` present); `npm audit --audit-level=high` 0 vulnerabilities; protected-path diff empty; no non-ASCII, PEM marker or JWT literal in the five new files. TypeScript is not installed in the repo: a supplementary strict check (`noUncheckedIndexedAccess`) with a preinstalled TypeScript outside the repo passed on the five new files against the DOM lib; against `@cloudflare/workers-types` it failed on `auth.ts` (`TextDecoder` options need `ignoreBOM`), fixed in the audit.
- [x] Task 13d: branch files published and PR #28 opened with the prepared body; audited (verdict approve with patch, applied).
- [x] Deferred to 13e from Task 13d: access-certs, cp-routes and http tests cover the fixed cert URL, cap/cache/refetch, admin guards, code-only errors and no-store responses; `docs/cp-setup.md` records SameSite and sibling-Worker notes.
- [x] Task 13 bundle A step 0: `main` `73b8dbe`; Node v22.23.5; `npm ci` 0 vulnerabilities; plain Windows `npm test` exited twice without a usable report; extended run passed 47 files/1471 tests; build `Complete!`; no open PRs.
- [x] Task 13 bundle A questions 1-12: owner answered `All defaults` (rows 175-186).
- [x] Task 13e red `d76402d`, green `ddf49cc`: CP HTTP/auth/cache/rate/audit/routes/config/setup tests first failed on missing modules, then passed.
- [x] Task 13f red `d495714`, green `34e2e48`: sync/review tests first failed on missing modules, then passed.
- [x] Task 13g red `c36e871`, green `5bc0851`: export/AI-route tests first failed on missing modules, then passed.
- [x] Task 13j red `a6bd1e5`, green `53e8fe3`: image/release/live/media tests first failed on missing modules/routes, then passed.
- [ ] Deferred: 13n proposals approve/reject, token field allowlists and per-token/IP rate buckets; 13h ingest pull/export paths; 13o re-approve button and waiting label.
- [x] Owner follow-up placeholder D1 ID PR: done in PR #40, merged as `dd6e5ec`; the real D1 id replaced the placeholder in `worker/wrangler.cp.jsonc`, `worker/wrangler.ai.jsonc` and `worker/tests/wrangler-config.test.ts`.
- [x] Audit patch (2026-11-30, Claude, continuing Codex): baseline was the pushed head `e323aa0` (Codex had already pushed all its commits), not `52617c5`.
- [x] Step 0 counts at `e323aa0`: worker suite 22 files / 667 tests; `npm test` 65 files / 1515 tests with one Windows 5 s timeout flake (`tests/ingest.test.ts` "exits 1 and preserves items.json with unparseable publishedAt", 7.9 s; not in the known list); `npx vitest run --testTimeout=30000` 65 files / 1515 tests pass; build `Complete!`.
- [x] Final counts at the audit-patch head: worker suite 26 files / 713 tests pass; `npm test` 69 files / 1561 tests with one known Windows flake (`tests/deploy-config.test.ts` "wires the guard into the Astro config", 31.5 s under load); `npx vitest run --testTimeout=30000` 69 files / 1561 tests pass; `npm run build` `Complete!`; `npm audit --audit-level=high` 0 vulnerabilities. Strict `tsc` was NOT run (TypeScript is not installed; the auditor runs it).
- [x] Red lines (red commit, then fix): H1 `8af1bac` -> `c4263cd`; M2 `14a1d67` -> `54d3057`; M3/L2 `ea79a9e` -> `19a3a11`; L6 `6631f05` -> `a91c304`; L1 `39acf26` -> `bd0d739`; L5 overview per-source `720d896` -> `5e5ecd4`.
- [x] Red proven by temporary revert (fix was already in `e4ba3dd`, test commit follows the fix): L3 `96f3bbc` (http.ts hunk), L4 `ec7110b` (admin-items.ts hunk), L5 audit paging `c066169` (audit.ts LIMIT hunks), L7 `02c41c7` (old regex from `52617c5` fails the fixture test; changing `{0,61}` to `{0,60}` in the copy fails the parity test), M1 memo `32b6eff` (real D1 row change, injected clock, no sleep; not tautological).
- [x] Defect found in `e4ba3dd` and fixed red/green: the overview used `LIMIT 2` over all sources, so two newer youtube runs hid the latest publish_check run. Now one `LIMIT 1` query per source.
- [x] L1: `diff.current` now reads the target row through `getPrompt`, `getSkill` and `getTemplate`; no `db.ts` change was needed, so nothing is deferred to 13n.
- [x] M5 matrix: `56395d5`, `097b2ac`, `21a975c` (13e), `ba0ee3a` (13f), `538baac` (13g), `1c3947e` (13j); guards `9d74908`. Existing 13e tests from Codex: `98480fc` (rate limit 600/601), `7494796`, `e323aa0` (certs). `bc38fea`, `bbe203d` (H1), `3cdc15f` (13f).
- [x] Guard proofs (scratch violation, failing run, `git restore`): `ghp_` literal in http.ts fails the credential guard; `https://evil.example/x` in http.ts fails the URL allowlist; `Authorization` in http.ts fails the ban list; a template literal in the audit.ts SQL block fails the SQL-literal guard; a dynamic `db.prepare(s)` in http.ts fails the prepare-argument guard; a `vars` block in wrangler.cp.jsonc fails the config scan; changing the cron in wrangler.cp.jsonc fails the wrangler guard.
- [x] Mutation table (each applied alone to the working tree, full worker suite run, reverted with `git restore`, tree clean before the next; none committed). Killing tests are in `worker/tests`:

| # | Mutation | Killed by | Killed |
|---|---|---|---|
| 1 | Skip the CSRF and auth guard on PATCH /templates/:id | m5-13e.test.ts "guards PATCH, DELETE, upload and media routes ..." (survived first; test added in `21a975c`) | yes |
| 2 | Allow `status` in fields | m5-13e.test.ts "rejects forbidden keys in fields ..." (survived first because `db.ts` also rejects it; exact `unknown_key` assertion added in `21a975c`) | yes |
| 3 | Drop the `rev` check on PATCH | cp-routes.test.ts "creates, gets, lists, patches and soft-deletes a skill ..." | yes |
| 4 | Cap JSON body at 65537 | http.test.ts "enforces the streamed cap and accepts exactly 65536 bytes" | yes |
| 5 | Skip the audit write on DELETE | cp-routes.test.ts "creates, gets, lists, patches and soft-deletes a skill ..." | yes |
| 6 | Hide at `>` instead of `>=` for hide_after | export.test.ts "uses inclusive showFrom and exclusive hideAfter boundaries" | yes |
| 7 | Show at `>=` instead of `>` for show_from | export.test.ts "uses inclusive showFrom and exclusive hideAfter boundaries" | yes |
| 8 | Export a template with no desktop screenshot | export.test.ts "excludes a template without a desktop image ..." | yes |
| 9 | Serve unreferenced media from cue-ai | m5-13g.test.ts "serves referenced media with nosniff and refuses unreferenced media" | yes |
| 10 | Sync approves without auto_publish | sync.test.ts "creates draft and pending-review rows ..." | yes |
| 11 | Sync changes an approved status when the prompt changes | m5-13f.test.ts "keeps an approved prompt approved when its text changes ..." | yes |
| 12 | Accept trailing data after IEND | image-meta.test.ts "rejects MIME mismatches, animation, invalid dimensions and trailing data" | yes |
| 13 | Follow a redirect in the release fetch | http.test.ts "does not follow redirects" | yes |
| 14 | Send an Authorization header in release.ts | release.test.ts "fetches the exact unauthenticated GitHub release API asset" | yes |
| 15 | Accept 2561 px | image-meta.test.ts "rejects MIME mismatches, animation, invalid dimensions and trailing data" | yes |
| 16 | Run the rate limit before auth | cp-routes.test.ts "rejects a forged write before rate-limit or audit writes" | yes |
| 17 | Refetch certs on every unknown kid | access-certs.test.ts "throttles forced refreshes ..." and m5-13e.test.ts "does not refetch certs for a second unknown kid ..." | yes |
| 18 | Echo the unknown key name in a 400 | mass-assign.test.ts "rejects unknown create fields without echoing their names" | yes |

- [x] Verification rows: worker suite 26 files / 713 tests; full suite 69 files / 1561 tests at 30 s; build `Complete!`; `npm audit` 0; no diff in `.github`, `scripts`, `src`, `data`, `public`, `wrangler.jsonc`, `worker/migrations`, `worker/src/{auth,csrf,db,state}.ts`, their tests, `tests/helpers/{d1-sqlite,access-jwt}.ts`, `AGENTS.md`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`.
- [x] Flaky under load (not weakened, no timeout edited): `worker/tests/cp-routes.test.ts` "allows 600 owner requests and limits request 601" sends 600 signed requests and can pass 5 s when the whole suite runs in parallel; my 13e new-window test seeds the counter instead of sending 601 requests.

### Task 13 bundle B (branch `task-13-bundle-b-publish-and-pages`)

- [x] Step 0 (2026-11-30): `main` at `4d00c9a`, clean tree, only the Task 12 stash, no open PRs, Node v22.23.5. Baseline: worker suite 26 files / 713 tests; full suite 69 files / 1561 tests; build `Complete!`; no timeouts. Timeout config: `vitest.config.ts` has none; the 120 s values are `BUILD_TIMEOUT_MS` constants in `build-hygiene`, `deploy-config`, `headers` and `seo-dist` tests, plus a 30 s constant in `deploy-config.test.ts` and an inline 30000 in `hidden-items.test.ts` (see B20). Gate counts: 15 items; visible today 0; visible under the spec rule 0; `data/cp/site.json` equals the 13b seed (true). `serializeCpSite(parseCpSite(seed))` is byte-identical. Template media slots are `{file, width, height}`. Repo facts re-checked: same, except the radius tokens are `--r-label`, `--r-control`, `--r-box`.
- [x] Decisions P1-P12 (section 5 rows 187-198) and conflicts B1-B20 (section 7) recorded, applied by owner delegation.
- [x] N1 (13g): default-export memo pinned, `1f29c85`. Red proof by temporary revert: `ai.ts` building a new app per request fails `export.test.ts` "the ai.ts default export memoizes ...".
- [x] N2 (13e) `74d7de0`: item paging across 51 rows, prompt PATCH, prompt DELETE 404, no audit row for failed writes. Red proof by four temporary mutations of `admin-items.ts`, all killed.
- [x] N2 (13f) `d092079`: stale-rev publish check, `invalid_site`, prompt sentinel over `audit_log` and every admin response, auto-approved draft under `reapprove_on_edit`. Red proof by four mutations of `sync.ts` and `export.ts`; the first stale-rev mutation survived because `transition()` already enforces the rev, so the proof mutates both the check and the rev passed.
- [x] N2 (13g) `a24cc86`: export bytes equal `serializeCpSite`, and media only referenced by a hidden or a future template gives 404. Red proof by three mutations of `ai.ts` and `export.ts`.
- [x] N2 (13j) `c14731a`: wrong declared mime for WebP and JPEG, 2561 px on both sides, WebP 2560x2560 accepted, and the same through the upload route. Red proof by four mutations of `image-meta.ts`.
- [x] N3 (13e) `02ea8b6`: `audit.test.ts` now writes through the create and update routes with `NAME_SENTINEL_*` display names. Red proof: putting the name or the field values into the audit detail fails it.
- [x] N4 (13e) `a920dc9`: bare `fetch(` banned outside `cp.ts` and `ai.ts`. Red proof: a scratch `fetch(` line in `ids.ts` fails it. The 13l modules must use an injected `fetchFn`.
- [x] N5 (strict tsc, typescript 5.9.3 through `npx --package typescript@5`, no `package.json` or lockfile diff): 56 errors before. Fixed the 7 in `worker/src` (type-only, behaviour unchanged): `a06b936` (`admin-items.ts`, `admin-overview.ts`), `79b39e0` (`http.ts`, `media-store.ts`, `admin-templates-media.ts`), `cb39bcc` (`template-live.ts`). 49 remain, all outside the allowed files, listed in section 7.
- [x] N6 handled at the squash merge of PR #29. N7: `ai.ts` memoises a failed export for 60 s; accepted (section 7).
- [x] 13h (security-critical, audited separately): red `ad6d5f1`, feat `dac6afd` (scripts/cp-pull.ts, scripts/ci/check-ingest-artifact.mjs, .github/workflows/ingest.yml, AGENTS.md section 6). Extra commits: `f73a194` (strict tsc types of my tests) and `00a6a63` (isolates the sha256 check, mutation 2). `tests/helpers/workflow-policy.ts` has no diff; `uses:`, `permissions:` and `${{ }}` are byte-identical to main (fixture `tests/fixtures/cp/ingest-main.yml`); the one exact-text expectation changed in `tests/workflows.test.ts` is the `git add` line, now the pathspec-file form.
- [x] 13i: red `6439728`, feat `e499bf0` (`visibleItems(items, cp?)`, `src/lib/cp/load.ts`, the three pages pass `loadCpSite()`). Extra commit `76643c4` (strict tsc types). `tests/hidden-items.test.ts` has no diff. Rollout: visible today 0; under the spec rule 0; gate off until the first real pull (seed guard); a pull that would empty the site is rejected (counts guard); a parity test ties the two.
- [x] 13k: red `8bea056`, feat `fb89644` (pure `src/lib/cp/template-routes.ts`, `TemplateCard`, index, detail and category pages, the home row in `Library.astro`, 18 i18n keys, `templates.css`). References copied: category and index pages copy `CategoryView.astro` (via `[category].astro`), the detail page copies `PromptView.astro` (via `p/[slug].astro`), cards copy `Card.astro`, the home row copies `Library.astro` sections. Checked in a throwaway project copy with three fixture templates: 12 pages built, every sitemap URL and alternate exists, single-language pages emit only their own alternate plus x-default.
- [x] 13l: red `b3811ba`, feat `876e96d` (github.ts, readme.ts, ai-draft.ts, skill-import.ts, routes/admin-skills-import.ts, cp.ts, env.ts, admin-items.ts, wrangler.cp.jsonc).
- [x] Guard proofs: N3 and N4 and N1 are in the N rows above (red by temporary revert or scratch violation). Config guard: only `wrangler.cp.jsonc` may carry `"ai"`, and `wrangler-config.test.ts` pins `{ binding: "AI" }` (B21).
- [x] Strict tsc (typescript 5.9.3 through npx, no package diff): 56 errors on main plus N group; 49 after the `worker/src` fixes; 54 now. Production code added 0. The 5 new errors are `.astro` module typings in `tests/templates-render.test.ts`, the same already-deferred class as `home-render`, `prompt-render` and `seo-head`.
- [x] Mutation check, 21 of 21 killed (mutation 2 survived once, then two isolating tests were added red-first and kill it in the pull and in the checker). Table:

| # | Mutation | Killing test | Killed |
|---|---|---|---|
| 1 | cp-pull writes site.json before the media are verified | rejects SVG bytes served as image/png without writing site.json or any media | yes |
| 2 | skip the sha256 check on a media file | cp-pull.test.ts > rejects bytes that are a valid PNG of the right size and type but do not hash to the referenced name (added after this mutation surv | yes |
| 3 | allow public/media/cp/<sha>.svg in --paths | check-ingest-artifact.test.ts > checkChangedPaths with the CP paths (13h) > rejects look-alike, traversal, nested, uppercase, backsl | yes |
| 4 | prune outside public/media/cp | cp-pull.test.ts > apply, prune and idempotence > deletes unreferenced pattern files, keeps non-media sentinels outside | yes |
| 5 | exit 1 when the export is unreachable | cp-pull.test.ts > worker down (13h threat 10) > exits 0 and prints exactly one fixed warning line from the command | yes |
| 6 | follow redirects in cp-pull | cp-pull.test.ts > requests > fetches only the two constant URL forms, with redirect error, a signal and only an Accept | yes |
| 7 | add a github.run_id expression to a run line | checks every workflow file through the shared policy | yes |
| 8 | visibleItems ignores hidden for approved ids | visible-items-cp.test.ts > visibleItems(items, cp) gate rules (13i) > lets hidden always win, even for an approved id and under | yes |
| 9 | visibleItems ignores autoPublish | shows every non-hidden item when autoPublish is on | yes |
| 10 | render a template in a language it does not have | emits only en and x-default for an en-only page, both pointing to the en URL | yes |
| 11 | drop nofollow from the preview rel | templates-render.test.ts > the template detail page in en > renders one ember download link, a safe preview link, no frames and | yes |
| 12 | add a second btn-ember on a detail page | renders one ember download link, a safe preview link, no frames and text only | yes |
| 13 | accept a github.com.evil URL | github-url.test.ts > rejects every hostile URL before any fetch: the fake fetch records zero calls | yes |
| 14 | follow a redirect to any host | github.test.ts > does not follow a redirect to another host and reports unavailable | yes |
| 15 | pass tools: [] to the AI call | ai-draft.test.ts > returns the four validated fields and makes exactly one call with exactly messages and max_tokens | yes |
| 16 | accept a URL in an AI description | ai-draft.test.ts > leaves every field empty for an http URL in the English description | yes |
| 17 | let AI output carry a status key | ai-draft.test.ts > leaves every field empty for an extra status key next to valid fields | yes |
| 18 | send an auth header to GitHub | requests exactly the built URL with exactly three headers, manual redirects and no auth header | yes |
| 19 | isUnpulledSeed always false | visible-items-cp.test.ts > the seed guard (P1) > recognises exactly the 13b seed | yes |
| 20 | remove the would_empty_site counts guard | rejects an export that would empty a site with 5 visible items, and writes nothing | yes |
| 21 | allow a bare fetch( in worker/src/github.ts | worker-source-guards.test.ts > bans a bare fetch( call outside cp.ts and ai.ts (re-audit N4) | yes |

- [x] PR #30 audit patch (`AUDIT-PR30.md`): `test(13l): red PR #30 audit M1, L5, L6, L11` showed 6 failing tests (2 M1 retry-queue tests, the L5 202 warnings in `skill-import.test.ts` and `skills-import-route.test.ts`, L6 supplied draft, L11 approveAnyway on reject); `fix(13l): retry queue, warnings, supplied draft and approveAnyway (PR #30 audit)` makes them green. M1 mutations killed: old `ORDER BY created_at`; no stamp on a non-ok fetch, on unparsable facts, or on the UNIQUE catch; a stamp that bumps `rev`. Worker suite 32 files / 836 tests expected.
- [x] Verification: see the PR body (`docs/pr-body.md`, not committed). Worker suite 32 files / 832 tests; full suite 79 files / 1925 tests; `npm run build` ends `Complete!`; `npm audit --audit-level=high` 0.
- [ ] Deferred: 13m stale-facts refresh and Skills pages; 13n `import_skill` MCP with tool drafts; the prototype download follow-gate (task to be named by the owner); the site-search effect of `place_search` (spec D11); a CI typecheck step (needs a dev dependency and an owner decision).
- [x] LOW-D: three visibleCount rules (cp-pull.ts exported, seed via visibleToday; check-ingest-artifact.mjs built-in seed rule; cp-review.mjs visible() no seed rule). They agree today: all 15 items in data/items.json are hidden, and a first pull adding any skill or template gets url_added. Unify in a later PR. (PR #32 Stage 2: `check-ingest-artifact.mjs` does not export its `visibleCount`, so no parity test was added; no export added.)
- [x] PR #32 Stage 2 step 0 (2026-12-04): worktree `cue-site-pr32` on local branch `pr32-stage2` (case B: `task-13b-followups-med1` was checked out in the main folder), head `958b5a5`, clean tree, Node v22.23.5. Counts: cp-review 48/49 (the known red "does not review an unchanged old text URL"), check-ingest-artifact 55/55, workflows 72/72, cp-pull 49/49, visible-items-cp 20/20.
- [x] PR #32 Stage 2 red line: `0410012` red 2 of 55 in `tests/cp-review.test.ts` ("does not review an unchanged old text URL", "reviews a type change on an unlisted non-URL key"); green `710a184` 55/55.
- [x] PR #32 Stage 2 commits: `0410012`, `710a184` (D1); `825730b`, `7d429b4` (C cp-review); `2660b39` (C9); `68ff132` (C10); `3f4be6a` (kill M12); `34ecd5e` (LOW-D note); `e92b941` (strict tsc types in check-ingest-artifact tests); this handoff commit. LOW-C cases that already existed: C1 head `[]`/`null`/string (cp-review.test.ts `fails closed for invalid head root`), C2 missing/numeric id, duplicate ids, unknown top-level key, C3 `media.phone` and template `slug`/`kind`/`place*`, C7 match by id (audit form), C8 `repoOwner`/`repoName`/`installCommand`/`media.desktop` only, shrink 4->1, 4->2, 3->1, 10->4, `items_unreadable`, C10 missing Content-Type. Symlink base case skipped on Windows (EPERM), runs in CI.
- [x] PR #32 Stage 2 mutation check, 13 of 13 killed (M12 survived once, then `3f4be6a`). Each applied alone, named suite run, `git checkout --` and clean status checked. Table:

| # | Mutation | File | Killing test | Result |
|---|---|---|---|---|
| 1 | returns `[]` on parse failure | scripts/ci/cp-review.mjs | cp-review > fails closed for bad base / bad head | KILLED |
| 2 | `repoOwner` in `NON_URL_KEYS` | scripts/ci/cp-review.mjs | cp-review > requires review when a skill URL field changes: repo owner; classifies every key of the rich fixture site exactly once | KILLED |
| 3 | match entities by index | scripts/ci/cp-review.mjs | cp-review > matches entities by id, not their position | KILLED |
| 4 | drop the `url_in_text` check | scripts/ci/cp-review.mjs | cp-review > flags a URL in a changed text field (and 7 more) | KILLED |
| 5 | initialise `merge_mode='auto'` | .github/workflows/ingest.yml | workflows > fails closed to owner review before applying a CP artifact; switches to auto only on the exact detector output and only before --apply | KILLED |
| 6 | `gh pr merge --auto` outside the `if` | .github/workflows/ingest.yml | workflows > runs the bridged ci for the new data PR in both merge modes | KILLED |
| 7 | cp-review `if` block moved below `--apply` (MED-B form) | .github/workflows/ingest.yml | workflows > switches to auto only on the exact detector output and only before --apply | KILLED |
| 8 | `applyArtifact` without the would-empty check | scripts/ci/check-ingest-artifact.mjs | check-ingest-artifact > --apply (13h) refuses a site.json that takes 5 visible items (seed rule) to 0 before writing | KILLED |
| 9 | shrink threshold `today >= 40` | scripts/ci/cp-review.mjs | cp-review > marks 4 / 10 visible items shrinking ... for review only when below half | KILLED |
| 10 | skip the site Content-Type check | scripts/cp-pull.ts | cp-pull > rejects a site export with a non-JSON Content-Type / with no Content-Type | KILLED |
| 11 | reuse local media without the sha check | scripts/cp-pull.ts | cp-pull > refetches a local media file whose bytes are tampered but still a valid PNG of the slot size | KILLED |
| 12 | remove the `MAX_TOTAL_BYTES` cap | scripts/cp-pull.ts | cp-pull > total media byte cap (M12) keeps the MAX_TOTAL_BYTES check on the running total (added `3f4be6a`; first run SURVIVED, see F14) | KILLED |
| 13 | `visibleCount` ignores `hidden` | scripts/cp-pull.ts | visible-items-cp > count parity with the cp-pull counts guard (P1) agrees on "approved but hidden" | KILLED |

- [x] PR #32 Stage 2 verification (before this handoff commit, head `e92b941`): cp-review 75 passed + 1 skipped (76), check-ingest-artifact 58/58, workflows 72/72, cp-pull 53/53, visible-items-cp 20/20; `npm run build` `Complete!`; `npm audit --audit-level=high` 0 vulnerabilities; strict tsc 5.9.3: 53 `error TS` lines (baseline 54), 0 in files this PR changes. Final-head checks are in the PR body.
- [ ] PR #32 deferred and not done: L7, L8 (`src/` templates pages, outside scripts/workflow scope), L10 (Worker route, outside scope) deferred; L9 not done, needs owner `OK L9`; L12 recorded only; LOW-B (LOW-5 cp-pull gaps: `items_unreadable` in cp-pull, non-seed visible-today, `TOTAL_MS`, conflicting dimensions, two-way parity corpus) not done, deferred; PR #31 untouched.

### Task 13 bundle C, group C1 (13m) (branch `task-13m-skills-pages`)

- [x] Step 0 (this session resumed after an interruption; the first session's step 0 output was not recorded): branch at `1fb2909` (AGENTS commit `9e9a71e`, one-test red commit `1fb2909`, pushed then), clean tree, Node v22.23.5. `main` moved to `ff41c7a` (MED-1 follow-up, PR #32; allowed above `6917b2e` by CORE blocker 1); `ci`, `security` and `Workers Builds: cue` `completed success` on `ff41c7a`. Open PRs: #31 (`ingest/46616120082`) only. Merged `origin/main` into the branch normally (`1ed7bfa`, no conflict). Strict tsc baseline on the `ff41c7a` tree: 53 (measured on the identical PR #32 head `7f72f59`).
- [x] Decisions P1, P2, P16 (section 5 rows 200-202) and conflict rows B33, B42-B44, B50, B52-B58 (section 7), applied by owner delegation.
- [x] Red line: `1fb2909` (slug test, module missing) and `8f2f03e` (module missing for skill-routes, skills-render, skill-facts; i18n 3 of 13 failing; worker-source-guards 1 of 9 failing); `a3b332f` corrected four wrong red assertions (B58); green `86c26ef`; `43545bd` marks the five `.astro` imports for strict tsc.
- [x] Commits: `9e9a71e` docs AGENTS, `1fb2909` red, `1ed7bfa` merge of `main`, `8f2f03e` red, `a3b332f` correct, `86c26ef` feat, `43545bd` test types, then the docs and handoff commits.
- [x] Mutation check, 8 of 8 killed (one at a time, restored, only the docs files left modified):

| # | Mutation | File | Killing test | Killed |
|---|---|---|---|---|
| 1 | render a skill in a language it lacks | src/lib/cp/skill-routes.ts | skill-routes > the placement and language matrix (P1) builds a detail page for every skill in en and lists only placed ones | yes |
| 2 | teaser allows 5 skills | src/lib/cp/skill-routes.ts | skill-routes > shows at most 4 home skills in Latest order and none when empty | yes |
| 3 | Stars page sorts by slug only | src/lib/cp/skill-routes.ts | skill-routes > orders Stars by pinned, stars (null last), then slug, and ignores sortOrder | yes |
| 4 | a second btn-ember on a skill detail page | src/pages/[lang]/skills/[slug].astro | skills-render > the skill detail page in en has exactly one ember, the rebuilt GitHub link and safe external links, no frames | yes |
| 5 | drop nofollow from the GitHub link rel | src/pages/[lang]/skills/[slug].astro | skills-render > the skill detail page in en has exactly one ember, the rebuilt GitHub link and safe external links, no frames | yes |
| 6 | facts refresh writes description_en | worker/src/skill-facts.ts | skill-facts > writes the facts and bumps rev once when archived flips, leaving owner fields alone | yes |
| 7 | facts refresh does not stamp on a 429 (queue stall) | worker/src/skill-facts.ts | skill-facts > stamps only facts_fetched_at on 403, 429, 5xx, a timeout and bad JSON, so the next run picks another row | yes |
| 8 | remove the churn guard (a 1-star change bumps rev) | worker/src/skill-facts.ts | skill-facts > stays below the threshold for 1 star on a small repository | yes |

- [x] Verification (head `43545bd`): `npx vitest run worker/tests` 33 files / 854 tests passed; `npm test` 83 files / 2096 tests: 2094 passed, 1 skipped, 1 timed out (existing `tests/ingest.test.ts` "exits 1 and preserves items.json with duplicate id", 10.3 s under load); rerun once with `--testTimeout=30000`: 48/48 passed. `npm run build` `Complete!` (0 Skills pages: the seed site has no skills); `npm audit --audit-level=high` 0; strict tsc 53 (baseline 53), 0 in changed files; frozen-path diff empty.
- [ ] Deferred: skills category pages; the PR #30 follow-ups (CORE K5), unchanged.
- [ ] Deferred (PR #33 audit L-INFO-1): Skills detail pages share one meta description (`skills.lead`); using each skill's own description changes SEO output and needs the owner's OK.
- [ ] Deferred (PR #33 audit L-INFO-2): zero-width marks U+200E, U+200F and U+061C are allowed in skill names (pre-existing, from the 13l validation in the frozen `src/lib/cp/validate.ts`); names render as text only.
- [x] Hand-off (K9): PR body in `docs/pr-body.md` (git-ignored) and in Claude Code's final report; squash message in `cue-squash-13m.txt` (temp folder); branch pushed, PR #33 open (section 4).
### Task 13 bundle C, group C2 (13n)

- [x] Step 0: BASE `3eb6ed6` (PR #33); MED-1 merged as `ff41c7a` (PR #32); BASE ci, security and Workers Builds success. Main folder and new worktree clean. Node v22.23.5; no Codex trailer rule found, so no trailers on Codex commits. PR #30 audit markers present. Two existing stashes were reported and left untouched.
- [x] Baseline: npm ci 227 packages, audit 0 vulnerabilities; worker 33 files / 864 passed; npm test 83 files / 2106 tests, 2103 passed, 1 existing skipped, 2 existing timeouts (workflows age classification and cp-routes owner cap). One affected-file rerun with --testTimeout=30000: 2 files / 80 passed. Build Complete!; TypeScript 5.9.3 baseline 53 errors; package files unchanged.
- [x] Step 0 API facts: tokens, proposal decisions and cue-ai /mcp were 404; existing overview, item, review, import, media, sync, settings, audit and export APIs remain. DB create accepts token authors; shared parseGithubRepoUrl is exported, DB owner/repo predicates and update-key arrays are private. State allows token draft -> pending_review. hitRateLimit uses rate_limits with arbitrary buckets, windows and limits. cue-ai has D1 only, no AI/assets binding; preview_urls already false in the config.
- [x] A1 resolved the initial case 7 stop without a db.ts change. No other group started. OAuth MCP for Claude, ChatGPT and Gemini apps and browser-Origin allowlists remain deferred.
- [x] Ordered pairs: AGENTS `7040a56`; T1 red `bfac692`, green `9dfbd1e`; T2 red `57c3bae`, green `90f35d2`; T3 red `b7985ca`, green `97f6735`; T4 red `e15e945`, green `5de87e8`. Every pair was gated and pushed; no red-only push, correction, merge or attribution trailer.
- [x] Red evidence: T1 missing tokens module and owner route 404s; T2 missing mcp module and cue-ai 404 instead of 401; T3 44 failures for missing tool content, owner attribution and missing proposals module; T4 15 failures for missing decisions and unchanged fields in diffs.
- [x] Green evidence: T1 focused 5 files / 46, worker 35 / 882; T2 focused 9 / 82, worker 36 / 905; T3 focused 11 / 144, worker 37 / 949; T4 focused 14 / 181, worker 38 / 964. Full suites: T1 85 / 2124 (two existing timeouts; one affected-file plus T1 rerun 4 / 33 passed), T2 86 / 2147, T3 87 / 2191, T4 88 / 2206 (2205 passed, 1 existing skip). Builds Complete!; tsc stayed 53 with zero errors in touched files.
- [x] Mutations 9-23: all 15 killed, each restored with clean status. Mutation 22 bypassed both the MCP and existing import validator so the second defense could not mask the mutation.

| # | Mutation | Killing test | Result |
|---|---|---|---|
| 9 | Store raw token in hash | tokens.test.ts: stores only the hash, returns the secret once, fixes expiry at 90 days and audits ids only | killed; restored clean |
| 10 | Accept revoked token | mcp.test.ts: gives one generic 401 for malformed, unknown, disabled, revoked, expired and wrong-tool tokens | killed; restored clean |
| 11 | Accept expired token | tokens.test.ts: refuses expiry, wrong-tool and unknown hashes and stamps last use at most once per minute | killed; restored clean |
| 12 | List eight tools for read scope | mcp.test.ts: lists exactly eight draft tools or two read tools, with strict input schemas and no approval capability | killed; restored clean |
| 13 | Allow read scope to call propose_create | mcp.test.ts: lists exactly eight draft tools or two read tools, with strict input schemas and no approval capability | killed; restored clean |
| 14 | Allow token B to withdraw token A proposal | mcp-idor.test.ts: lists and withdraws only own pending proposals, with the same not_found for foreign or decided ids | killed; restored clean |
| 15 | Accept placeHome in propose_update | mass-assign.test.ts: refuses token update field placeHome without any proposal or entity change | killed; restored clean |
| 16 | Apply propose_update directly to entity | mcp.test.ts: keeps every entity row byte-unchanged for proposal create/update/delete/withdraw and audits only ids | killed; restored clean |
| 17 | Remove failed-auth IP limit | mcp.test.ts: blocks the 31st request by failed-auth IP before token lookup, stores no raw IP and isolates IPs | killed; restored clean |
| 18 | Allow 61st token call | mcp.test.ts: allows 60 calls, refuses the 61st and resets the fixed ten-minute window | killed; restored clean |
| 19 | Put token prefix in audit detail | tokens.test.ts: stores only the hash, returns the secret once, fixes expiry at 90 days and audits ids only | killed; restored clean |
| 20 | Accept Origin header | mcp.test.ts: refuses even an empty Origin before any token or rate-limit work | killed; restored clean |
| 21 | Approve ignoring base_rev | proposals.test.ts: marks a stale skill/template proposal conflict and preserves every entity byte | killed; restored clean |
| 22 | Store supplied draft without validateDraft (both call sites bypassed) | mcp.test.ts: imports one token-owned pending-review skill without AI and rejects URL-bearing drafts | killed; restored clean |
| 23 | Accept repoOwner in propose_update (A1) | mass-assign.test.ts: refuses token update field repoOwner without any proposal or entity change | killed; restored clean |

- [x] Guard proofs: lower-case credential header outside MCP failed the added source guard; a template-literal SQL constant failed the SQL guard; a Worker innerHTML assignment failed no-unsafe-html. Each restored clean. Restored focused checks: 13 files / 161 passed.
- [x] Final verification: full 88 files / 2206 tests (2204 passed, 1 existing skip, 1 existing cp-routes.test.ts:84 5000ms timeout); one unchanged affected-file rerun --testTimeout=30000 passed 1 file / 8 tests. Build Complete!, 4 pages, dist/index.html True; audit found 0 vulnerabilities. TypeScript 5.9.3: 53 errors versus baseline 53, zero in touched files; package diff exit 0. Final worker push gate: 38 files / 964 tests (963 passed, 1 same existing timeout); its one allowed affected-file rerun passed 1 file / 8 tests. No timeout or assertion edited. Earlier complete worker runs passed all 964.
- [x] Final fetch: origin/main advanced only by allowed bot PR #34, 0ebc375 data: update prompts (data/items.json and data/heartbeat.txt). BASE remains 3eb6ed6; no merge or conflict, no feature edit to those files. Triple-dot review scope still uses BASE. The first handoff commit is a6ff80d; a second handoff commit records the final gate evidence before push.
- [x] Final monitor: PASS, no fixes needed. P12-P15/A1, threat coverage, owner JWT/CSRF, frozen scope, hash-only secrets, hashed IPs, safe audits and tool permissions checked. Evidence: tokens.ts:32/52/70; mcp.ts:19/24/130/139/165; proposals.ts:72/130/215; tests tokens:45, mcp:169, mass-assign:49/62/71/83, proposals:52/81/101/158. This local review does not replace the separate Opus security audit.
- [ ] Separate security audit and owner live review pending. Real clients, Cloudflare header/settings and Workers CPU have not been checked.

### Task 13 bundle C, group C3 (13o)

- [x] Step 0: worktree `cue-site-c3` from `main` `3590472`, branch `task-13o-cp-ui-part1`; CORE K4 and C3 facts 1-14 matched the prompt (no A1 stop). Baseline with `--testTimeout=30000`: 89 files / 2242 tests (2241 passed, 1 existing skip); build Complete!; audit 0; tsc 53. A run without the flag, made while the build ran in parallel, had 10 timeouts in 7 existing files (deploy-config, hidden-items, ingest x4, layout-dist, workflows x2, cp-routes, m5-13j), all "Test timed out".
- [x] AGENTS `4d12c85`. Step 1 (PR #35 follow-ups), gated push: F-1 red `a9d2735`, fix `9302cff`; F-2 red `9f3b538`, feat `8ed38e7`; F-3 pin `86b1b93` (mutations 3 and 4); F-4 `f57bf0f`; F-5 `b96850d`.
- [x] G1 serving: red `37952e4`, green `f4310a1`. The first gate run failed on two existing build-based tests that timed out under parallel CPU load (deploy-config, hidden-items); the quiet rerun passed 92 files / 2276 tests (2275 passed, 1 skip), gate fail=0, pushed.
- [x] G2 core: red `1fe175f`, green `524818f`; gate 93 files / 2348 tests (2347 passed, 1 skip), pushed.
- [x] G3 screens: red `106fe37` (modules missing); correction `3eff869` (two red-test bugs: the colour-word regex matched the `white-space` property; a one-item list matched the same text as its `li`); green `1f3b844` (also types `h` handlers through `on?: Handlers & Record<string, unknown>` in dom.js); gate 94 files / 2367 tests (2366 passed, 1 skip), pushed.
- [x] Pin `c6e86e5`: mutation 9 survived the first run because the attribute allowlist also throws; the pin asserts the own on* error message and kills it.
- [x] tsc 5.9 total 53 (bar 53), zero in changed files at every gate; build Complete!; audit 0; no non-ASCII added; frozen paths empty.
- [x] Mutations 1-20, each restored with a clean tree:

| # | Mutation | Killing test | Result |
|---|---|---|---|
| 1 | `ai.ts`: store the memo unconditionally | export-memo: does not memoise a failed export build (PR #35 L-1) | killed; restored clean |
| 2 | `0002`: drop `WHERE deleted_at IS NULL` from `skills_created_by` | created-by-index: creates the partial skills index on (created_by, id) | killed; restored clean |
| 3 | `db.ts` (temporary): media cap 50 -> 49 | db-bulk: accepts exactly the caps: 200 skill ids, 200 template ids and 50 media ids, each in one query | killed; restored clean |
| 4 | `db.ts` (temporary): template cap 200 -> 199 | db-bulk: same pin | killed; restored clean |
| 5 | `cp.ts`: `ASSETS.fetch` before the owner check | cp-assets: refuses / without the owner JWT and never calls ASSETS (and /app.js, /lib/dom.js) | killed; restored clean |
| 6 | `cp.ts`: asset response without CSP | cp-assets: serves / to the owner with every CP security header and no D1 work; answers HEAD with headers and no body | killed; restored clean |
| 7 | `cp.ts`: `hitRateLimit` on the asset path | cp-assets: serves / (/app.js, /cp.css) to the owner with every CP security header and no D1 work | killed; restored clean |
| 8 | `cp.ts`: allow POST on a UI path | cp-assets: gives the generic 404 to POST on a UI path before auth | killed; restored clean |
| 9 | `dom.js`: allow `on*` attributes | cp-ui: refuses event attribute onclick/onerror/ONLOAD/onFocus by its own check, before the allowlist (pin `c6e86e5`; survived the first run because the allowlist also throws) | killed; restored clean |
| 10 | `dom.js`: text through `innerHTML` | cp-ui text-only and 21 screen tests (fake DOM setters throw) | killed; restored clean |
| 11 | `safeHref` accepts `javascript:` | cp-ui safeHref: drops javascript:alert(1); agrees with validateHttpsUrl | killed; restored clean |
| 12 | `api.js`: no `X-Cue-CSRF` on POST | cp-ui createApi: sends GET with no header and non-GET with exactly the two headers, same-origin, manual redirect, no-store | killed; restored clean |
| 13 | `api.js`: `redirect: 'follow'` | cp-ui createApi: same test | killed; restored clean |
| 14 | `errors.js`: show the server message | cp-ui errors: maps <code> to its fixed text (11 tests) | killed; restored clean |
| 15 | `confirm.js`: run on the first press | cp-ui confirm: arms on the first press and runs once on a second press inside 4000 ms | killed; restored clean |
| 16 | `confirm.js`: window 5000 ms | cp-ui confirm: reverts after 4000 ms so a press at +4001 ms only arms again | killed; restored clean |
| 17 | `review.js`: card and badge not updated | screens Review: approves a card: exact body, card gone, badge N-1, focus next | killed; restored clean |
| 18 | `errors.js`: 409 banner without Reload | screens Review: keeps the card and shows the conflict banner with Reload on a 409; cp-ui errors banner | killed; restored clean |
| 19 | `audit.js`: submit an empty target | screens Audit: refuses an empty filter with Required. linked by aria-describedby | killed; restored clean |
| 20 | `sync.js`: `'1'` on the first press | screens Sync: turns youtube.auto_publish on only after Confirm turn on, and off at once | killed; restored clean |

- [ ] Separate Opus audit (UI serving reviewed separately) and the owner live checks in section 6.
- [ ] Deferred: CP UI build tool (Vite) only if the owner flips O-1; 13p screens (AI access, edit forms); known limits L-3 and I-4 (B109), not fixed.

#### PR #37 audit patch (Codex, 2026-12-08)

- [x] Step 0 printed: branch/head/remote `26982fe`, clean worktree, merge base/main `3590472`, PR #37 OPEN/MERGEABLE. Node v22.23.5; npm ci installed 227 packages, audit 0. Stashes reported and untouched. ci/security success; separate CodeQL failure expected for CQ.
- [x] Completed baseline with --testTimeout=30000: worker 42 files / 1034 passed; full 94 files / 2371 tests (2370 passed, 1 existing skip). TypeScript 5.9.3 at 53 errors, package diff exit 0. The earlier interrupted run was replaced by this completed baseline; no no-flag run was made after the owner specified the flag.
- [x] Q-1..Q-10 quoted and matched after the I-1 owner clarification (B122). H-1: wrangler-config.test.ts:49 pins the exact assets object; no html_handling or Wrangler config change.

| Finding | Red | Green / proof |
|---|---|---|
| CQ | 0454c2b | a7a7d77, P1 |
| L-1 | 7266577 | 3b891bf |
| L-2 | 3399058; fixture correction 7f644f6 | e052ccc |
| I-1 | 18f8339 | 22567be |
| L-4 | ead4fb7 | f1dbfd8 |
| I-2 | ea24b23 | 74416df, P2 |
| L-3 | 9926d4e | 4ab5e12 |
| I-4 | old-pin probe failure at created-by-index.test.ts:32 | e72f8ed; 5/5 with probe and 5/5 without |

- [x] Red assertions: CQ screens:374 (uppercase SCRIPT missed); L-1 core:322/331 and screens:421 (empty default, no throw, lost note); L-2 screens:452 (two requests, expected one); I-1 screens:512 (Approve present); L-4 screens:553/588 (first press sent PATCH); I-2 core:340/360 (internal instead of unauthorized, wrong banner); L-3 cp-assets:142 (all nine statuses passed through). All file paths are under tests/ or worker/tests/ as named by the patch.
- [x] L-1 whole red suite after fake-DOM realism: 94 files / 2376 tests (2372 passed, 3 new L-1 failures, 1 existing skip). No older mirroring-dependent assertion needed rewriting. checked mirroring stays unchanged.
- [x] L-2 fixture correction changed only two route keys to include POST. Initial run had false 404s and two unhandled rejections; corrected red had only the intended two duplicate-request failures and 103 passes. No assertion changed (B124).
- [x] Focused green progression: CQ 20; L-1 99; L-2 105; I-1 107; L-4 109; I-2 117; L-3 152. After all mutations: 4 files / 157 passed; worker 42 files / 1045 passed. No new skip or timeout edit.
- [x] P1 gate: 94 / 2372 (2371 passed, 1 skip), build Complete!, audit 0, tsc 53 and zero changed-file errors; pushed a7a7d77. P2 gate: 94 / 2394 (2393 passed, 1 skip), same build/audit/tsc checks; pushed 74416df.
- [x] Final code/test strict check: TypeScript 5.9.3, 53 baseline errors, zero in patch files; package diff 0. Source/test diff reviewed; frozen proofs empty. The type-scan word 'as' occurs only in a test title, not a cast.
- [x] 13 fault mutations killed, each restored to identical source with a clean tree; row 11 is a probe pass proof, not a kill. No survivor or mutation committed.

| # | Mutation | Named killing test / proof | Result |
|---|---|---|---|
| 1 | Remove the script-check i flag | script checks are case-insensitive | killed; restored clean |
| 2 | Set textarea value as an attribute | mounts textarea value as literal default text without adding an element (L-1); keeps a typed proposal note after another card re-renders and submits it unchanged (L-1) | killed; restored clean |
| 3 | Allow textarea value plus children | refuses textarea value together with children (L-1) | killed; restored clean |
| 4 | Remove in-flight re-entry check while buttons stay disabled | keeps one decision in flight per card for entity (L-2) | killed; restored clean |
| 5 | Leave in-flight set after a 409 | re-enables entity after network=false and permits one retry (L-2) | killed; restored clean |
| 6 | Use one global in-flight flag | keeps one decision in flight per card for entity (L-2) | killed; restored clean |
| 7 | Render Approve for an inactive token | offers proposal approval only for active=false and keeps Reject available (I-1) | killed; restored clean |
| 8 | Turn reapprove OFF on the first press | confirms reapprove OFF at +3999ms, keeps it ON while armed, and turns it ON at once (L-4) | killed; restored clean |
| 9 | Use 5000 ms for reapprove confirmation | expires reapprove OFF at +4001ms and disarms it with Escape without a request (L-4) | killed; restored clean |
| 10 | Map non-JSON 401 back to internal | maps 401 html bodies to unauthorized without throwing (I-2) | killed; restored clean |
| 11 | Add the temporary 0003 migration probe | lists 0001 then 0002 in the migration directory | old pin failed; relaxed pin passed with/without probe |
| 12 | Map only asset status 404 | maps asset status 301 to the secured generic 404 without Location or body text (L-3) | killed; restored clean |
| 13 | Copy asset Location onto the 404 | maps asset status 301 to the secured generic 404 without Location or body text (L-3) | killed; restored clean |
| 14 | Remove the own on-attribute refusal | refuses event attribute onclick by its own check, before the allowlist | killed; restored clean |

- [ ] P3 is the final docs-commit push gate: full --testTimeout=30000 suite (expected 94 / 2405, 2404 passed and 1 existing skip), build, audit, tsc <=53 with zero patch-file errors, scope/frozen/ASCII/LF/type/secret/message checks. Push only after GATE_PASS. The final report records the actual P3 output and final documentation head.
- [ ] CI/CodeQL on the final remote head and Opus re-audit belong to Claude/orchestrator. Live Access/assets, real browser textarea/CSP and D1 production checks are not performed. No live token, Worker, deploy, migration apply or settings action; every auto_publish stays 0.

### Task 13 bundle C, group C4 (13p)

- [x] Tasks 13a-13p authorised; PR #30 audit follow-ups and OAuth MCP not authorised (AGENTS.md section 6, `db346f2`).
- [x] Step 0 by Codex on worktree `cue-site-c4` from `ba238da`; its printed counts are not in the repo (B145). Prompt expectation: 94 files / 2405 tests (2404 passed, 1 skip), tsc 53.
- [x] P1 (Codex, pushed at `35e2a38`): FU-a red `a949858`, correction `3d4d774`, fix `2a2deb7`; FU-b red `4d777b6` (E3), fix `35e2a38`.
- [x] P2 (Codex, pushed at `e31ebb7`): shell/editor core red `3bba5f2`, pin `7dea283` (E1), red `232a655`, feat `32fb357`; prompts red `492f798`, correction `5a9e112`, feat `e31ebb7`.
- [x] P3 (Codex red, Claude Code green; pushed at `8bd12f4`): red `38683cc`, correction `9a92b4d`, feat `cac1d53`, extra fix `8bd12f4` (B142). Gate 97 files / 2425 tests (2424 passed, 1 skip), tsc 53.
- [x] P4 (pushed at `2d55f08`): red `0e530e6`, correction `f5d3978` (E1); open-button red `7f56916`, correction `8fdb8b2`, fix `c340932` (B141); feat `e8ae1f7`; screenshots red `17b9c59`, feat `c596de8` (A1, B140); correction `2d55f08` (ASCII escapes). Gate 98 / 2442 (2441 passed, 1 skip), tsc 53.
- [x] P5 (pushed at `05ff78b`): AI access red `ab242f7`, correction `e6aa043`, feat `be50525`; settings red `7f40110`, feat `05ff78b`. Gate 100 / 2457 (2456 passed, 1 skip), tsc 53.
- [x] P6: doc red `08a93c4`, docs `48f1245`; mutation run 30 (section 9 rows 1-28 plus two A1 rows): 26 killed on the first run; survivors 11, 13, 15, 27 got pins `0d478f7`, `8d7c53c`, `f7e1a65` and are killed (B143). Every mutation restored with a clean tree.
- [x] Every gate: build Complete!, audit 0, tsc 53 with zero errors in changed files, no frozen diff, no non-ASCII added, no secret pattern, every commit message checked (no trailer, no `Word:` body line).
- [ ] Separate Opus audit (AI access secret handling, putImage, FU-b, editor allowlists and rev reviewed separately) and the owner live checks in section 6.


#### PR #38 audit patch evidence (13p)

- Step 0 at `84e3b57`: 101 files / 2462 tests (2461 passed, 1 skipped); build Complete!, audit 0, tsc 53; zero patch-file errors; clean baseline.
- P7 pushed at `eabf396`: red `73af5aa`, `3a77d71`, E5 `9b967a8`; fixes `2becfec`, `760106e`; E1 `9dd6c4d`; reload pin `eabf396`. Gate 102 files / 2474 tests (2473 passed, 1 skipped), build Complete!, audit 0, tsc 53; zero patch-file errors.
- P8 pushed at `ba3ba41`: red `c7792aa`, `d50f398`, `237b6eb`, `48bf9f4`; fixes `9efa036`, `ef0e540`, `2dd7f69`; synchronization `8f796e0`, late-say pin `ba3ba41`. Gate 102 files / 2497 tests (2496 passed, 1 skipped), build Complete!, audit 0, tsc 53; zero patch-file errors.
- P9 pushed at `58477ac`: red `05bc268`, `98f57bf`, `15a9eef`, `dff2cd4`, `51edfc2`, `a24f04f`, `d18badf`; fixes `b035018`, `6ce8a4d`, `eb92c41`, `f1e64c9`, `98bbfcb`, `22f15aa`, `58477ac`; E6 `b0c1c22`, E7 `46dfac9`, E8 `4e24528`, E9 `1ce4a34`. Gate 102 files / 2508 tests (2507 passed, 1 skipped), build Complete!, audit 0, tsc 53; zero patch-file errors.
- Mutations: 42/42 distinct killed (P7 12, P8 16, P9 14); every source restored with git checkout and clean git status. One genuine survivor strengthened; one wrong-file attempt corrected (B163).
- Every phase scope check: allowed files only, frozen paths unchanged, added lines ASCII, no secret pattern, empty commit trailers. P10 gate and final full head in builder report. No PR action, merge, deploy, live token, Worker call or settings change; every auto_publish stays 0.

Pins are in `tests/cp-ui-patch-13p.test.ts`, except `templates:` in `tests/cp-ui-templates.test.ts`, `ai-access:` in `tests/cp-ui-ai-access.test.ts`, and `docs:` in `tests/ai-access-doc.test.ts`. UI source paths below are relative to `worker/cp-ui/`.

| # | Mutation | Killing test | Result |
|---|---|---|---|
| 1 | M-H1-1: lib/selects.js value attribute | sets select properties, skips missing ids and never sets attributes (H1) | Killed; restored clean |
| 2 | M-H1-2: ai-access.js no select restore | keeps token scope and tool after a field error (H1) | Killed; restored clean |
| 3 | M-H1-3: skills.js list no select restore | keeps list filters and new template selects after repaint (H1) | Killed; restored clean |
| 4 | M-H1-4: skills.js editor no select restore | shows stored skill editor selects (H1) | Killed; restored clean |
| 5 | M-H1-5: templates.js list no select restore | keeps list filters and new template selects after repaint (H1) | Killed; restored clean |
| 6 | M-H1-6: templates.js editor no select restore | shows stored template editor selects (H1) | Killed; restored clean |
| 7 | M-H1-7: prompts.js no select restore | keeps prompt overrides and status after reload (H1) | Killed; restored clean |
| 8 | M-M1-1: lib/fields.js omit nullable homepageUrl | normalizes cleared optional skill values and rejects an empty name (M1) | Killed; restored clean |
| 9 | M-M1-2: lib/fields.js omit nullable downloadBytes | normalizes template clears and validates numeric fields (M1) | Killed; restored clean |
| 10 | M-M1-3: lib/editor.js empty number becomes zero | blocks a cleared sort order and focuses its error (M1) | Killed; restored clean |
| 11 | M-M1-4: lib/fields.js omit sortOrder null check | normalizes template clears and validates numeric fields (M1) | Killed; restored clean |
| 12 | M-M1-5: lib/fields.js omit required nameEn | templates: blocks a cleared required name and focuses the error (M1) | Killed; restored clean |
| 13 | M-M2-1: skills.js omit unplaced banner | places or lists skill body errors (M2) | Killed; restored clean |
| 14 | M-M2-2: templates.js omit unplaced banner | places or lists template media.desktop errors (M2) | Killed; restored clean |
| 15 | M-M2-3: skills.js omit other-errors | places or lists skill body errors (M2) | Killed; restored clean |
| 16 | M-M3-1: app.js forward stale replaceChildren | drops a late skills list paint (M3) | Killed; restored clean |
| 17 | M-M3-2: app.js accept stale cleanup | preserves the newer secret cleanup when an older settings route finishes (M3) | Killed; restored clean |
| 18 | M-M3-3: ai-access.js accept late token POST | drops a late secret and does not reload tokens after leaving (M3) | Killed; restored clean |
| 19 | M-M3-4: app.js accept stale navigation | does not navigate on a late skill import (M3) | Killed; restored clean |
| 20 | M-M4-1: ai-access.js omit create guard | sends one token request while pending (M4) | Killed; restored clean |
| 21 | M-M4-2: templates.js omit create guard | sends one template request while pending (M4) | Killed; restored clean |
| 22 | M-M4-3: skills.js omit import guard | sends one import request while pending (M4) | Killed; restored clean |
| 23 | M-M4-4: skills.js omit transition guard | sends one transition request while pending (M4) | Killed; restored clean |
| 24 | M-M4-5: templates.js omit refresh guard | sends one refresh request while pending (M4) | Killed; restored clean |
| 25 | M-M3-message: app.js drop pending message | carries import message once and rejects stale navigation false (M3 message) | Killed; restored clean |
| 26 | M-M3-say: app.js accept stale say | drops a late say from the previous screen (M3 message) | Killed; restored clean |
| 27 | M-M4-save: skills.js omit Save guard | sends one save request while pending (M4) | Killed; restored clean |
| 28 | M-M2-placed: skills.js banner placed-only errors | places or lists skill displayName errors (M2) | Killed; restored clean |
| 29 | M-M5-1: skills.js repaint on edit | keeps the edited skill input attached and focused (M5) | Killed; restored clean |
| 30 | M-M5-2: templates.js repaint on edit | updates the date hint without replacing the focused input (M5) | Killed; restored clean |
| 31 | M-M5-3: templates.js omit file change handler | keeps the chosen screenshot through a validation repaint (M5) | Killed; restored clean |
| 32 | M-L1-1: skills.js restore Open keydown | uses only click for the native Open button (L1) | Killed; restored clean |
| 33 | M-L2-1: skills.js transition accept instead of keep | keeps unsaved skill edits after transition with the new rev (L2) | Killed; restored clean |
| 34 | M-L2-2: templates.js transition accept instead of keep | keeps unsaved template edits after transition with the new rev (L2) | Killed; restored clean |
| 35 | M-L4-1: lib/editor.js restore English fallback | keeps English names out of the Arabic skill preview (L4) | Killed; restored clean |
| 36 | M-L5-1: skills.js omit armed focus | focuses and cancels skill Delete confirmation (L5) | Killed; restored clean |
| 37 | M-L5-2: templates.js omit armed focus | focuses and cancels template Delete confirmation (L5) | Killed; restored clean |
| 38 | M-L5-3: skills.js omit Escape cancel | focuses and cancels skill Delete confirmation (L5) | Killed; restored clean |
| 39 | M-L5-4: templates.js omit Escape cancel | focuses and cancels template Delete confirmation (L5) | Killed; restored clean |
| 40 | M-L7-1: templates.js always preview anchor | shows no preview link for a null URL (L7) | Killed; restored clean |
| 41 | M-L8-1: ai-access.js append replaced token | ai-access: disables and enables with one press and revokes only after the 4 s confirm | Killed; restored clean |
| 42 | M-D-1: docs/ai-access.md omit import sentence | docs: explains direct skill imports awaiting owner review (docs) | Killed; restored clean |

## 4. Exact next command

Claude updates the PR #38 body with the block from the patch report; an Opus re-audit checks the delta `84e3b57..<new head>` (final head in the report); merge only on the owner's exact words 'merge PR #38'.

Earlier (done): PR #37 merged as `ba238da` (13o with its audit patch).

Codex has made no PR action. Final code/test head is e72f8ed; the final docs commit/full remote head and gate output are in the final report. No live token; every auto_publish stays 0. Pending owner checks remain in section 6.

Earlier (done): PR #35 merged as `3590472`.

PR #35 re-audit patch pushed to `task-13n-tokens-mcp` (Claude Code, Opus 5.5). Owner: paste the re-audit patch report's PR body block into PR #35, then ask Claude to re-check the delta `671b5a7..<new head>`. Merge only after that; issue no live token before it. After deploy: owner checks B97. Open owner decisions: L-3 (B94), created_by index (B98).

Earlier (done): PR #35 audit patch pushed; the owner pasted its block and asked for the delta re-audit.

Earlier (done): Owner: paste Codex's final report to Claude; Claude opens the PR and audits it (13n separately for security); after the audits say 'merge PR #<n>' (squash with the reported message); no live use until the MED-1 follow-up merges; then tell Codex AUDIT DONE.

Run the PR command in `E:\Cue Clips Website\cue-site-c2`: `gh pr create --base main --head task-13n-tokens-mcp --title "feat: AI tokens and MCP on cue-ai (task 13n)" --body-file docs/pr-body.md`. Codex never runs it. MED-1 is already merged (`ff41c7a`); owner review, separate security audit and every `auto_publish` at 0 still apply.

## 5. Owner decisions (exact answers, with date)

| # | Question | Answer | Date |
|---|---|---|---|
| 1 | GitHub username; `gh` installed and logged in | `muataz94`; installed and authenticated | 2026-11-23 |
| 2 | Repo name `cue-site`, public | Confirmed live: `cue-site`, Public | 2026-11-23 |
| 3 | Licence | MIT | 2026-11-23 |
| 4 | Git email is the GitHub noreply address | Yes, configured locally (address intentionally omitted here) | 2026-11-23 |
| 5 | `#product` only, or also `#productshot` as alias | Accept both `#product` and `#productshot` | 2026-11-23 |
| 6 | View-count commits: (a) hourly, (b) views-only changes once a day | Option (b), daily; commit view-only changes at UTC hour 0 | 2026-11-23 |
| 7 | Use the Shorts-only feed (asked in Task 3) | Yes; feed works and contains the same 13 channel video IDs as uploads (checked by Codex; only the uploads feed is a fixture) | 2026-11-24 |
| 8 | Commit filled `data/items.json` in the Task 4 PR | Yes, approved by owner | 2026-11-24 |
| 9 | Authorize Tasks 1-5 in `AGENTS.md`; keep Task 6+ unauthorized | Yes, approved default | 2026-11-24 |
| 10 | Fonts | Option A: vendor four Fontsource OFL WOFF2 files without dependencies or lockfile changes | 2026-11-24 |
| 11 | Footer icons and social URLs | Single-colour bone/currentColor icons; approve the four prototype-v6 URLs | 2026-11-24 |
| 12 | Arabic JSON representation | Option A: ASCII-only `\\uXXXX` escapes plus readable PR table | 2026-11-24 |
| 13 | Arabic copy | Reuse prototype strings; new strings remain drafts for owner/Claude PR review | 2026-11-24 |
| 14 | Root route | Redirect `/` to `/en/`; real 301 deferred to Task 10 | 2026-11-24 |
| 15 | Header | Logo, Library, language link, bone YouTube follow button; external links same tab | 2026-11-24 |
| 16 | Translation key typing | Narrow `t()` to `TranslationKey`; runtime still throws on missing keys | 2026-11-24 |
| 17 | Favicon | Replace SVG with Cue avatar and delete unused ICO | 2026-11-24 |
| 18 | Authorize Tasks 1-6; keep Task 7+ unauthorized | Yes, approved default | 2026-11-24 |
| 19 | Video embed | Option (a): click-to-load `youtube-nocookie.com` facade; normal YouTube link without JavaScript; no new package | 2026-11-24 |
| 20 | Thumbnails | Option (A): `i.ytimg.com` image with lazy loading, async decoding and `no-referrer` | 2026-11-24 |
| 21 | Hero action | One ember \u201CBrowse the library\u201D action; quiet \u201COpen prompt\u201D link; no copy button | 2026-11-24 |
| 22 | Cards | Compact thumbnail, category, two-line title and views; one whole-card prompt link | 2026-11-24 |
| 23 | Prompt links before Task 7 | Option (a): add `slugFor` now and link to `/<lang>/p/<slug>/` | 2026-11-24 |
| 24 | Filters and sorting | `aria-pressed` buttons; present categories only; Latest/Most watched select; progressive enhancement; no URL/storage state | 2026-11-24 |
| 25 | Arabic ASMR label | Use a distinct Arabic draft and keep the existing translation-difference test | 2026-11-24 |
| 26 | FAQ | Include prototype questions 1-3 and omit the AI-tool question; answer 3 confirmed: prompts are free to use including client work, while generated-media rights depend on the model's terms | 2026-11-24 |
| 27 | Typing demo | 100 ms ticks, finishes within 20 ticks, restarts on selection, disabled for reduced motion, full no-JS text | 2026-11-24 |
| 28 | `filterAndSort` | Keep the exact signature and deterministic latest/views tie rules | 2026-11-24 |
| 29 | Component tests | Astro Container API plus `getViteConfig`, no package; retain serialized test files | 2026-11-24 |
| 30 | Task 5 lows | Add passive resize handling to back-to-top and change Arabic header copy to \u201CFollow on YouTube\u201D | 2026-11-24 |
| 31 | Authorise Tasks 1-7 in `AGENTS.md`; keep Task 8+ unauthorized | Yes, default | 2026-11-25 |
| 32 | Category pages | (a) build `/<lang>/c/<category>/` only for categories with at least one visible item; no `noindex` | 2026-11-25 |
| 33 | Copy fallback | (a) select the prompt text and show the failure message; no `document.execCommand` | 2026-11-25 |
| 34 | Copy feedback | `data-state="copied"`, polite status line (2000 ms success, failure kept until next click); button `hidden` in HTML and revealed by the script; the page's one ember action | 2026-11-25 |
| 35 | Prompt page content | Breadcrumb, title, facts (model only when set, category link, views), prompt box with copy in the head and full `pre`, facade, quiet same-tab watch link, related | 2026-11-25 |
| 36 | Related items | Up to 4 visible items of the same category, latest first; omitted when none | 2026-11-25 |
| 37 | Navigation | Breadcrumb Library > category > title; no separate back link | 2026-11-25 |
| 38 | Category page content | Breadcrumb, `h1`, intro, category `nav`, card grid; no script, sort or ember | 2026-11-25 |
| 39 | Titles and descriptions | `${title} | Cue` with `prompt.description`; `${label} | Cue` with `categoryPage.description`; no canonical/OG/hreflang/JSON-LD in Task 7 | 2026-11-25 |
| 40 | Task 6 lows | Fix all three: non-scrolling demo `pre`, facade ignores Alt+click, thumbnails `480x360` | 2026-11-25 |
| 41 | Styles | New `src/styles/prompt.css`; both pages also import `home.css`; no rules moved | 2026-11-25 |
| 42 | Strings | Reuse prototype Arabic; new Arabic strings are drafts in the PR table | 2026-11-25 |
| 43 | Authorise Tasks 1-8 in `AGENTS.md`; keep Task 9+ unauthorised | Yes ("go Task 8") | 2026-11-25 |
| 44 | OG image | Same-origin static `public/og-default.png` (1200x630, charcoal, bone mark and wordmark, ember dot once) for every page; `og:image:alt` from `og.imageAlt`; choice isolated in `ogImagePath(item?)` | 2026-11-25 |
| 45 | Site URL | `site` from `SITE_URL`, placeholder `https://cue.example` in `DEFAULT_SITE_URL` (`src/lib/site-url.mjs`); Tasks 9/10 set the real URL; the placeholder is never deployed | 2026-11-25 |
| 46 | robots.txt | Static endpoint `src/pages/robots.txt.ts` (absolute Sitemap line), not `public/robots.txt` | 2026-11-25 |
| 47 | Dependency | `@astrojs/sitemap` is a plan item, treated as approved; exact pin `3.7.6`, no install script, audit clean | 2026-11-25 |
| 48 | Sitemap | i18n `en`/`ar` alternates; root redirect filtered out; hidden items have no page | 2026-11-25 |
| 49 | Head tags | Canonical, hreflang en/ar/x-default (= `/en/`), Open Graph, `twitter:card summary_large_image`, no handle; Base needs a required `path`; titles/descriptions unchanged; no prompt text in meta tags | 2026-11-25 |
| 50 | JSON-LD | `videoJsonLd(item, pageUrl)` `VideoObject` on prompt pages only, via the head slot with `set:html` (one exact, tested exception to the AGENTS.md section 4 ban); no BreadcrumbList or FAQ | 2026-11-25 |
| 51 | Policy helper | Only `<script type="application/ld+json">` inline; absolute site URLs allowed only on `link rel=canonical/alternate` and `meta content`; everything else unchanged | 2026-11-25 |
| 52 | Task 7 metadata scan | Replaced by positive tests (`seo-head`, `seo-dist`, `layout-source`) | 2026-11-25 |
| 53 | Authorize Tasks 1-9; keep Task 10+ unauthorized | Yes, approved default | 2026-11-25 |
| 54 | Ingest publishing method | Option (a): bot PR on `ingest/<run id>`, dispatched `ci`, then auto-merge with squash; built-in `GITHUB_TOKEN` only | 2026-11-25 |
| 55 | Schedule | `17 * * * *` UTC plus input-free manual dispatch; daily views-only changes publish from the UTC hour-0 run | 2026-11-25 |
| 56 | Open ingest PR guard | Warn and stay green below 3 hours; fail at 3 hours or older | 2026-11-25 |
| 57 | Bot identity and fixed text | `github-actions[bot]` public noreply identity; commit/PR title `data: update prompts`; fixed body and run link only | 2026-11-25 |
| 58 | Job split and permissions | Read-only `ingest` job runs Node; write-capable `publish` job runs no Node install or npm; minimum per-job permissions | 2026-11-25 |
| 59 | Artifact actions | Approve live-pinned GitHub-owned `actions/upload-artifact` and `actions/download-artifact`; no other new action | 2026-11-25 |
| 60 | Failure reporting | Red runs for hard failures/stale PRs; fixed warnings for feed unavailable/young open PR; fixed job-summary text; no issues | 2026-11-25 |
| 61 | `SITE_URL` in workflows | Leave unset and fail policy if any workflow mentions it; deployment placeholder guard belongs to Task 10 | 2026-11-25 |
| 62 | Node in workflows | `node-version: 22`, npm cache, print Node/npm versions, `npm ci` only | 2026-11-25 |
| 63 | CI audit | Add blocking `npm audit --audit-level=high` immediately after `npm ci`; omit duplicate audit from ingest job | 2026-11-25 |
| 64 | Concurrency and timeouts | `ci-${{ github.ref }}` with PR-only cancellation; serialized `ingest`; timeouts 15/15/10 minutes | 2026-11-25 |
| 65 | Heartbeat | Keep monthly `data/heartbeat.txt` with UTC `YYYY-MM` plus LF | 2026-11-25 |
| 66 | Untrusted workflow output | Wrap ingest/test/build with random `stop-commands`; accept public sanitized prompt slugs in Astro build logs | 2026-11-25 |
| 67 | AGENTS.md Task 9 exceptions | Add stored-credential publish checkout, automated data-PR merge and slug-log exceptions; record Task 8 dependency and JSON-LD owner approvals | 2026-11-25 |
| 68 | Workflow tests | Text/indent policy helper only; no YAML parser or new package | 2026-11-25 |
| 69 | Sample fixture in CI | Do not run it; workflow data overrides remain banned | 2026-11-25 |
| 70 | Authorize Task 10 and use branch `task-10-cloudflare-deploy` | Yes, approved default | 2026-11-26 |
| 71 | Public deployment origin | Commit `https://cue.muatazthaaer.workers.dev`; no Cloudflare build variable; keep `SITE_URL` test-only | 2026-11-26 |
| 72 | Worker name and workers.dev route | `cue`; `workers_dev: true` | 2026-11-26 |
| 73 | Paid custom domain | No domain now; stay on the free workers.dev origin | 2026-11-26 |
| 74 | Root redirect | `/` to `/en/` with 301 through `_redirects`; keep Astro root page | 2026-11-26 |
| 75 | Static HTML routing | `html_handling: auto-trailing-slash` | 2026-11-26 |
| 76 | Not-found behavior | Cloudflare `404-page` plus bilingual noindex `dist/404.html` | 2026-11-26 |
| 77 | First-deploy headers | Add the exact approved CSP, security, Permissions-Policy, HSTS and immutable hashed-asset cache headers | 2026-11-26 |
| 78 | Web Analytics | Defer; use Worker Metrics only until a later CSP-tested PR | 2026-11-26 |
| 79 | Wrangler | Use live exact `4.168.0` via `npx --yes`; do not add a dependency | 2026-11-26 |
| 80 | Cloudflare build Node | Commit `.node-version` as `22` plus LF; verify build log is at least 22.23.4 | 2026-11-26 |
| 81 | Cloudflare build command | `npm run build` only; no build variables | 2026-11-26 |
| 82 | Preview builds | Enable public non-production Worker Previews; explicit `preview_urls: true` | 2026-11-26 |
| 83 | Cloudflare check and ruleset | Informational only; keep only GitHub Actions `ci` required | 2026-11-26 |
| 84 | Cloudflare credentials in GitHub | Ban tokens, account IDs and Wrangler commands from workflows; Cloudflare keeps its own token | 2026-11-26 |
| 85 | AGENTS deployment rules | Add the exact Workers Builds token and informational-check rules | 2026-11-26 |
| 86 | Deploy-file tests | Plain JSON/text parsers only; no new package | 2026-11-26 |
| 87 | Deferred owner items and end-to-end | Keep Arabic alt text, share-image and JSON-LD exception open; visible-prompt end-to-end moves to Task 11 | 2026-11-26 |
| 88 | Workers Previews configuration | Keep `assets`, `compatibility_date`, `workers_dev` and `preview_urls` top-level; add the official empty top-level `previews` block because there are no preview bindings or vars | 2026-11-26 |
| 89 | AGENTS.md authorisation | Change the line to Tasks 1-11 authorised; nothing else in AGENTS.md changes (default) | 2026-11-26 |
| 90 | YouTube channel URL | `https://www.youtube.com/@cue-clips`, given by the owner; already the value of `CHANNEL_URL`, so no code change; its page returns channel ID `UC739yG9R2zYRaIoA_2rsPqA` | 2026-11-26 |
| 91 | Search Console method | HTML tag (default). Deviation: not in this PR, because the code does not exist yet and a placeholder would ship; a separate small PR after the owner has the code, tag on `/en/` and `/ar/` only. The owner delegated the three open answers to Claude ("consider the chat and read it and make the process based on it"); this deviation rests on that delegation | 2026-11-26 |
| 92 | Lighthouse method | Incognito, extensions off, three runs, median, Performance and SEO 90+, Accessibility 95+; under target is recorded, not fixed in Task 11 (default) | 2026-11-26 |
| 93 | First real prompt | No video ready now (default); prompt-page rows stay PENDING for the results PR | 2026-11-26 |
| 94 | Results PR | `task-11-launch-results`, `docs: launch checklist results`, changes only the checklist and this file (default) | 2026-11-26 |
| 95 | Open decisions | Arabic logo alt text, share image, JSON-LD `set:html` exception, sitemap 404 rule and Windows test timeout are recorded only (default) | 2026-11-26 |
| 96 | Local sample build | Built in a throwaway copy of the repository outside the working tree, so no sample data touched `data/items.json` (deviation from the prompt, which allowed a working-tree copy) | 2026-11-26 |
| 97 | Builder | Claude Sonnet 5.5 built Task 11 instead of Codex (at its usage limit) on the owner's request; Opus audits; Task 11 only | 2026-11-26 |
| 98 | Catch-up prerequisite | Owner approved proceeding after GitHub API verification that PR #17 merged as `387eedc` and PR #19 merged as `6861268` | 2026-11-27 |
| 99 | PR #19 audit findings | Record its three low findings as open only; do not open a fix PR now | 2026-11-27 |
| 100 | PR #18 audit record | Add a factual block and state that the audit summary was not supplied | 2026-11-27 |
| 101 | Latest ingest state | Default (yes): record any ingest run newer than #6 exactly as the API shows it; otherwise the end-to-end row is PENDING | 2026-11-27 |
| 102 | Existing PRs | Record PR #13 and PR #15 states only; take no close, approval, branch-delete or merge action | 2026-11-27 |
| 103 | Catch-up branch and title | Owner approved `docs-bridge-fixes` and `docs: record bridge fixes and Task 11 handoff`, despite those names not appearing in the AGENTS task table | 2026-11-27 |
| 104 | Task 11 builder substitution | Claude Sonnet 5.5 built Task 11 at the owner's request; PR #17 was audited and merged as `387eedc` | 2026-11-27 |
| 105 | PR #18 bridge approach | Poll the just-dispatched run API before `gh run watch`: 10 attempts, 3 seconds apart, retry only HTTP 404 and fail closed otherwise | 2026-11-27 |
| 106 | PR #19 bridge approach | Poll the whole run through the API every 10 seconds, allow at most 20 HTTP 404 responses in total, enforce a 15-minute deadline, and stop using `gh run watch` | 2026-11-27 |
| 107 | PR #19 authorship | Opus designed the fix; Claude Sonnet 5.5 applied it in the web editor; the resulting blobs were identical; Opus audited as a different agent | 2026-11-27 |
| 108 | Agent roles | Codex builds only from Opus prompts; Opus audits; Claude applies patches and heavy-lifting changes and merges only after an explicit owner request; the owner reports `AUDIT DONE` after merge | 2026-11-27 |
| 109 | PR #13 recovery | After PR #19, Claude runs ingest manually; the owner must approve closing PR #13 and deleting `ingest/45833401114`; a fresh bot PR then proves the bridge end to end | 2026-11-27 |
| 110 | AGENTS.md authorisation line | All defaults: line changed to "Tasks 1-12 are authorised. Do not start Task 13 or later without a new prompt from the owner."; nothing else in AGENTS.md | 2026-11-27 |
| 111 | Thumbnail rule | All defaults: (a) keep current behaviour; feed thumbnail never read; `src/lib/parse-feed.ts` unchanged | 2026-11-27 |
| 112 | Parts already done | All defaults: `public/_headers`, `astro.config.mjs`, `.gitignore`, `ci.yml`, `ingest.yml` byte-for-byte unchanged; characterisation tests plus mutation proofs | 2026-11-27 |
| 113 | Secret scan method | All defaults: (a) official gitleaks release binary, SHA-256 pinned and checked before extract and run; plus the GitHub settings in step 8 | 2026-11-27 |
| 114 | CodeQL | All defaults: (a) advanced setup in `security.yml`, init/analyze on one live SHA, `javascript-typescript`, `build-mode: none`, `security-extended`; default setup stays off | 2026-11-27 |
| 115 | One job | All defaults: one job `security` (audit, gitleaks, CodeQL), no `npm ci` | 2026-11-27 |
| 116 | Required check `security` | All defaults: (a) runs on human PRs, push to `main`, weekly and manual dispatch; not added to the ruleset; open owner decision | 2026-11-27 |
| 117 | Dependabot | All defaults: npm and github-actions, `/`, weekly Monday 06:00 Asia/Baghdad, 5 PRs max, cooldown 7 days, prefixes `deps`/`ci`, never auto-merged | 2026-11-27 |
| 118 | `SECURITY.md` reporting route | All defaults: (a) GitHub private vulnerability reporting; no email | 2026-11-27 |
| 119 | Account settings | All defaults: owner clicks, reads back on/off/not there; zone and registrar items `N/A` until a domain exists | 2026-11-27 |
| 120 | Local secret scan | All defaults: verified official release, full-history scan; any finding stops; no ignore file without the owner's yes | 2026-11-27 |
| 121 | Plan Step 6 review passes | All defaults: for the Opus audit; the builder ran the step 7 bug hunt | 2026-11-27 |
| 122 | Test files | All defaults: plan's three tests plus `tests/security-files.test.ts` and the workflow-policy/workflow-test extensions | 2026-11-27 |
| 123 | Gitleaks version and checksum source | `v8.30.1` (latest tag by `git ls-remote`); `GITLEAKS_SHA256` is the `linux_x64.tar.gz` line of `gitleaks_8.30.1_checksums.txt` from the official release download URL; the downloaded archive matched it | 2026-11-27 |
| 124 | CodeQL version | `github/codeql-action` `v4.39.5`, annotated tag, pinned to its `^{}` commit `915412f` for both init and analyze | 2026-11-27 |
| 125 | Task 12 builder | Claude Opus 5.5 built Task 12 locally because Codex was rate-limited; the caller relayed the owner's "All defaults"; files go to GitHub through the web editor; a separate agent audits | 2026-11-27 |
| 126 | Task 13 Q1: YouTube `auto_publish` | Off | 2026-11-28 |
| 127 | Task 13 Q2: template categories | `landing`, `portfolio`, `blog`, `store`, `dashboard`, `docs`, `other` | 2026-11-28 |
| 128 | Task 13 Q3: Workers AI drafting | Yes, marked "check it" | 2026-11-28 |
| 129 | Task 13 Q4: GitHub token | No; stay unauthenticated | 2026-11-28 |
| 130 | Task 13 Q5: CP UI language | English UI with bilingual content fields | 2026-11-28 |
| 131 | Task 13a Q1: bidi/control characters | Strip in text fields via cleanText; reject in URLs, tags, SPDX and install commands. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 132 | Task 13a Q2: Result and ErrorCode | Result<T> union with an exported ErrorCode string-literal union; errors never echo input. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 133 | Task 13a Q3: GitHub case | Host matched case-insensitively and returned lowercase; owner/repo keep case; own-release check ignores case. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 134 | Task 13a Q4: validateInstallCommand | Included: one line, printable ASCII, 1-300 characters. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 135 | Task 13a Q5: TEMPLATE_CATEGORIES | Exported from src/lib/cp/validate.ts, no separate file. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 136 | Task 13a Q6: spec copy | docs/specs/task-13-cp.md, byte-for-byte, no edits. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 137 | Task 13a Q7: AGENTS.md | Add the 13a table row and authorise Task 13a only. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 138 | Task 13a Q8: test file | One file, tests/cp-validate.test.ts. Recommended default applied; owner delegated the decision ("do the heavy lifting") | 2026-11-28 |
| 139 | Task 13b Q1: schema | Exactly the prompt section 2 schema; camelCase of the D1 column names; flat boolean placements; fixed key order. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 140 | Task 13b Q2: scheduling dates | Not exported; `showFrom`, `hideAfter`, `status`, `needsCheck`, `createdBy`, `deletedAt`, `publishedRev` and any other non-listed key throw `unknown_key`. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 141 | Task 13b Q3: media slot | `{ file, width, height }`; `file` is `<64 lowercase hex>.<webp|png|jpg>`; width/height integers 1-2560; `desktop` required, `phone` null or a slot. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 142 | Task 13b Q4: canonical only | `parseCpSite` throws unless `serializeCpSite(parsed) === text`; validated strings must already equal their 13a validator output; never clean or normalise. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 143 | Task 13b Q5: errors | `CpSiteError` with exported `code` union and `path` from schema key names and indices; fixed message per code; no input value, unknown key name or JSON.parse message/cause. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 144 | Task 13b Q6: size cap | `CP_SITE_MAX_BYTES = 2 * 1024 * 1024`; parse checks `text.length` then UTF-8 bytes via TextEncoder before JSON.parse; serialise checks the output; no Node-only APIs. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 145 | Task 13b Q7: template slug | `^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$` (1-64 chars, no leading or trailing hyphen). Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 146 | Task 13b Q8: skill category | No enum yet; must pass `validateTags([category])`; enum decided in 13l. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 147 | Task 13b Q9: uniqueness | `id` unique per list; template `slug` unique; skills unique on lower-case `repoOwner/repoName` and on lower-case route slug `<repoOwner>-<repoName>`. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 148 | Task 13b Q10: language fields | `en_ar` needs EN and AR texts; `en` needs EN and AR null; `ar` the reverse. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 149 | Task 13b Q11: AGENTS.md | Add the 13b table row after 13a; authorisation line now covers Tasks 1-12, 13a and 13b; nothing else changed. Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 150 | Task 13b Q12: test file | One file `tests/cp-site-data.test.ts`; committed `data/cp/site.json` is exactly `serializeCpSite(EMPTY_CP_SITE)`; nothing reads it yet (13h, 13i). Recommended default applied by owner delegation (Codex unavailable, 'option 2' / do the heavy lifting) | 2026-11-28 |
| 151 | Task 13c Q1: migration | Exact fixed SQL and SHA-256 from the prompt. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 152 | Task 13c Q2: skill descriptions | Nullable; null means no text and empty strings are not stored. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 153 | Task 13c Q3: soft-delete uniqueness | Partial live-row indexes for template slug, skill repository, route and repo ID. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 154 | Task 13c Q4: types | SQL pins flags and integer ranges; repository converts booleans; adapter rejects unsupported JS values. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 155 | Task 13c Q5: time | UTC second timestamps, verbatim prompt publication offsets, caller-supplied clocks, epoch setting seeds. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 156 | Task 13c Q6: IDs | Caller-supplied Crockford IDs; no generation or randomness in 13c. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 157 | Task 13c Q7: open and closed lists | Open lists validated in code; closed enums pinned in SQL. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 158 | Task 13c Q8: export alignment | Pure camelCase mappings, boolean conversion, parsed tags and media filenames. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 159 | Task 13c Q9: live guards | Approval and edits of live rows must pass the 13b one-entry export guard plus kind guards. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 160 | Task 13c Q10: rev and status | Every write increments rev except system publish; conflicts, soft deletes and edit-status rules as prompted. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 161 | Task 13c Q11: adapter and D1 types | Minimal D1 interfaces in `worker/src/db.ts`; SQLite adapter is atomic and returns BLOBs as number arrays. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 162 | Task 13c Q12: rules and tests | Exact AGENTS authorization; Vitest includes worker tests; two worker test files. Approved: all 12 Task 13c defaults | 2026-11-28 |
| 163 | Task 13d Q1: keys | Injected, no network: `importAccessJwks(json)` imports a caller-supplied JWKS; `verifyAccessJwt(req, env, deps)` with `deps = { keys, now }`; certs fetch, 1 h cache, unknown_kid refetch and the "certs fetched once" test move to 13e. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 164 | Task 13d Q2: config | `ACCESS_TEAM_DOMAIN` bare `<team>.cloudflareaccess.com` host, `ACCESS_AUD` 64 lower-case hex, `OWNER_EMAIL` 1-5 comma-separated addresses (trimmed, ASCII lower-cased, pattern, no `..`); any bad value gives 500 `config_invalid`; `iss` = `https://` + team. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 165 | Task 13d Q3: algorithm and header | `alg` exactly `RS256` (checked first, else `alg_not_allowed`); header members only `alg`, `kid`, `typ`; `typ` `JWT` when present; `kid` `^[A-Za-z0-9_-]{1,128}$` and in the set, no fallback key. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 166 | Task 13d Q4: key set | 1-8 RSA keys, unique kid, `e` `AQAB`, canonical `n` of 2048-4096 bits, `alg` absent or RS256, `use` absent or sig, no private members; any bad entry gives `keys_invalid`; opaque frozen set only this module creates; input never mutated. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 167 | Task 13d Q5: signature, claims, clock | Signature over the received `<h>.<p>` bytes, length equal to the modulus; payload parsed only after it verifies; integer `exp`/`iat` (`nbf` optional), `iat < exp`, `aud` string or 1-8 strings, `type` `app` when present; 60 s skew; caller-supplied integer `now`. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 168 | Task 13d Q6: transport and size | Token only from `Cf-Access-Jwt-Assertion`; at most 8192 characters; three strict canonical base64url segments; header at most 1024 bytes, payload at most 8192 bytes, strict UTF-8 JSON objects. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 169 | Task 13d Q7: owner check | `email` string of at most 254 printable ASCII characters, ASCII lower-cased, compared with every allow-list entry by `constantTimeEqual`; no trim, suffix or domain match; otherwise 403 `not_owner`. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 170 | Task 13d Q8: results | No function throws; failures are `{ ok: false, status, code, reason }` with a fixed table (401 `unauthorized`, 403 `forbidden`, 500 `internal`); `reason` is internal only (13e builds the client body from `code`); no input text and no `console`. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 171 | Task 13d Q9: CSRF | `checkCsrf(req, body)`: GET/HEAD safe; only POST, PUT, PATCH, DELETE; exact `Origin` equal to the https request origin; `Sec-Fetch-Site` `same-origin` when present; `X-Cue-CSRF: 1`; JSON or exact image Content-Type; stateless, body never read. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 172 | Task 13d Q10: composition | `guardAdminRequest(req, env, deps, body)`: `checkCsrf` first for writes (no crypto on a forged request), then `requireOwner`; 13e calls it on every `/api/admin/*` route. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 173 | Task 13d Q11: code rules | Strict TypeScript with `noUncheckedIndexedAccess`, no `any`, `@ts-` comments, `!` or casts except `as const`; Workers APIs only; no TypeScript install and no `npx tsc`; test keys made at runtime; emails only `@example.com`. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 174 | Task 13d Q12: AGENTS.md | 13d table row added; authorisation line covers 13a-13d with the backticked spec path; 13e+ unauthorised; `vitest.config.ts` unchanged. Recommended default applied by owner delegation ("Approved: all 12 Task 13d defaults, applied by owner delegation") | 2026-11-28 |
| 175 | Bundle A Q1: repository/sync status | Frozen repository/state/migrations; sync fixed-status SQL; owner mutations through db; system publish transition. Recommended default applied ("All defaults") | 2026-11-29 |
| 176 | Bundle A Q2: changed since approval | Derived flag/export gate; pending removed prompt returns to draft; re-approve hidden -> approved. Recommended default applied ("All defaults") | 2026-11-29 |
| 177 | Bundle A Q3: proposals | Read-only review only; approve/reject deferred to 13n. Recommended default applied ("All defaults") | 2026-11-29 |
| 178 | Bundle A Q4: API fields | Exact owner allowlists; unknown keys rejected without echo. Recommended default applied ("All defaults") | 2026-11-29 |
| 179 | Bundle A Q5: errors | Frozen fixed-message HTTP table; never return input, stacks or internal auth reason. Recommended default applied ("All defaults") | 2026-11-29 |
| 180 | Bundle A Q6: Access certs | Validated fixed URL, manual redirects, 5 s, 64 KB, 1 h cache and bounded forced refetch. Recommended default applied ("All defaults") | 2026-11-29 |
| 181 | Bundle A Q7: rate limits | Owner 600/10 min after guard; sync 60 s; cron pruning. Recommended default applied ("All defaults") | 2026-11-29 |
| 182 | Bundle A Q8: sync source | Fixed raw sources, 1 MB validation, hidden skip and no prompt-text storage. Recommended default applied ("All defaults") | 2026-11-29 |
| 183 | Bundle A Q9: export | Eligible live rows only, canonical 60 s memo, referenced media only and 405 methods. Recommended default applied ("All defaults") | 2026-11-29 |
| 184 | Bundle A Q10: images/Live guard | Magic-byte validation, upload/delete, metadata retained and complete Live-field list. Recommended default applied ("All defaults") | 2026-11-29 |
| 185 | Bundle A Q11: release refresh | Dedicated unauthenticated bounded GitHub lookup and fixed errors. Recommended default applied ("All defaults") | 2026-11-29 |
| 186 | Bundle A Q12: configs/rules | Two workers.dev configs, previews off, placeholder D1 ID, CP cron/migrations and setup commands. Recommended default applied ("All defaults") | 2026-11-29 |
| 187 | Bundle B P1: gate rollout | Seed guard (`isUnpulledSeed`: gate off while `site.json` is the 13b seed) plus counts guard in `cp-pull` (`would_empty_site` when visible today > 0 and the new count is 0); `docs/cp-setup.md` tells the owner to set `auto_publish` or approve items before the first ingest. Applied by owner delegation (2026-11-30: 'now give me the next prompt for bundle B') | 2026-11-30 |
| 188 | Bundle B P2: artifact layout | `ingest` job builds `items.json`, `heartbeat.txt` and `cp/{site.json,media/<sha>.<ext>}`; `check-ingest-artifact.mjs` accepts exactly that, uses anchored path regexes and a new `--apply <dir>` mode; `publish` uses `--apply` and a NUL pathspec file. Applied by owner delegation (same words) | 2026-11-30 |
| 189 | Bundle B P3: pull limits | Two constant URL forms, `redirect: 'error'`, 10 s per request, 2 MB site.json, 409600 bytes per media file, 200 files, 80 MB and 120 s in total, only an `Accept` header. Applied by owner delegation (same words) | 2026-11-30 |
| 190 | Bundle B P4: export unavailable or rejected | Keep `data/cp` and `public/media/cp` byte-unchanged, print one fixed `WARN cp-pull:` line, exit 0; the YouTube ingest is never blocked. Applied by owner delegation (same words) | 2026-11-30 |
| 191 | Bundle B P5: what valid means | TS `parseCpSite` plus byte equality with `serializeCpSite`, sha256, magic bytes, Content-Type and size in `ingest`; a structural `.mjs` re-check in `publish` with a parity test over one hostile corpus. Applied by owner delegation (same words) | 2026-11-30 |
| 192 | Bundle B P6: gate function | `visibleItems(items, cp?)`; pages pass `cp` loaded once by `src/lib/cp/load.ts`; a source test forces two arguments; a non-null prompt category replaces the item category in a new object; `hidden` always wins. Applied by owner delegation (same words) | 2026-11-30 |
| 193 | Bundle B P7: Templates page set | Spec section 6 mapping; `/[L]/templates/` only when a template is placed there; one `btn-ember` on a detail page, none on index and category pages; the download follow-gate is not built (deferred). Applied by owner delegation (same words) | 2026-11-30 |
| 194 | Bundle B P8: hreflang | Optional `languages` prop on `Base.astro` (default both); a single-language detail page emits only its alternate plus `x-default`; its language switch goes to the other language's templates index if built, else home. Applied by owner delegation (same words) | 2026-11-30 |
| 195 | Bundle B P9: i18n | Only the 13k table keys, in both JSON files; parity and banned-phrase checks unchanged. Applied by owner delegation (same words) | 2026-11-30 |
| 196 | Bundle B P10: Workers AI | `ai` binding in `worker/wrangler.cp.jsonc` only; hand-typed binding; one model constant `@cf/meta/llama-3.1-8b-instruct-fast` [verify]; one call per import with exactly `messages` and `max_tokens: 600`; `ai.drafting = off` means no call. Applied by owner delegation (same words) | 2026-11-30 |
| 197 | Bundle B P11: skill import rules | The import inserts its own `pending_review` row (`created_by: 'owner'`); `needs_check` holds the five snake_case names `db.ts` accepts, and `archived`/`fork`/`no_license` are derived warnings returned beside the skill (B25); `approveAnyway: true` required to approve a skill with `no_license`; install command taken from a fenced README block by regex and never run; cron retries one `pending`/`rate_limited` skill per run. Applied by owner delegation (same words) | 2026-11-30 |
| 198 | Bundle B P12: GitHub requests | Two unauthenticated GETs built with `encodeURIComponent`, exact headers, `redirect: 'manual'` with one allowed `api.github.com/repositories/<id>` hop, 5 s, 256 KB caps; 404 gives 400 `url: not_found`; 403/429 gives 202 `rate_limited`; 304 uses the cache; `homepage` never fetched. Applied by owner delegation (same words) | 2026-11-30 |
| 199 | PR #32 audit patch (bundle B follow-ups) | Applied by owner delegation (2026-12-04: PR #32 audit patch): MED-B workflow tests, LOW-A, `gate_changed`, LOW-E (Stage 1); D1 per-field `url_in_text` with `TYPE_FLEX_KEYS`, LOW-C matrix, 13 mutations, LOW-D note (Stage 2). Decisions F13-F18 in section 7 | 2026-12-04 |
| 200 | Bundle C 13m P1: Skills page set | `/[L]/skills/` (Latest) and `/[L]/skills/stars/` (Stars) only when a skill in `L` has `place_skills_page`; same set, two-link sort switch with `aria-current="page"`, no client script; detail `/[L]/skills/<lower(owner)-lower(repo)>/` for every exported skill in `L`; slug collision fails the build naming both ids; language rule, hreflang and switch as templates; home teaser of `place_home` skills, Latest order, at most 4, after the templates row; no category pages, no nav change, no noindex. Applied by owner delegation (2026-11-30: 'go bundle C') | 2026-12-05 |
| 201 | Bundle C 13m P2: Skills order, facts and text | Latest = pinned, pushedAt (null last), slug; Stars = pinned, stars (null last), slug; sortOrder unused. Category as a slug chip, no category i18n keys. Detail: name, description of `L` only (pre-line, omitted when empty), category and tag chips, licence or `skills.noLicense`, stars/forks via `formatViews`, last update via `formatSkillDate`, archived/fork badges, install command as text in `<pre><code>` (no copy button), homepage link when present; one `btn-ember` = `skills.github`, rebuilt from the exported names and re-parsed; external links `rel="noopener noreferrer nofollow ugc"` `target="_blank"`. Applied by owner delegation (2026-11-30: 'go bundle C') | 2026-12-05 |
| 202 | Bundle C 13m P16: facts refresh | `cue-cp` cron, after the 13l retry: at most one stale skill per run (`facts_status = 'ok'`, not deleted, `facts_fetched_at` null or older than 24 h; never-fetched first, then oldest, then id); one `fetchRepo` request with the cached ETag, no README; failures stamp `facts_fetched_at` only; 404 sets `not_found` and stamps, nothing hidden; 200 writes only stars, forks, pushed_at, archived, is_fork (and a free `repo_id`) and bumps `rev` only past the churn guard; one `sync_runs` row (`skill_facts`) per refresh; own SQL in `worker/src/skill-facts.ts`, guarded by `rev`. Applied by owner delegation (2026-11-30: 'go bundle C') | 2026-12-05 |

### Bundle C 13n

Applied by owner delegation (2026-11-30 'go bundle C'; 13n authorised 2026-12-05 by the owner's Codex C2 prompt).

| # | Decision | Answer | Date |
|---|---|---|---|
| 203 | P12: tokens | Four CLI tools; read/draft scope; 32 random bytes; SHA-256 only plus display prefix; secret shown once; 90 days; 3 active per tool; owner JWT/CSRF/rate/body guards; revoke final | 2026-12-05 |
| 204 | P13: transport/auth | POST /mcp only; reject Origin; failed-auth hashed-IP bucket 30/10 min before token work; generic 401; 60 token calls/10 min; 64 KB JSON; no SSE/sessions; notifications 202; specified protocol revisions | 2026-12-05 |
| 205 | P14: tools | Exactly 8 tools, read sees 2; public/owned projection and IDOR protection; content allowlists; pending proposals only; 30 proposals/day and 20 imports/day; import has no AI binding/call and validates supplied drafts | 2026-12-05 |
| 206 | P15: owner decisions | Claim once; apply via frozen db.ts functions; create gives token-owned draft; stale rev gives conflict; other apply failure restores pending; separate entity approval; note text never stored, length only audited | 2026-12-05 |
| 207 | Owner decision 2026-12-05 (Amendment A1) | Skill create requires repoOwner, repoName, displayName; shared parser exact round-trip, taken repo refused; repo fields remain forbidden on updates/templates; template create requires slug/kind/category; newId and token author at approval; facts start pending | 2026-12-05 |

### Bundle C 13o

Applied by owner delegation (2026-12-07).

| # | Decision | Answer | Date |
|---|---|---|---|
| 208 | Q1-Q4 | Every `auto_publish` stays 0; the UI never changes a setting by itself. Template categories `landing, portfolio, blog, store, dashboard, docs, other`. Workers AI drafts allowed, always marked "Check it". GitHub unauthenticated. All other spec defaults confirmed | 2026-12-07 |
| 209 | Q5 amended: "the control panel UI is English only." | All CP chrome, labels, errors and docs are English only; there is no CP language toggle and no CP i18n layer or strings catalogue. Arabic content fields (`name_ar`, `desc_ar`, `description_ar`) still exist because the public site is bilingual: wherever the CP shows or edits them it uses `dir="rtl" lang="ar"` and an RTL preview card. | 2026-12-07 |
| 210 | O-1 (open owner question, default applied = P4) | No build tool: hand-written `// @ts-check` ES modules in `worker/cp-ui/`, checked by the root strict tsc. Vite would need a package/lockfile change and a Workers Builds build command (owner). Flip later with an owner decision | 2026-12-07 |
| 211 | PR #35 follow-ups (owner-approved 2026-12-07) | F-1 memo stores only successful builds; F-2 migration 0002 partial `created_by` indexes; F-3 bulk-cap pins; F-4 comment; F-5 cp-setup lag note | 2026-12-07 |

### PR #37 audit patch owner decisions (2026-12-08)

Existing 13o defaults remain applied by owner delegation (2026-12-07). The patch-specific owner decisions below were approved on 2026-12-08.

| # | Decision | Answer | Date |
|---|---|---|---|
| 212 | L-4 | YES, applied by owner delegation: turning reapprove OFF needs the P10 confirm; ON stays one press | 2026-12-08 |
| 213 | I-1 clarification | UI intentionally hides Approve for both revoked and disabled tokens whenever tokenActive is false; Reject stays available; server behavior and admin-review.ts/proposals.ts stay unchanged (B122) | 2026-12-08 |
| 214 | Single message-only amend | One unpushed commit message corrected with equal trees, no prior push and empty trailers; full old/new SHAs and tree hash in B123. No later history rewrite authorised | 2026-12-08 |

### Bundle C 13p

Applied by owner delegation (2026-12-09).

| # | Decision | Answer | Date |
|---|---|---|---|
| 215 | P16 | No server change: no file under `worker/src/`, no wrangler file, no migration | 2026-12-09 |
| 216 | P17 | No image element; screenshots are text facts (mime, bytes, width x height, short sha256); `lib/dom.js` unchanged | 2026-12-09 |
| 217 | P18 | Per-tool toggle = per-token Enable/Disable, tokens grouped per tool; no bulk action | 2026-12-09 |
| 218 | P19 | Skills only by import; templates by a small create form (slug, kind, category) | 2026-12-09 |
| 219 | P20 | Prompts: no create, no delete; only category override, Hide, Unhide | 2026-12-09 |
| 220 | P21 | Settings shows `skills.auto_publish`, `templates.auto_publish`, `ai.drafting`; auto_publish ON needs "Confirm turn on" and a warning | 2026-12-09 |
| 221 | P22 | UI caps, enums and regexes are hints with parity tests; the server decides | 2026-12-09 |
| 222 | P23 | Show from / Hide after as UTC text inputs with a Baghdad (UTC+3) hint and an order hint | 2026-12-09 |
| 223 | P24 | Non-JSON 403 = `access_denied`, banner "Access denied. Check you are signed in with the owner account." with Reload | 2026-12-09 |
| 224 | P25 | The one-time secret lives only in the AI access screen state; gone on "I stored it", any route change and reload; copy only on press | 2026-12-09 |
| 225 | A1 (owner) | `putImage` path allows only `?rev=<positive integer>`; the item's current rev is sent; a stale rev shows "This template changed. Reload and try again."; server unchanged (B140) | 2026-12-09 |
| 226 | Open button (owner) | List rows open from a `button` that sets `location.hash` through app.js; no id in any href; `dom.js`/`safeHref` unchanged (B141) | 2026-12-09 |

## 6. [verify] items and results

| Item | How checked | Result | Date |
|---|---|---|---|
| Node version is 22.x | `node -v` | v22.23.5 | 2026-11-23 |
| `create-astro` accepts `--typescript strict` | scaffold run | Yes; create-astro 5.3.2 succeeded | 2026-11-23 |
| `tsconfig.json` extends `astro/tsconfigs/strict` | file check | Yes | 2026-11-23 |
| Action SHAs resolved live (checkout, setup-node) | `git ls-remote` output: `3d3c42e5aac5ba805825da76410c181273ba90b1 refs/tags/v7.0.1`; `949feb2413d6458794dcd2491c4babbbce0c15c1 refs/tags/v7.1.0` | checkout v7.0.1 and setup-node v7.1.0 pinned | 2026-11-23 |
| Feed thumbnail host in real fixture | `Select-String` and structural regex on `tests/fixtures/feed.xml` | `i1.ytimg.com`, `i2.ytimg.com`, `i3.ytimg.com`, `i4.ytimg.com`; parser will ignore these and construct `i.ytimg.com` URLs | 2026-11-24 |
| `media:statistics` path and `views` attribute | fixture structural check | Present at `media:group/media:community/media:statistics/@views`; first value 24 | 2026-11-24 |
| Shorts feed `playlist_id=UUSH...` works | `curl.exe` | Yes; 13 entries and same validated IDs as uploads | 2026-11-24 |
| Ruleset blocks direct push to `main` | rejected `git push origin HEAD:main` | Yes; GH013 reported required `ci` and "Changes must be made through a pull request" | 2026-11-23 |
| Task 4 focused ingest tests | `npx vitest run tests/ingest.test.ts` | 1 file/30 tests passed | 2026-11-24 |
| Task 4 full suite and build | `npm test`; `npm run build`; output check | 7 files/109 tests passed; build complete; `dist/index.html` exists | 2026-11-24 |
| Task 4 dependency audit | `npm audit --audit-level=high` | 0 vulnerabilities | 2026-11-24 |
| Real ingest idempotency | `npm run ingest` twice | First run wrote 13 items; second reported no changes; only `data/items.json` changed | 2026-11-24 |
| Three real video URLs | YouTube oEmbed for three validated IDs | HTTP 200 and author `Cue Clips` for all three | 2026-11-24 |
| Hidden archive exclusion | `npx vitest run tests/hidden-items.test.ts` | 3 tests passed; 13 normalized items all hidden; visibility filter returns none; no hidden ID appears in any generated `dist` file | 2026-11-24 |
| Task 4 final suite and build | `npm test`; `npm run build`; output check | 8 files/112 tests passed; build complete; `dist/index.html` exists | 2026-11-24 |
| Task 4 after audit fixes | `npm test`; `npm run build`; `npm audit --audit-level=high` | 8 files/132 tests passed; build complete; 0 vulnerabilities | 2026-11-24 |
| Hidden items absent from `dist` (audit) | build, then search every `dist` file for all 13 IDs and titles | 0 ID hits, 0 title hits | 2026-11-24 |
| Task 5 focused i18n suite | `npx vitest run tests/i18n.test.ts` | Failed first on missing `src/i18n/en.json`; then 1 file/12 tests passed | 2026-11-24 |
| Task 5 after i18n | `npm test`; `npm run build` | 9 files/152 tests passed; build complete | 2026-11-24 |
| Fontsource versions | `npm view <exact-package> version` for Bricolage Grotesque, Instrument Sans, Readex Pro and JetBrains Mono variable packages | All current at `5.3.0` | 2026-11-24 |
| Bricolage WOFF2 SHA-256 | `Get-FileHash -Algorithm SHA256` | `A79FDB52D4A5C76552452F69202ADD96E287401FFF03D3E8C0E38B4DCB5A99CD` | 2026-11-24 |
| Instrument Sans WOFF2 SHA-256 | `Get-FileHash -Algorithm SHA256` | `2EE17598A98D8A59E4DF8152D015BEC9AB8E4D5672CC0AB42BEF806B568E3971` | 2026-11-24 |
| JetBrains Mono WOFF2 SHA-256 | `Get-FileHash -Algorithm SHA256` | `18BE452724BFDC236C074CA94A249A7F41A86752C7D04AB258CE9ED5651F6A7E` | 2026-11-24 |
| Readex Pro WOFF2 SHA-256 | `Get-FileHash -Algorithm SHA256` | `B5815B71C48E513B5E65EB281DD53E5D6A556D6DAC511A5D2CD00D628850D5C4` | 2026-11-24 |
| Task 5 focused token suite | `npx vitest run tests/tokens.test.ts` | Failed first on missing styles; then 1 file/6 tests passed | 2026-11-24 |
| Task 5 after styles | `npm test`; `npm run build` | 10 files/158 tests passed; build complete | 2026-11-24 |
| Task 5 focused layout suites | `npx vitest run tests/layout-source.test.ts tests/layout-dist.test.ts` | Failed first on missing bilingual shell/output; then 2 files/14 tests passed | 2026-11-24 |
| Root locale redirect | built `dist/index.html` | Astro emitted meta refresh and canonical link to `/en/` with no script | 2026-11-24 |
| Layout source guard mutation | temporary `Scratch.astro` | Correctly failed on hardcoded `Hello` and inline `style="x"`; passed after removal | 2026-11-24 |
| Banned-copy dist guard mutation | temporary public JS input | Correctly failed on `most used`; 9 dist tests passed after removal | 2026-11-24 |
| Task 5 final automated suite | `npm test` | 12 files/172 tests passed, including untouched hidden-item protection | 2026-11-24 |
| Task 5 standalone build | `npm run build`; `Test-Path` | `Complete!`; EN, AR and root index files all exist | 2026-11-24 |
| Task 5 dependency audit | `npm audit --audit-level=high` | 0 vulnerabilities | 2026-11-24 |
| Task 5 built-output checks | prescribed PowerShell searches/counts | Arabic RTL found; no inline/banned/external-font hits; 4 WOFF2; 0 maps | 2026-11-24 |
| Task 5 ASCII source check | prescribed `git grep`, then exclusion of approved binaries/fixtures | Broad command reports only four binary fonts and pre-existing allowed feed fixtures; no non-ASCII text elsewhere | 2026-11-24 |
| Task 5 responsive and RTL manual check | Chrome at 390, 820 and 1440 px on `/en/` and `/ar/` | No horizontal overflow; sticky 65 px header; Arabic `lang`, `dir`, logo position, Readex Pro and 1.7 line-height correct; responsive follow labels correct | 2026-11-24 |
| Task 5 keyboard and focus manual check | Chrome keyboard-only navigation | First Tab exposes skip link with 2 px bone ring/3 px offset and focuses main; footer top link focuses header | 2026-11-24 |
| Task 5 motion, no-JS and network manual check | Chrome reduced-motion emulation, JavaScript disabled, raw HTML and Network tab | Motion tokens become 0 s; transitions/animations removed; no-JS fallback works and floating control stays hidden; site requests only `127.0.0.1:4321`; four social URLs approved | 2026-11-24 |
| Task 5 Arabic wording manual check | Owner read rendered primary strings | Main strings are correct and natural; full EN/AR table remains for PR audit review | 2026-11-24 |
| Task 6 Step 1 focused TDD | `npx vitest run tests/library.test.ts tests/slug.test.ts tests/format.test.ts` | First failed because the three Task 6 modules were missing; after implementation 3 files/25 tests passed | 2026-11-24 |
| Task 6 Step 1 full verification | `npm test`; `npm run build` | 16 files/208 tests passed; build ended `Complete!` with 3 pages | 2026-11-24 |
| Task 6 Step 2 focused i18n TDD | `npx vitest run tests/i18n.test.ts` | First failed because the new home/library keys were absent; after adding approved bilingual copy 1 file/13 tests passed | 2026-11-24 |
| Task 6 Step 3 Container baseline | `npm test` | After switching to `getViteConfig`, the unchanged suite passed 16 files/208 tests | 2026-11-24 |
| Task 6 Step 3 render TDD and build | `npx vitest run tests/home-render.test.ts`; `npm run build` | First failed on missing `Card.astro`; after implementation 1 file/15 tests passed and build ended `Complete!` with 3 pages | 2026-11-24 |
| Task 6 Step 4 script TDD | `npx vitest run tests/library-ui.test.ts tests/hero-demo.test.ts tests/video-facade.test.ts tests/back-to-top.test.ts tests/home-render.test.ts` | First failed on three missing modules plus two resize assertions; after implementation 5 files/37 tests passed | 2026-11-24 |
| Task 6 Step 4 build | `npm run build` | Build ended `Complete!` with 3 pages; each home page emits only same-origin external module scripts, and the bundles contain library, hero, facade, scroll and resize behavior | 2026-11-24 |
| Task 6 Step 5 guard verification | `npx vitest run tests/layout-dist.test.ts tests/layout-source.test.ts tests/tokens.test.ts tests/home-render.test.ts` | 4 files/48 tests passed after scratch cleanup; both scratch paths false and no mutation text remained | 2026-11-24 |
| Task 6 Step 5 mutation: dist media | temporary `src/pages/scratch.astro`; `npx vitest run tests/layout-dist.test.ts` | Failed shared policy on forbidden `<video>`; received HTML also contained the evil iframe and image; scratch deleted | 2026-11-24 |
| Task 6 Step 5 mutation: archive import | temporary `src/components/Scratch.astro`; `npx vitest run tests/layout-source.test.ts` | Failed both reusable-component archive ban and the single-importer allowlist; scratch deleted | 2026-11-24 |
| Task 6 Step 5 mutation: ember | temporary `.other { color: var(--ember) }`; `npx vitest run tests/tokens.test.ts` | Failed because `.other` is not an approved `.btn-ember` selector; mutation removed | 2026-11-24 |
| Task 6 Step 5 mutation: hidden leak | temporarily set `const ordered = items`; `npx vitest run tests/home-render.test.ts` | Failed with both hidden IDs rendered and only-hidden input producing cards; defensive filter restored | 2026-11-24 |
| Task 6 Step 6 full suite | `npm test` | 20 files/248 tests passed | 2026-11-24 |
| Task 6 Step 6 build and supply chain | `npm run build`; `npm audit --audit-level=high` | Build ended `Complete!` with 3 pages; audit found 0 vulnerabilities | 2026-11-24 |
| Task 6 Step 6 invariants | `git diff main -- tests/hidden-items.test.ts`; exact PowerShell dist scans; `Test-Path dist/index.html` | hidden-items diff empty; inline/media and banned-copy scans empty; ember count 2 across EN/AR; root exists; non-ASCII scan matched only four binary fonts and the pre-existing XML fixtures | 2026-11-24 |
| Task 6 Step 7 real-data manual | owner Chrome checks on `/en/` and `/ar/` at 390, 820 and 1440 px | Passed hero, one ember action, empty library, FAQ, no overflow, RTL, library anchor offset, back-to-top visibility/focus and same-origin-only network; found inherited sticky-target bug | 2026-11-24 |
| Task 6 Step 7 top-target TDD | `npx vitest run tests/layout-source.test.ts tests/layout-dist.test.ts` | First failed because `#top` was the sticky `header`; after separate first-body target fix 2 files/24 tests passed | 2026-11-24 |
| Task 6 Step 7 top-target manual retest | owner Chrome checks on fresh EN/AR pages at 390 px | Floating and footer links both returned `scrollY` to 0, focused separate `#top`; floating button hid again; no other issues | 2026-11-24 |
| Task 6 Step 8 sample manual | temporary fixture build; owner Chrome checks on `/en/` and `/ar/` at 390, 820 and 1440 px | Passed 8 cards/no overflow, hostile and mixed text escaping, RTL, keyboard filter/sort and focus, exact demo text, no-JS latest cards/facade/back-to-top fallback, pre-click host allowlist and one no-cookie iframe after click; found two CSS issues | 2026-11-24 |
| Task 6 Step 8 CSS TDD | `npx vitest run tests/tokens.test.ts tests/layout-source.test.ts tests/hero-demo.test.ts` | First failed because zoom lacked a no-preference gate and picker lacked a `[hidden]` rule; after fixes 3 files/23 tests passed, including reduced motion full text with zero timers | 2026-11-24 |
| Task 6 Step 8 fix retest | owner fresh EN/AR sample pages | No-JS picker hidden while facade remains usable; only card zoom rule is gated by hover plus reduced-motion no-preference; both fixes confirmed | 2026-11-24 |
| Task 6 Step 8 independent reduced-motion browser attempt | Codex Chrome connection checks | Chrome, extension and native bridge installed/enabled; extension connection failed twice and again after owner-approved new window, so skill prohibited alternate browser automation; automated zero-timer/full-text test passed | 2026-11-24 |
| Task 6 Step 8 cleanup | `git restore -- data/items.json`; `git diff --exit-code -- data/items.json` | `DATA_ARCHIVE_RESTORED`; real 13-item archive has no diff | 2026-11-24 |
| Task 6 verify: YouTube error 153 | official YouTube IFrame API reference and YouTube Help | Confirmed: error 153 means the request lacks an HTTP Referer or equivalent client identification; keep iframe `referrerpolicy="strict-origin-when-cross-origin"` | 2026-11-24 |
| Task 6 final automated verification | `npm test`; `npm run build`; `npm audit --audit-level=high`; exact dist scans | 20 files/251 tests passed; build `Complete!` with 3 pages; 0 vulnerabilities; no inline/media/banned-copy hits; ember count 2; root exists | 2026-11-24 |
| Task 6 final invariants | protected-path diffs, forbidden API scan, lockfile/data checks and full diff review | hidden-item test, archive, parsers, ingest, workflows, dependencies and lockfile unchanged; no forbidden API; no scratch residue; only known audit artifacts untracked | 2026-11-24 |
| Task 6 PR | `git push -u origin task-06-home-library`; `gh pr create` | PR #6 opened with exact title and completed body | 2026-11-24 |
| Task 7 Container `slots` option | `prompt-render` Base head slot test | Works: `renderToString(Base, { slots: { head } })` places the string inside `<head>` | 2026-11-25 |
| Task 7 sample-data full suite | sample fixture copied over `data/items.json`; `npm test`; `npm run build` | 24 files/380 tests passed; 31 pages; archive restored with no diff | 2026-11-25 |
| Task 7 Narrator reads the copy status | not checked (no browser or screen reader in the build session) | open: owner manual check | 2026-11-25 |
| Task 7 Arabic strings from `site.html` | `docs/ref/site.html` was not available to the build session; checked against `cue-prototype-v6.html` only | `prompt.copy`, `prompt.copied`, `prompt.related`, `prompt.watch`, `prompt.label` found in v6; `prompt.model`, `prompt.views`, `prompt.note`, `prompt.copyFailed` marked P in the task prompt but not found in v6, so treat them as drafts for review | 2026-11-25 |
| `@astrojs/sitemap` version for Astro 7.4.13 | `npm view @astrojs/sitemap version peerDependencies` | 3.7.6 (latest), no peer range declared, deps `sitemap` ^10 and `zod` ^4 (zod already present); publisher withastro (maintainers fredkschott, matthewp); build and sitemap output work | 2026-11-25 |
| New packages and install scripts | lockfile diff; `hasInstallScript` | Added `@astrojs/sitemap` 3.7.6, `sitemap` 10.0.0, `@types/sax`, `@types/node`, `undici-types`; all `https://registry.npmjs.org/`; no `hasInstallScript` (only pre-existing `esbuild`, `fsevents`); `sitemap` has a `prepare` script, which npm does not run for registry installs | 2026-11-25 |
| Task 8 dependency audit | `npm audit --audit-level=high` | 0 vulnerabilities | 2026-11-25 |
| Sitemap lists the root without a filter | build without `filter` | Yes: `/` was listed with a duplicate `en` alternate; the filter removes it | 2026-11-25 |
| Root redirect canonical | built `dist/index.html` | With `site` set Astro now emits an absolute canonical `https://<site>/en/`; no OG, hreflang or JSON-LD added | 2026-11-25 |
| Bundler and U+2028 in a regex literal | build | A raw U+2028/U+2029 in source breaks the Vite transform; source keeps `\u` escapes (AGENTS.md section 5 item 8) | 2026-11-25 |
| Task 8 real-data suite and build | `npm test`; `npm run build` | 28 files/518 tests; `Complete!`, 3 pages | 2026-11-25 |
| Task 8 sample-data suite and build | sample fixture over `data/items.json` | 28 files/518 tests; 31 pages; JSON-LD 16/16 parse, 0 with `<`; 0 missing hreflang targets; sitemap 30 URLs; archive restored | 2026-11-25 |
| Rich results / Lighthouse SEO | not checked (nothing deployed; needs a visible prompt) | open: Task 11 | 2026-11-25 |
| Task 9 baseline | `npm test`; `npm run build`; live ruleset API | 28 files/579 tests passed; build `Complete!`; ruleset 27892987 matched every stated constraint | 2026-11-25 |
| Task 9 Step 1 focused/full verification | focused tests; heartbeat hex; `npm test`; `npm run build` | 2 files/22 tests and 30 files/601 tests passed; heartbeat `2026-11` plus one LF; build `Complete!`; symlink case executed | 2026-11-25 |
| Task 9 Step 2 workflow policy | focused and full tests; production build | 1 file/12 focused tests and 31 files/613 tests passed; build `Complete!` | 2026-11-25 |
| Task 9 Step 3 hardened CI | focused/full tests; production build | 1 file/19 focused tests and 31 files/620 tests passed; required `ci` name/pins retained; build `Complete!` | 2026-11-25 |
| Task 9 artifact action pins | official latest release API; live `git ls-remote --tags` | upload v7.0.2 -> `cf430e030ddbb5b0abf93d22962f4752f3646cd9`; download v8.0.2 -> `9000827ccba6bdab643e8b6fd33ac0654aef8333` | 2026-11-25 |
| Task 9 Step 4 ingest workflow | focused/full tests; production build | 1 file/31 focused tests and 31 files/632 tests passed; build `Complete!` | 2026-11-25 |
| Task 9 Step 5 guard proofs | isolated mutations; clean focused suites | extra workflow/unpinned action, direct event expression, forbidden override env, missing checkout credential split, broad staging, missing stop-command wrapper, foreign artifact path and local-time heartbeat were all caught; clean 3 files/54 tests passed | 2026-11-25 |
| Task 9 Step 6 full verification | `npm test`; protected-file diff; build; audit; exact prompt scans | 31 files/633 tests passed; protected diff empty; build `Complete!`, 3 pages; 0 vulnerabilities; action pins valid; forbidden and non-ASCII scans empty | 2026-11-25 |
| Task 9 Steps 7-8 secrets/self-review | commit-range secret/email scans; full diff; section 4/6 review | no secret-like additions; only bot noreply email; no weakened/skipped test, dependency, protected-file change or unresolved implementation finding | 2026-11-25 |
| Task 9 PR #9 | push; PR create; `gh pr checks 9`; run watch | exact title/body; hardened `ci` passed all steps in 29 s (run `45587811697`); no pre-merge ingest run | 2026-11-25 |
| Task 9 audit and merge | merged HANDOFF audit log; PR API; audit verification | 31 files/645 tests after audit fixes; PR #9 squash-merged as `f519581` | 2026-11-25 |
| Task 9 repository settings | Actions workflow-permissions API; repository API | default workflow permission `read`; Actions PR approval enabled; auto-merge enabled; merged branches auto-delete | 2026-11-25 |
| Task 9 first manual ingest | `gh workflow run ingest.yml --ref main`; watch/log/API | run `45609164336` passed in 17 s; `ingest: no changes`; heartbeat unchanged; no emitted feed warning; publish skipped; no data PR | 2026-11-25 |
| Task 9 first scheduled ingest | monitored scheduled runs for 35 minutes across the 12:17 UTC slot; workflow API | no scheduled run observed; workflow `430269288` is active; accepted GitHub delay/skip risk, keep open for the next real schedule | 2026-11-25 |
| Task 9 first changed-data PR | manual run produced no changes | open: verify `gh` in publish, dispatched `ci`, required-check satisfaction, auto-merge, ruleset approval, allowlisted merge and branch deletion on the first real data change | 2026-11-25 |
| Task 9 future platform checks | schedule/history/email/Cloudflare observations | open: 00:17 UTC views update, 2026-12 heartbeat PR, failure email, 60-day activity behavior, Cloudflare bot-merge build and expected lack of post-merge `ci` push run | 2026-11-25 |
| Task 9 scheduled runs observed | Actions API and run logs | run `45706368108` published PR #11; run `45753344625` later failed the designed stale-PR alarm | 2026-11-26 |
| Task 9 required-check root cause | PR #11 rollup; dispatched run `45706480058`; official GitHub required-check troubleshooting | dispatched CI passed exact head SHA but `workflow_dispatch` is ineligible for PR ruleset evaluation; PR #11 remained blocked | 2026-11-26 |
| Task 9 required-check fix | focused/full tests; build; audit; protected diff; workflow/ASCII scans; Codex Security diff scan | 2 files/50 and 32 files/651 passed; build `Complete!`; 0 vulnerabilities; protected diff and scans empty; security scan `9e031cc0-24aa-4bbe-9014-15bd62d9d76d` sealed with zero findings | 2026-11-26 |
| Task 10 baseline and live facts | `npm test`; `npm run build`; ruleset/API/docs checks | 32 files/659 tests and build passed; 14/14 archive items hidden; ruleset still requires only GitHub Actions `ci`; Wrangler 4.168.0 published 2026-11-24 | 2026-11-26 |
| Task 10 Step 1 deploy config | focused/full tests; build; `_redirects` source/dist hash | 1 file/5 and 33 files/664 tests passed; build complete; root 301 asset bytes match; real origin and Workers-build guard active | 2026-11-26 |
| Task 10 Step 2 headers | focused/full tests; build; `_headers` source/dist hash | 1 file/5 and 34 files/669 tests passed; build complete; exact security/cache header asset bytes match | 2026-11-26 |
| Task 10 Step 3 bilingual 404 | focused red/green; i18n plus 404 tests; exact `npm test`; `npm run build` | missing page failed 3/3 first; final focused 16/16, full 35 files/672 tests and build passed; `dist/404.html` has no discovery/social metadata or hidden IDs and is absent from sitemap; transient Windows subprocess timeouts passed alone and on clean rerun without changing tests | 2026-11-26 |
| Task 10 Step 4 workflow deployment guards | focused red/green; exact `npm test`; `npm run build` | red run failed only the two new policy groups; focused 47/47 and full 35 files/672 tests passed; build complete; no workflow changed | 2026-11-26 |
| Task 10 Step 5 guard proofs | seven isolated mutations; focused/full tests; build | all seven caught after the placeholder-guard fix; the first placeholder build unexpectedly succeeded and produced the only real fix; clean focused 72/72, full 35 files/673 tests and build passed; every temporary mutation reverted | 2026-11-26 |
| Task 10 Step 6 final real/sample verification | exact full suites/builds; audit; dist/protected/scans | real and sample each passed 35 files/673 tests; builds 4 and 32 HTML pages; 0 vulnerabilities; required dist assets present; protected diff/scans clean; real archive restored exactly | 2026-11-26 |
| Task 10 Steps 7-8 secrets/self-review | complete branch diff; secret/email/unsafe/test scans; live ruleset/PR API | no secret/email/unsafe/dependency/protected change; no test weakening; ruleset unchanged with only `ci`; only bot PR #13 open; ready for exact final commit/title | 2026-11-26 |
| Task 10 PR #14 | push; PR create; metadata/check API; run watch | exact title/base/head/head SHA; required `ci` run `45850934059` passed in 19 s; no pre-connection Cloudflare check | 2026-11-26 |
| Task 10 production live record | Cloudflare build log and browser/header checks | Worker `cue` created; first production build passed on Node 22.23.5 with no compatibility-date error; `/` returned 301 and `/en` returned 307 | 2026-11-26 |
| Task 10 PR #15 preview failure | Workers Builds deploy log | `npx --yes wrangler@4.168.0 preview` failed because the Wrangler configuration was missing a `previews` block; production deploy was unaffected | 2026-11-26 |
| Task 10 preview-block fix | official Cloudflare Previews documentation; red/green deploy-config test; full suite; production build | Official docs require an empty top-level `previews` block for top-level-only settings; added it without moving assets or compatibility settings. `npx vitest run --testTimeout=30000` passed 35 files/674 tests and the build completed; three unchanged `npm test` attempts passed 673/674 with only the existing Windows Astro-config subprocess exceeding its 5 s test cap | 2026-11-26 |
| Preview behavior after merge | next PR Workers Builds check, PR comments, response headers and repository ruleset | open: preview passes; Cloudflare comments its URL; preview sends `x-robots-tag: noindex`; `ci` remains the only required check; done 2026-11-27 on PR #22 (HTTP 200, `x-robots-tag: noindex`, CSP, nosniff) | 2026-11-26 |
| Live `/404` aliases | browser or `curl.exe` against `/404/`, `/404.html` and `/404` | open: record that both aliases redirect to `/404`, which returns 200 with noindex; do not change behavior | 2026-11-26 |
| Task 11 live read-only checks | browser fetches against the production origin; GitHub REST | `/en/` and `/ar/` 200 and indexable; `/` is a redirect; `/404/` and `/404.html` redirect to `/404` (200, noindex meta); robots.txt and sitemap correct; sitemap lists only `/en/` and `/ar/`; `/_headers` and a Google verification file path are 404; ruleset requires only `ci` (15368) | 2026-11-26 |
| Task 11 local sample checks | throwaway copy built with the sample fixture plus one 209-character Arabic title | `<b>x</b>` escaped, 600-character prompt intact, hostile title escaped, rtl on `/ar/`, one valid JSON-LD block on all 18 prompt pages, hidden items absent, no verification tag anywhere; local, indicative | 2026-11-26 |
| Task 11 guard tests | red first (checklist missing), then green; seven mutations each failed one guard and were reverted | 3 site-links and 6 checklist tests | 2026-11-26 |
| Ingest bridge on a real bot PR | PR #13 and its run | FAIL: publish job failed at its run lookup (HTTP 404 on the dispatched run id); PR #13 stays blocked with auto-merge on | 2026-11-26 |
| Live ingest run #5 (`45833401114`, `schedule`) | Actions API and publish log | FAIL: publish received HTTP 404 for the just-dispatched CI run; it opened PR #13, which remains blocked | 2026-11-27 |
| Live ingest run #6 (`45900609656`, `workflow_dispatch`, on `1eaa7de`) | Actions API and publish log | FAIL: PR #18 polling found CI run `45900690771`, then `gh run watch` received HTTP 404 about one second later | 2026-11-27 |
| Live ingest run #7 (`45908107789`, `schedule`, on `6861268`) | Actions API | PASS: stale-repair path dispatched `ci` run `45908187880`, posted the bridge check, and PR #13 auto-merged as `4284e34` | 2026-11-27 |
| Scheduled-ingest irregularity | Actions run history | Three scheduled runs appeared in 16 hours (#2, #3 and #5); #3 raised the designed stale alarm and #5 hit the 404 race | 2026-11-27 |
| PR #19 helper live check | Opus audit against a real Actions run | PASS: the whole-run API polling helper was verified against a real run before merge | 2026-11-27 |
| Bridge end-to-end after PR #19 | Run #7 and PR #13 | PASS on the stale-repair path (PR #13 auto-merged as `4284e34`); new-PR path PENDING until the next bot PR | 2026-11-27 |
| PR #13 check state | GitHub API, run `45833525905` | was `action_required`, now `completed` / `failure`; it did not block the merge, and PR #13 merged without approval | 2026-11-27 |
| Task 12 baseline | fresh clone of `main` `4861cc2`; both test commands; build; audit | 38 files/700 tests (both); `Complete!`; 0 vulnerabilities; no `*.map` in `dist` | 2026-11-27 |
| Task 12 repo state | `gh api` read-only | `private false` (visibility `public`); ruleset 27892987 active, rules deletion, non_fast_forward, required_status_checks (`ci`, 15368 only), pull_request (0 approvals, squash only), no bypass; no open PR; `security_and_analysis` not visible to the builder token; code-scanning default-setup read refused (HTTP 403): `N/A: gh scope`, owner reads it in step 8 | 2026-11-27 |
| Task 12 CodeQL pin | `git ls-remote --tags https://github.com/github/codeql-action "refs/tags/v4.39.5*"` | annotated tag; `^{}` commit `915412f` used; `init/action.yml` at that commit documents `build-mode: none` as "Available for all interpreted languages" | 2026-11-27 |
| Task 12 gitleaks pin | latest tag by `git ls-remote`; checksums file from the release download URL | `v8.30.1`; Linux and Windows checksum lines in the PR body; Linux archive verified with `sha256sum --check`; `gitleaks git --help` lists `--redact`, `--no-banner`, `--exit-code` | 2026-11-27 |
| Task 12 GitHub releases pages | browser/API | not opened: the builder's network policy refused github.com release pages and the releases API; tags read with `git ls-remote` instead; release publisher not confirmed beyond the `gitleaks/gitleaks` download path | 2026-11-27 |
| Task 12 Dependabot cooldown | "Dependabot options reference - GitHub Docs" | supported: `default-days` "is supported for all package managers listed"; also `schedule.day`/`time`/`timezone` and `open-pull-requests-limit` (default 5) | 2026-11-27 |
| Task 12 free features | "GitHub security features - GitHub Docs" | code scanning, secret scanning and push protection "Available for public repositories by default"; Dependabot on all plans; private vulnerability reporting not named on that page; API read 2026-11-27: enabled | 2026-11-27 |
| Task 12 local gitleaks | official Linux 8.30.1 release, SHA-256 verified, outside the repo | `gitleaks git . --redact --no-banner --exit-code 1`: no leaks found (before and after the Task 12 commits); `gitleaks dir .`: no leaks found. Windows zip not run (Linux builder) | 2026-11-27 |
| Task 12 security step dry run | the workflow's gitleaks `run:` body executed locally with `RUNNER_TEMP` set | pass; with a wrong checksum it stops at `sha256sum` (exit 1) before `tar`; `npm audit` works without `node_modules` (lockfile only) | 2026-11-27 |
| Task 12 bug hunt | step 7 commands | unsafe HTML: only the JSON-LD line; console lines print fixed codes and counts only; no tag/branch pins; no `pull_request_target`/`workflow_run`; `github.event` only as `github.event_name` in concurrency; no package diff; audit 0 | 2026-11-27 |
| Task 12 live headers | `curl -sI` on production | not run: the builder's network policy refused the `workers.dev` host; owner or auditor re-checks | 2026-11-27 |
| Task 12 live production headers | Claude in Chrome (not the owner) | CSP, HSTS, nosniff, referrer policy and permissions policy present; no `x-robots-tag`; robots.txt and sitemap 200; `/_headers` 404 | 2026-11-27 |
| Task 12 account settings | owner confirmed (step 8); `gh api` read-only | ticked: GitHub 2FA, Cloudflare 2FA, workers.dev-only route, Dependabot alerts (204), Dependabot security updates, secret scanning, push protection; owner confirmed dependency graph on and code scanning default setup off (Advanced setup via `security.yml`) | 2026-11-27 |
| Task 12 PR checks, CodeQL alerts, preview noindex | PR | PR #21 at `d3346a4`: `ci`, `security`, CodeQL and Workers Builds success; CodeQL "No new alerts in code changed by this pull request"; squash-merged as `ff6b1cd`; preview `x-robots-tag: noindex` confirmed on the PR #22 preview (HTTP 200, CSP, nosniff) | 2026-11-27 |
| Task 13c live D1 migration features | First remote apply in Task 13e | pending: JSON functions, partial and expression indexes, and GLOB | 2026-11-28 |
| Task 13c live D1 BLOB result form | Live check in Task 13j | pending | 2026-11-28 |
| Task 13c Workers Builds D1 migration permission | First remote apply in Task 13e | pending | 2026-11-28 |
| Task 13d: the live Access JWT header has only `alg`, `kid` and `typ` | Live check in Task 13e | pending | 2026-11-28 |
| Task 13d: the live payload has integer `exp`, `iat` and `nbf`, `aud` as an array, `iss` = `https://<team>.cloudflareaccess.com`, `type` = `app`, and `email` | Live check in Task 13e | pending | 2026-11-28 |
| Task 13d: the AUD tag is 64 lower-case hex | Live check in Task 13e | pending | 2026-11-28 |
| Task 13d: the certs JSON top level is `keys` plus `public_cert` and `public_certs`, with RSA 2048 keys and `e` `AQAB` | Live check in Task 13e | pending | 2026-11-28 |
| Task 13d: `workers.dev` is on the Public Suffix List (same-site siblings) | Live check in Task 13e | pending | 2026-11-28 |
| Task 13d: the `CF_Authorization` cookie SameSite default | Live check in Task 13e | pending | 2026-11-28 |
| Bundle A D1 migration features | Owner live check after deploy | pending: JSON functions, partial/expression indexes and GLOB | 2026-11-29 |
| Bundle A Access token and certs shape | Owner live check after deploy | pending: header/payload, AUD and certs response | 2026-11-29 |
| Bundle A Workers Builds D1 migration permission | First remote deploy | pending | 2026-11-29 |
| Bundle A D1 BLOB result form | First live media read | pending | 2026-11-29 |
| Bundle A workers.dev same-site and CF_Authorization SameSite | Owner Access check | pending | 2026-11-29 |
| Bundle A M4: D1 queries per Worker invocation on the free plan; the sync loop runs 1-2 queries per item and export one per template; cron may fail around 45 items; check live | Owner live check after deploy | pending | 2026-11-30 |
| Bundle A free-tier numbers (Workers requests, CPU time, D1 rows read and written, D1 storage) | Owner reads the Cloudflare dashboard after deploy | pending | 2026-11-30 |
| Bundle A sync CPU near the 1 MB items.json limit | Owner live check after deploy | pending | 2026-11-30 |
| Bundle A D1 Time Travel availability and retention on the free plan | Owner live check | pending | 2026-11-30 |
| Bundle A Workers Builds root directory and non-production branch build flags | Owner checks the two Workers Builds projects | pending | 2026-11-30 |

### Task 13 bundle B [verify] items and owner facts

All pending; the owner steps are in `docs/cp-setup.md` section "Bundle B".

- Owner facts not needed to build, to be confirmed by the owner: whether `cue-ai` is deployed and `https://cue-ai.muatazthaaer.workers.dev/export/v1/site.json` answers 200; whether `cue-cp` is deployed with Access on, D1 created and the placeholder D1 ID PR merged; the current `youtube.auto_publish` value. The agent never called the export.
- [verify] The export URL answers 200 from GitHub runners. Result: pending.
- [verify] Sync CPU at about 1 MB of `items.json` (carried over from bundle A, B18). Result: pending.
- [verify] GitHub unauthenticated limit for `cue-cp` and 304 accounting. Result: pending.
- [verify] The shape of the GitHub rename redirect. Result: pending (the code accepts only `https://api.github.com/repositories/<id>` and its `/readme` form, one hop).
- [verify] `@astrojs/sitemap` alternates for single-language Templates pages. Result: pending live; in a throwaway build with three fixture templates the sitemap listed no URL and no alternate that was not built.
- [verify] Workers AI model name `@cf/meta/llama-3.1-8b-instruct-fast`, its free-tier neuron cost and its Arabic output quality. Result: pending.
- Open item: Owner decides whether to close PR #31 and delete branch `ingest/46616120082`; until then every hourly publish run fails on the stale alarm, and this PR's guard is not exercised live. PR #32 work left PR #31 untouched.
- Security MED-1 follow-up: MED-1 follow-up PR #32 pushed on `task-13b-followups-med1`, not merged (Stage 1 + Stage 2 audit patch pushed; re-audit pending).
- MED-1 follow-up merged as `ff41c7a` (PR #32, 2026-12-05); every B50 warning stays in `docs/cp-setup.md` Bundle C step 1.
- [verify] 13m: GitHub unauthenticated limits with the facts refresh (one extra request per `cue-cp` cron run, with the cached ETag). Result: pending.
- [verify] 13m: real GitHub refresh responses (304 accounting, rename redirect during a refresh), browser rendering and RTL fonts of the Skills pages, Workers CPU of the cron with the refresh. Result: pending.
- [verify] PR #32 symlink base case in `tests/cp-review.test.ts` ("prints review when the base site is a symlink"): skipped on the owner's Windows machine (EPERM); runs in CI. Result: pending CI.
- [verify] PR #32 final local `npm test`: owner runs it in `cue-site-pr32` and pastes the last 15 lines. Result: pending.

### Task 13n owner verification

- MED-1 follow-up merged as `ff41c7a` (PR #32). Existing warnings remain; no live use until owner review and the separate 13n security audit.
- [verify] cue-ai Access stays OFF; preview URLs OFF (HANDOFF B84), setting name and actual live state. Config preview_urls is already false. Tokens only on the production hostname. Result: pending, owner.
- [verify] Protocol revision sent by each real MCP client, and compatibility with the two specified revisions. Result: pending, owner.
- [verify] CF-Connecting-IP is present on cue-ai; record presence only, never the IP. Result: pending, owner.
- [verify] Workers CPU and D1 invocation limits for real MCP reads/imports. Result: pending, owner.
- [verify] PR ci/security (including CodeQL) and the separate Opus security audit after the owner's Claude opens the PR. Result: pending.

### Task 13o owner verification

- [verify] Workers Builds for `cue-cp` uses `worker/wrangler.cp.jsonc` and `assets.directory` resolves to `worker/cp-ui`. Result: pending, owner.
- [verify] Migration 0002 applied by the deploy command (build token D1 permission), or from the dashboard. Result: pending, owner.
- [verify] The `assets` keys and `run_worker_first` behave live; the CSP blocks nothing in the UI (browser console); module scripts are served as JavaScript. Result: pending, owner.
- [verify] Access also covers the `cue-cp` preview URLs. Result: pending, owner.
- [verify] Workers Free requests with the UI (each asset request runs the Worker). Result: pending, owner.

- [verify] `/index.html` returns 404 (assets redirect mapped by L-3); open the CP at `/`. Result: pending, owner; no live assets request made.

### Task 13p owner verification

- [verify] After the `cue-cp` deploy: Prompts, Skills, Templates, AI access and Settings load at `/`; keyboard-only pass. Result: pending, owner.
- [verify] Screenshot upload through Access (CSRF `image/*` rule, `?rev=` query, stale-rev text). Result: pending, owner.
- [verify] Clipboard prompt on "Copy" in AI access; RTL rendering of Arabic inputs; Back and the address bar after "Open" on Skills and Templates rows. Result: pending, owner.
- [verify] AI client Claude Code: config from `docs/ai-access.md`, test prompt (13p acceptance). Result: pending, owner.
- [verify] AI client Codex CLI: config from `docs/ai-access.md`, test prompt (13p acceptance). Result: pending, owner.
- [verify] AI client OpenCode: config from `docs/ai-access.md` (v2 `mcp.servers` shape), test prompt (13p acceptance). Result: pending, owner.
- [verify] AI client Gemini CLI: config from `docs/ai-access.md`; header variable expansion not stated in its docs. Result: pending, owner.
- [verify] `cue-ai` preview URLs off. Result: pending, owner.

- [verify] Selects show stored values in a real browser: AI access after an error and every editor select. Result: pending, owner.
- [verify] Tab through an editor keeps focus while editing. Result: pending, owner.
- [verify] Double-click Create token makes exactly one token. Result: pending, owner.
- [verify] B96: a D1 `db.batch()` counts as one query against the 50-per-invocation limit on Workers Free ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/), checked 2026-12-14); check live with a sync of more than 45 visible items. Result: pending, owner.

## 7. Known issues and deviations

13n mapping: prompt B31 = HANDOFF B64; prompt B32 = HANDOFF B65; prompt B33 = HANDOFF B66; prompt B34 = HANDOFF B67; prompt B35 = HANDOFF B68; prompt B36 = HANDOFF B69; prompt B37 = HANDOFF B70; prompt B38 = HANDOFF B71; prompt B39 = HANDOFF B72; prompt B40 = HANDOFF B73; prompt B41 = HANDOFF B74; prompt B42 = HANDOFF B75; prompt B43 = HANDOFF B76; prompt B44 = HANDOFF B77; prompt B45 = HANDOFF B78; prompt B46 = HANDOFF B79; prompt B47 = HANDOFF B80; prompt B48 = HANDOFF B81; prompt B49 = HANDOFF B82; prompt B50 = HANDOFF B83; prompt B51 = HANDOFF B84. Existing C1 rows remain historical. New 13n rows use these HANDOFF numbers.

### Task 13 bundle C, group C2 conflicts and defaults

| # | Conflict | Resolution |
|---|---|---|
| B66 | Existing route 404 pins (prompt mapping above) | Only tokens/proposal owner routes now assert missing-JWT 401; cue-ai /mcp asserts tokenless 401. cue-cp /mcp and unsupported token DELETE remain 404. No AGENTS text pin exists. Exact lines in PR body |
| B83 | MED-1 dependency | Merged as ff41c7a (PR #32); keep owner review/audit and auto_publish warnings |
| B67 | Owner said write scope | Stored scope draft; UI label Read and propose, UI deferred to 13p |
| B68 | Scope vs content errors | Scope violations HTTP 403; tool validation/conflict/not-found/limits are isError content results |
| B69 | Forbidden placement field on a proposal | Tool validation_failed unknown_key; owner PATCH status/unknown-key checks remain |
| B70 | Import drafting on cue-ai | No AI binding or call; omitted/invalid draft leaves fields empty and needsCheck marked |
| B71 | Import author | createdBy defaults owner; only owner or token:<valid id>; admin and cron retain defaults |
| B72 | Prompt proposals | Refused in v1 |
| B73 | Proposal create approval | Draft entity only; owner sets placements/media and separately approves; existing approval is retained by the frozen owner-edit rule |
| B74 | Stale base revision | Refused at propose time and checked again by the atomic repository write at approval |
| B84 | Shared D1 on preview URLs | Owner verifies cue-ai preview URLs OFF; production hostname only |
| B85 | Codex build adaptation | Four ordered red/green pairs; security diff `git diff bfac692^ 5de87e8` |
| B86 | Amendment A1 | Required round-trip repository names only on skill create, case-insensitive taken check; no repointing; approval creates with newId and token author without changing db.ts |
| B87 | Read-selector status vs forbidden entity status | Read tools retain status selectors; entity-write schemas/allowlists exclude status and all placement/language/scheduling fields |
| B88 | Incoming HTTP spellings and method ordering | Lowercase case-insensitive auth spellings preserve existing guards; added credential-name ban outside MCP/tokens. Every non-POST method returns 405 before POST auth checks |
| B89 | PR #35 M-1: review query budget (D1 Free: 50 queries per invocation) | Review loads skill/template targets in bulk and returns at most 200 pending proposals (SQL LIMIT 201) with the additive key `proposalsTruncated`. Superseded by B95: the `allRows` paging (one query per 50 live rows) was replaced by id-targeted reads (`getSkillsByIds`/`getTemplatesByIds`). Prompt targets keep getPrompt (no prompt proposals in v1) |
| B90 | PR #35 M-2: `list_items mine` query budget | Skills page 50; templates page 40 (owner decision via the patch prompt); listed items equal get_item. Superseded by B95: the paged allRows read and the mcp.ts media mirror were replaced by by-author queries (`listSkillsByAuthor`/`listTemplatesByAuthor`) and `getTemplateMediaByIds` in db.ts |
| B91 | PR #35 L-1, decision A2 | Review proposals carry `reason`, `tokenId`, `tokenLabel`, `tokenTool`, `tokenActive` (enabled and not revoked) and `tokenExpiresAt`. readReview has no clock (frozen cp.ts calls `readReview(db)`), so expiry is shown, not compared. The approve claim requires a not-revoked token: 409 conflict, nothing changes, reject still works. Disabled tokens stay approvable |
| B92 | PR #35 L-2: MCP `_meta` and `tools/list` cursor | Every method accepts `_meta` only as a plain object and never reads, stores, logs or echoes it; `tools/list` accepts a string `cursor` and ignores it (single page). Other params and error order unchanged |
| B93 | PR #35 L-5: token field limits re-implemented | Accepted deviation: db.ts validators are private and frozen, so proposals.ts repeats the limits. A parity test pins displayName/descriptionEn/nameEn/descEn at max and max+1 code points (ASCII and astral) against owner PATCH, and slug 64/65 against owner template create |
| B95 | PR #35 re-audit N-1 (D1 rows read) and decision D-1 | Owner D-1: additive db.ts reads `listSkillsByAuthor`, `listTemplatesByAuthor`, `getSkillsByIds`, `getTemplatesByIds`, `getTemplateMediaByIds` (no existing db.ts line changed) and one ai.ts hunk. `mine` and Review query counts are independent of table size (tests at 0 and 300 extra rows: Review 8/8, mine skills 5/5, templates 6/6) and never run the full-table list SQL. `allRows` and the mcp.ts media mirror are removed (N-4). `/mcp` live reads use the 60 s export memo from ai.ts (up to 60 s stale). Review skips a malformed stored target id (current null) instead of failing the batch |
| B96 | PR #35 re-audit N-3 (pre-existing) | `buildExport` makes 2 queries per live template, so it fails at about 21 live templates on `/mcp` and about 23 on the export. Cross-reference Bundle A M4. Fix later with `getTemplateMediaByIds` in export.ts (frozen here); cp-setup 13n says to keep fewer than 20 live templates. Fixed in `fix/b96-d1-query-budget` (B167-B170): constant query counts; see B167. |
| B97 | Owner checks after deploy | One `json_each` smoke test (a template with media in `list_items mine`, Review with a template proposal), watch D1 rows read, confirm the account is on Workers Free. Done 2026-12-09/10 on live `cue-ai` with real D1 (Workers Free), run from the owner's PowerShell via Claude Code with an owner-created Read and propose token (revoked afterwards): every call HTTP 200; `list_items mine` on a draft template with desktop media returned the item with its media (`json_each` path works); Review loaded a template update proposal with its target. D1 cost over the 24 h baseline (217 queries, 406 rows read): check 1 +48 queries / +55 rows read; Review load +11 queries / +17 rows read (limit 50 queries per invocation; B95 estimate about 8). Workers Free confirmed. `cue-cp` Observability showed no events (logs likely off), so the "Too many API requests" check rests on Review rendering plus the query count. Cleanup: test template deleted, update proposal rejected, create proposal approved. The first token attempt from a browser got 403 (Origin header rule, documented in `docs/ai-access.md`). A media upload does not change `rev`. Ids: `pr_01M9E7Y42VT6WH8Y0X3NMP7Y5P`, `tp_01M9E81JPREGYBWXCJVP76HSJ7`, `pr_01M9E8QRTRADFEF14YG14D2R67` |
| B165 | Live setup findings (2026-12-09/10) | D1 caps LIKE/GLOB patterns at 50 bytes (SQLITE_ERROR 7500), which local tests do not catch; fixed in PR #41 (migration 0001 timestamp CHECKs split; `d1-limits.test.ts` guards it). Workers Builds: the `cue-cp` build runs `d1 migrations apply` then deploy; `cue-ai` is deploy-only; preview builds off. Access is Worker-level on `cue-cp` only. `ACCESS_TEAM_DOMAIN` must be a bare lower-case hostname, otherwise the Worker answers 502 `upstream_unavailable`. PowerShell 5.1 drops quotes when JSON is passed as a child-process argument; pass the JSON through an environment variable |
| B98 | Open owner decision: created_by index | An index on `skills(created_by)`/`templates(created_by)` needs a migration; the `mine` query scans linearly until then. Decided 2026-12-07: see B107 |
| B94 | PR #35 L-3 and I-4 (docs only) | L-3 open owner decision: failed-auth buckets per hashed IP cost one D1 write each; IPv6 rotation and shared NAT remain (options: /64 bucketing, WAF rule with a custom domain). I-4: token-imported skills with empty text are drafted by the cue-cp cron with Workers AI when aiDrafting is on. Both in cp-setup 13n |

Ten pre-existing Unicode characters in historical HANDOFF text are preserved as ASCII Unicode escapes; no history removed. CodeQL result for the new branch remains pending PR security checks; no alert was suppressed.

### Task 13 bundle C, group C3 conflicts and defaults

| # | Conflict | Resolution |
|---|---|---|
| B99 | O-1/P4: no build tool | Hand-written `// @ts-check` ES modules with JSDoc in `worker/cp-ui/`; no framework, bundler or transpile; root strict tsc checks them |
| B100 | UI tests without a DOM library | Hand-written fake DOM (`tests/helpers/fake-dom.ts`); no jsdom/happy-dom dependency; innerHTML/outerHTML setters throw |
| B101 | Q5 amended | English-only chrome; Arabic content fields shown with `dir="rtl" lang="ar"` |
| B102 | P5 serving | `assets` binding with `run_worker_first`; owner JWT checked before `ASSETS.fetch`; no D1 or rate limit on asset paths; every asset response carries `cpSecurityHeaders`; GET/HEAD only, other methods 404 |
| B103 | No "live since" date | The routes carry no publish date, so the UI shows none |
| B104 | Overview content | Overview shows only what `GET /api/admin/overview` returns |
| B105 | Review details | Review entities carry no `needsCheck`; details load on demand, once per card |
| B106 | F-1 (PR #35 L-1) | The export memo stores only successful builds; a failed build is retried on the next call |
| B107 | F-2 (B98 decided) | Migration `0002_created_by_indexes.sql`: partial indexes `(created_by, id) WHERE deleted_at IS NULL` on skills and templates; production apply pending owner |
| B108 | F-3/F-4/F-5 (PR #35 I-3, I-2, L-2) | Bulk-read caps pinned at 200/200/50; review-target comment corrected; cp-setup notes token reads can lag removals by a minute |
| B109 | Known limits L-3 and I-4 | Recorded only, not fixed (cp-setup 13n items 6 and 7) |
| B110 | `/%2e%2e/app.js` | URL parsing normalises it to `/app.js` before the Worker sees it; tested as the normalised path, still behind the owner check |
| B111 | `env.ts` ASSETS type | Property form `fetch: (request: Request) => Promise<Response>`, because the existing N4 guard bans a bare `fetch(` in source |
| B112 | Red-test correction commit subject | `3eff869` is titled `test(13o): correct` without the `<what>` suffix (K7); the reason is in its body; it was pushed before the slip was seen, and amend is banned |

### PR #37 audit patch decisions and deviations

Prompt B113-B121 use the same HANDOFF numbers; B122-B125 record owner clarifications and patch evidence.

| # | Finding | Resolution |
|---|---|---|
| B113 | CQ | Hoisted SCRIPT_TAG, kept the existing assertion through that const, added i (stricter) and four mixed-case fixtures. Other script regexes are reported as pre-existing/frozen or already case-insensitive; no unsafe-HTML assertion weakened |
| B114 | L-1 | Textarea default value is one text node; value plus children refused; fake textarea/input model dirty values. No older test assertion rewritten. checked mirroring unchanged |
| B115 | L-2 | Per-kind/id in-flight guard; both decision buttons disabled only on that card; re-entry ignored; success/409/network outcomes restore the intended controls |
| B116 | L-3 and H-1 | Only asset status 200 is served; every other status, including 304, is the secured generic 404 with no Location or asset text. Cache-Control remains no-store. html_handling not added because the exact Wrangler assets pin is frozen; owner decision later; open CP at / and verify /index.html |
| B117 | L-4 | Owner decision YES, 2026-12-08, applied by owner delegation. Reapprove OFF uses the same P10 4000 ms confirm; ON remains immediate. Warning chosen from export.ts:60: When off, edits to approved Shorts reach the site without a new review. |
| B118 | I-1 | Approve rendered only for tokenActive === true; false shows the exact revoked-or-disabled reason; confirmed Reject remains. Server unchanged; see B122 |
| B119 | I-2 | Non-JSON/empty/invalid-envelope 401/403 map to unauthorized and the fixed sign-in banner; valid JSON forbidden/unauthorized and HTML 500 mappings unchanged |
| B120 | I-4 | Migration list pin relaxed by owner-approved audit item I-4: the order and the two names are still pinned. Names remain sorted and match the four-digit SQL filename pattern; init is first. Probe failed before, passed after, and was deleted |
| B121 | Out of scope | PR #37 earlier-audit I-3/I-5/I-6; PR #35 export whole-table reads and in-flight memo dedupe (B109); 13p/OAuth/live Cloudflare/token actions; html_handling; checked mirroring. No change |
| B122 | I-1 prompt/code contradiction resolved by owner, 2026-12-08 | PATCH line 51 said false tokenActive was already rejected. admin-review.ts:62 includes disabled tokens in false; proposals.ts:28 rejects only revoked tokens. Owner explicitly keeps that server behavior and intentionally makes the UI stricter for BOTH revoked and disabled tokens. Reject stays available. No edit to either frozen server file; this decision supersedes line 51 |
| B123 | One message-only amend approved by owner, 2026-12-08 | Unpushed 938e0a05e70f8706af001e7db088c651de055d98 had a CQ-prefixed body parsed as a trailer. Amended only its message to 0454c2b39927c9a341723d723f4626b4c19310d9. Tree before/after identical: 8ae772eca1589485946c4ea333216afe527129d1. Status was ahead 1 and origin still 26982fe before the amend; nothing pushed first. Exact subject unchanged, trailers empty. Exception used once; no later amend, rebase or force push. Later bodies are plain sentences and every message is checked |
| B124 | L-2 deferred-route fixture correction | 7f644f6 changes only two route keys to POST-prefixed keys after red 3399058. Initial false 404s/unhandled rejections were test setup errors; corrected red fails only on duplicate requests. Assertions unchanged; correction subject names the what and id |
| B125 | Check-run naming observed at Step 0 | ci and security were success while a separate CodeQL check failed. Treat CodeQL as required too; the orchestrator checks all applicable checks on the new head. No suppression, dismissal or workflow change |

### Task 13 bundle C, group C4 conflicts and defaults

Prompt B126-B139 use the same HANDOFF numbers; B140-B145 are added.

| # | Conflict | Resolution |
|---|---|---|
| B126 | 13p authorised ("go 13p, with codex") | Built by Codex (P1, P2, P3 red) and, after the Codex usage limit, by Claude Code (Opus 5.5) from the RESUME block (P3 green to P6), same rules; P16 kept: no `worker/src`, wrangler or migration diff |
| B127 | FU-a | `review.js` decide clears the per-card in-flight key in `finally`; a thrown error shows the `internal` banner |
| B128 | FU-b, P24, E3 | `api.js` maps non-envelope 403 to `access_denied`; `errors.js` text with Reload. E3 in `4d777b6`: `tests/cp-ui.test.ts:337` title "to unauthorized ... (I-2)" -> "to the fixed access code ... (FU-b)"; `tests/cp-ui.test.ts:340` `code: 'unauthorized'` -> `code: status === 403 ? 'access_denied' : 'unauthorized'`. No other existing assertion changed |
| B129 | P17 | No `img`, no `blob:` (source guard). The "Open image" link to `/media/<sha256>` is not rendered: `safeHref` (frozen `dom.js`) refuses that relative path, so P17's condition is never met. An `img` allowlist change needs its own owner decision and review |
| B130 | P18 | Tokens grouped under an `h2` per tool in tool-select order; per-token Disable/Enable (`PATCH { enabled }`), Revoke after 4 s confirm; no bulk action |
| B131 | P19 | The UI never calls `POST /api/admin/skills`; template create sends exactly `{ slug, kind, category }` |
| B132 | P20 | Prompts: category override, Hide, Unhide only |
| B133 | P21, S-5 | Only `db.ts:363-367` (`getSettings`) reads `skills.auto_publish` and `templates.auto_publish`; nothing approves without review on them, so the warning is "Owner decision: keep this off." `ai.drafting` accepts `workers_ai` or `off` (`db.ts:377-379`), not `'0'`/`'1'`: the checkbox sends those two values |
| B134 | P22 parities | Exported: prompt categories (`src/lib/cp/site-data.ts`), template categories and `parseGithubRepoUrl` (`src/lib/cp/validate.ts`). Literal-read: licence set (`validate.ts`), language guard and slug rule (`worker/src/db.ts`) |
| B135 | P23 | Pure `formatBaghdad` in `lib/format.js`; empty or invalid input gives no hint |
| B136 | P25 | `app.js` calls the leaving screen's cleanup before anything else renders; AI access cleanup forgets the secret and empties the old input |
| B137 | E1/E2/E4 | E1: the exact file lists `tests/cp-ui.test.ts:23` and `tests/cp-ui-screens.test.ts:383` gained the seven names (`7dea283`, `492f798`, `38683cc`, `f5d3978`, `ab242f7`, `7f40110`). E2: no existing nav or route pin needed a change. E4 not used: tests attach a `Blob` with `Object.assign(input, { files })`; `fake-dom.ts` unchanged |
| B138 | `docs/ai-access.md` | Written by Claude Code (spec said Haiku). Checked on 2026-12-09 against code.claude.com/docs/en/mcp, developers.openai.com/codex/mcp, opencode.ai/docs/mcp-servers (v2 `mcp.servers` shape with `oauth: false`, older shape noted) and the gemini-cli `docs/tools/mcp-server.md` (header variable expansion not stated). Every key stays [verify] |
| B139 | Not covered | Real MCP clients, browser rendering, RTL fonts, CSP enforcement, the clipboard prompt, the file picker, live Access |
| B140 | A1 (owner, 2026-12-09) | `cp.ts:137` reads the media rev from the query string. `putImage` accepts only `^/api/admin/templates/<id>/media/<slot>\?rev=[1-9][0-9]{0,8}$` (slot desktop or phone) and a WebP/PNG/JPEG mime; the editor sends the item's current rev; a 409 shows "This template changed. Reload and try again." under the slot; server frozen |
| B141 | Open button (owner, 2026-12-09) | `safeHref` (`dom.js:52`) accepts only `^#\/[a-z0-9/-]*$`, so `#/skills/sk_...` and `#/templates/tp_...` lost their href. Rows now open from a `button` (click, Enter, Space) through app.js `navigate`, which sets `location.hash` and routes once; hashchange skips the hash already shown. Red `7f56916`, skills fix `c340932` |
| B142 | Extra commit `8bd12f4` | `fix(13p): keep the api delete method optional in its type`: the P3 gate counted 54 tsc errors because the FU-a test stub has no `delete`; `delete` (and later `putImage`) are optional in the `createApi` return type and screens check for them |
| B143 | Survivor commits | Section 0 names `test(13p): red <topic>` plus `fix(13p): <topic>` for survivors; the code was already correct, so CORE K7 pins were used (`0d478f7`, `8d7c53c`, `f7e1a65`), each proven by its mutation. The P2 red list's enum parity and navigator/console guards had not been written; the pins add them |
| B144 | Extra correction commits | `f5d3978` (E1 list missed), `8fdb8b2` (href assertion replaced by the owner's button decision), `2d55f08` (literal Arabic in a fixture written as escapes), `e6aa043` (row lookup by id). Each body gives the reason; no assertion weakened |
| B145 | Step 0 record | Codex's Step 0 output was not committed and was lost with its session; the RESUME run measured from P3 on |

### Task 13 bundle A conflicts resolved

| # | Conflict | Resolution |
|---|---|---|
| C1 | Spec secret `ACCESS_TEAM`; 13d code uses `ACCESS_TEAM_DOMAIN` | Use `ACCESS_TEAM_DOMAIN` (question 6) |
| C2 | Sync is `system`, but `state.ts` allows no `system` move for `draft->pending_review` or `pending_review->approved` | Sync sets its status by fixed rules in its own SQL; `state.ts` unchanged (question 1) |
| C3 | Spec D12 flag and `reapprove_on_edit` have no column or transition | Derived flag plus export gate; re-approve via `hidden->approved` (question 2) |
| C4 | Spec migration command has no `-c` | Add `-c worker/wrangler.cp.jsonc` [verify] (question 12) |
| C5 | Sync cap 1 MB vs ingest checker 5 MB | Sync stays at 1 MB, error run `too_large` above it (question 8) |
| C6 | `ratelimit.ts` is listed under 13n, but the owner limit is a 13e route rule | Minimal `ratelimit.ts` now; 13n extends it (question 7) |
| C7 | Proposal approve/reject is in the route table, but proposals exist only after 13n | Read-only proposals in the review queue; approve/reject in 13n (question 3) |
| C8 | 13j "Live guard lists missing fields" vs `db.ts` guard that reports one field | `template-live.ts`, run before `transition()` and before `db.ts`'s own guard (question 10) |
| C9 | `DELETE /api/admin/{kind}/:id` for prompts: prompts have no `deleted_at` | No prompt delete route (404); owner hides prompts via transition |
| C10 | D8 says a hand-written `worker/src/env.d.ts` | A normal module `worker/src/env.ts` (exported types; no ambient globals) |
| C11 | `skills.auto_publish` and `templates.auto_publish` are seeded, but the spec gives them no rule | Stored and editable; no effect in this bundle; said so in `docs/cp-setup.md` |
| C12 | `db.ts` throws `Error('internal')` on unknown SQL errors | `http.ts` catches every throw and returns 500 `internal` |
| C13 | "One commit per sub-task" vs AGENTS.md TDD rule (red commit first) | Exactly two commits per sub-task: `test(13x): red ...`, then `feat(13x): ...`; no commit mixes sub-tasks; docs/handoff commits separate |
| C14 | Spec says the CP serves a UI at `cue-cp` | No UI until 13o: `GET /` and all unknown paths give the 404 error body |

- Task 13 bundle A limitation: audit write after the repository write is not atomic.
- Task 13 bundle A limitation: orphan media rows can remain when `setTemplateMedia` fails after `putMedia`; no GC exists yet.
- L3 outcome: `dbErrorResponse` names the field when `db.ts` supplies one, but `db.ts` returns no field for duplicates, so the route still answers `{fields:{body:'taken'}}` for a duplicate slug or repo. Naming the field needs a `db.ts` change (frozen in this bundle).
- L7: access-certs.ts copies TEAM_PATTERN with a parity test; exporting it from auth.ts is deferred to a bundle that may touch auth.ts.
- L8: orphan media is a known limitation (see above); kept.
- L9: the pushed commits have a blank line between the two trailer lines; left as is (no history rewrite).
- L10: some earlier commits mix scopes; left as is (no history rewrite).
- L11: `git grep 'Bearer '` shows hits in `worker/tests/worker-source-guards.test.ts`; they are the guard's own pattern, a false positive.
- L12: recorded only. The text of L12 was not in the resume prompt; the auditor should confirm it.
- The CSP header ends with a trailing `;`; harmless, kept.
- `db.ts` is exempt from the Date guard (it validates timestamps and builds none for writes).
- `routes/admin-sync.ts` uses `Date.parse` on stored timestamps for the Sync-now check; allowed because it parses, not reads the clock.
- The Sync-now rate check reads the last run and then writes a new one; it is not atomic, so two simultaneous clicks can both run. Accepted for a single owner.
- Test commits for e4ba3dd items follow the fix (red proven by temporary revert).

- Task 11 (in progress): the checklist is `docs/launch-checklist.md`. Open: Lighthouse, console, keyboard, share preview, avatar, About and description links, Search Console (tag in its own PR, then Verify and sitemap), and every prompt-page row until the first real prompt exists.
- Task 11 finding, HIGH (implementation fixed by PR #18 `1eaa7de` and PR #19 `6861268`; stale-repair path verified live): PR #18 added bounded polling for a just-dispatched run, but live run #6 proved that `gh run watch` could still receive HTTP 404 after the poll succeeded. PR #19 replaced that split flow with whole-run API polling. Scheduled run #7 (`45908107789`) then bridged PR #13, which auto-merged as `4284e34`. Still open: the new-PR path on the next bot PR, and the owner's OK to delete `ingest/45833401114`.
- Task 11 finding (open): scheduled ingest runs are irregular (three runs in 16 hours, two failed); `workflow_dispatch` runs work. Check after the bridge fix; GitHub may delay scheduled runs.
- Task 11 note (open): old docs-only PR #15 is still open, behind `main`, and its Cloudflare check failed from the earlier missing previews block; the owner decides whether to close it.
- Task 11 ruleset correction (resolved): PR #17 audit row 1 remains preserved below. The live ruleset has `required_approving_review_count: 0` and `require_extra_approval_for_unattributed_changes: true`; that rule applies only to Copilot pull requests and only when required approvals are more than 0, so it was not PR #13's blocker. PR #13 auto-merged 4 seconds after run #7 posted the bridge `ci` check, without approval of its `action_required` run `45833525905`, so the missing bridged check was the only blocker. Recorded history (from the prompt, not re-verified): PR #11 merged after the owner approved its waiting run.
- Task 11 schedule risk (accepted): GitHub scheduled runs may be delayed, skipped or clustered; the observed irregularity remains an accepted platform risk.
- PR #19 low L1 (open): `scripts/ci/wait-for-run.mjs` calls `spawnSync` without a timeout; address only in a future separate prompt.
- PR #19 low L2 (open): `tests/wait-for-run.test.ts` can hang instead of fail if a non-404 response is retried because its fake clock never advances; address only in a future separate prompt.
- PR #19 low L3 (open): `tests/workflows.test.ts` does not pin the publish job's `GH_TOKEN: ${{ github.token }}` mapping; address only in a future separate prompt.
- Admin-panel specification: proposed only, not owner-approved and not authorised for implementation.
- Done in Task 12 (kept for history): extend `tests/headers.test.ts`; do not rewrite it. Remaining items are `parseFeed` host/ID validation, build hygiene, `security.yml`, Dependabot for npm/GitHub Actions, `SECURITY.md`, and Cloudflare account settings. GitHub and Cloudflare two-factor authentication are on (owner confirmed 2026-11-27); Always Use HTTPS, zone HSTS, WAF and Bot Fight Mode apply only to a later custom-domain zone [verify for workers.dev]. Any Web Analytics or domain CSP change must update the test first in a PR.
- Open unchanged for later work: Task 4 lock-file/fsync lows; Task 9 lows; Arabic alt text, OG/share-image choice and the owner-approved JSON-LD `set:html` exception.
- Node v24.19.0 was initially installed; owner replaced it with required Node v22.23.5 before scaffolding.
- The prescribed robocopy command copied Astro's generic `AGENTS.md` over the project-specific file. Codex restored the captured project instructions; future scaffold copies must exclude `AGENTS.md`.
- Deleting `E:\Cue Clips Website\cue-scaffold` was blocked twice by execution policy; owner completed it manually.
- The generated `public/favicon.ico` remains in the repository but is unreferenced; deletion was blocked once by execution policy. The active SVG favicon uses only brand colors.
- Task 1 audit follow-up completed in Task 2: root lockfile engine range is synchronized to `>=22.23.4 <23`.
- Interface or plan deviations (must be owner-approved): Task 4 added optional `commitViewsOnly?: boolean` (default true) because the owner chose daily view-only commits. Task 4 audit: `cliMain(now?: Date)` is exported (test-only clock injection; `runIngest` signature unchanged), and the CLI rejects `items.json` records that are not fully normalized (exact keys, valid ID, URLs built from the ID, integer views >= 0, parseable date, unique IDs). Task 3 audit: `parseFeed` also drops entries whose `published` is not a full ISO 8601 timestamp, and reads views only as a plain integer (otherwise 0). Signatures unchanged.
- Closed in Task 4: Unicode-space hashtag-only lines now terminate prompts.
- Closed in Task 4: numeric XML character references decode once without decoding HTML-only or double-encoded references.
- Closed in Task 4: merge sorting and vanished windows compare parsed instants, not timestamp text.
- Mitigated in Task 4: recent `fast-xml-parser` risk by pinning exact reviewed version `5.12.1`; sha512 lock integrity, registry-only URLs, no install scripts, and audit guards remain active.
- Task 4 audit low (open): a run killed before cleanup (Ctrl-C, power loss) leaves `data/items.json.lock`; every later run exits 1 with `ERROR ingest: ingest-locked` until the file is deleted. The lock is not in the plan, and exit 1 is wider than "malformed local files only". CI is not affected (fresh checkout, file is ignored). Fix if cheap later: treat a lock older than a few minutes as stale, or document the delete step.
- Task 4 audit low (open): entity text inside a CDATA section is now decoded once (`&amp;` in CDATA becomes `&`), because parser entity processing was replaced with one manual pass. YouTube feeds do not use CDATA; output is still text only.
- Closed in Task 9: every workflow is checked by the shared policy; `CUE_FEED_FILE` and `CUE_DATA_DIR` (plus `SITE_URL`) fail `forbidden-workflow-env`, with isolated mutation proof.
- Closed in Task 9: the workflow runs hourly at minute 17, while the existing tested ingest policy permits views-only changes only during UTC hour 0. Serialized concurrency and the open-PR guard prevent competing publications; delayed/skipped schedules remain an accepted GitHub platform risk.
- Task 4 audit low (open): no fsync before the atomic rename; after a power loss a stale `items.json.tmp` may remain (the next run replaces it).
- Current channel-content limitation: both live feed variants expose the same 13 videos and description elements, but none of those descriptions currently contains the required `PROMPT:` marker. The resulting archive entries are intentionally hidden until the descriptions follow the agreed format.
- Task 5 approved interface note: `t(lang, key)` narrows `key` from `string` to `TranslationKey`; missing or inherited keys still throw at runtime.
- Task 6 completed: home uses `Base`, `t()`, tokens and `.wrap`; `id="library"`; only the localized page imports the archive and calls `visibleItems()`; the hero owns the only ember action; mixed-language titles use `dir="auto"`.
- Task 7 done (pending audit): `/<lang>/p/<slug>/` for every visible item and `/<lang>/c/<category>/` for every category with a visible item; `promptRoutes`/`categoryRoutes` in `src/lib/routes.ts`; three archive importers, each through `visibleItems()`; the copy button is the prompt page's one `.btn-ember`.
- Task 7 finding (fixed): Astro escapes `&` and `"` in attribute values but not `<`, so `VideoFacade`'s `aria-label` carried a hostile title's `<script>` text (inert inside a quoted attribute, but it trips every inline-script scan). The title now sits in the facade's `sr-only` text (same accessible name); `prompt-render` bans `<` inside any rendered attribute.
- Closed in the Task 7 audit: `Hero.astro` demo-picker buttons used `aria-label={item.title}` (raw `<` in an attribute; a markup title among the three newest would have failed the dist inline-script scan and CI). The title is now an `sr-only` span and the visible number is `aria-hidden` (same accessible name); `home-render` bans `<` inside any Hero attribute.
- Task 7 audit low (open): the demo-picker buttons show "1", "2", "3" but their accessible name is the title only (WCAG 2.5.3 label in name; unchanged from Task 6). Owner/design choice: add the number to the name, for example "1: <title>".
- Task 7 audit low (open): the facade thumbnail on the prompt page is `loading="lazy"` although it is above the fold at 900 px and wider (likely LCP image). Check in the Task 11 Lighthouse run; `loading="eager"` on prompt pages only if it matters.
- Task 7 audit note: two copy-script mutations are equivalent and stay uncaught on purpose: removing one of the two `clearTimer()` calls (the other still clears, and a stale click returns early), and stripping `\r` from the copied text (the HTML parser already turns CR LF into LF in `pre.textContent`, and the parser stores prompts joined with `\n`).
- Done in Task 8 (kept for history): prompt and category pages pass a basic `title`/`description` to `Base`; replace them there. Add canonical, `hreflang` (`en`, `ar`, `x-default`) and Open Graph through the head slot (slot test in `prompt-render`); both languages always build the same slugs and categories, so every `hreflang` pair exists. `videoJsonLd(item, pageUrl)` goes on prompt pages only, through the head slot; its `description` is the prompt. The Task 7 "no canonical/og/ld+json" scan is Task 7 only (it already hits the Task 5 root redirect); Task 8 replaces it with positive tests. OG image: the HANDOFF rule says same-origin, but a prompt page's natural image is the `i.ytimg.com` thumbnail; ask the owner. With decision 32 no empty category page exists, so the sitemap needs no filter. BreadcrumbList JSON-LD only if the owner asks.
- Task 9: CI's `npm test` builds the site and checks paths against real data, so the first visible prompt adds two prompt pages (and up to two category pages) without breaking CI. Running the suite against the sample fixture in CI would need a test-only data override, which the workflow guard must cover; owner decision. Watch build time against the 30 s/60 s test timeouts as items grow (sample build: 31 pages in under 1 s).
- Task 10: a prompt that becomes hidden (video deleted, prompt removed) loses its URL. Add a bilingual `404.astro` and Cloudflare `not_found_handling` [verify]; check that Workers static assets match paths case-sensitively, since slugs keep the ID's case.
- Task 11: Lighthouse on "one prompt page" needs at least one visible prompt; include the copy check on a phone (iOS Safari) and the paste comparison.
- Done in Task 12 (kept for history): `script-src 'self'` covers the external copy and facade modules; no inline code was added. `Permissions-Policy` must allow `clipboard-write=(self)` [verify browser support] and the iframe features from Task 6; CSP needs nothing new for the clipboard.
- Later: Library chips could link to the category pages as their no-JavaScript fallback.
- Done in Task 8 (kept for history): home title/description remain `home.title`/`home.description`; add canonical, `hreflang` (`en`, `ar`, `x-default`) and Open Graph through Base's named head slot; set Astro `site` when the address is known; retain trailing slashes and keep the OG image same-origin. Do not add FAQ JSON-LD unless the owner asks.
- Done in Task 12 (kept for history): keep CSP strict with `style-src 'self'`, `script-src 'self'`, `frame-src https://www.youtube-nocookie.com`, and `img-src 'self' https://i.ytimg.com data:`. Permissions Policy must allow the iframe's autoplay/encrypted-media/fullscreen/picture-in-picture features; retain `Referrer-Policy: strict-origin-when-cross-origin`. Task 6 added no inline styles or scripts.
- Task 10: Cloudflare must build pushes to `main`, including bot squash merges made with `GITHUB_TOKEN` [verify]; set deployment `SITE_URL`, reject `https://cue.example` in deployment, assess preview-build limits for about 30 monthly data PRs [verify], replace the root meta refresh with a real 301 if supported, and verify an end-to-end YouTube description update.
- Task 11: include one full ingest cycle with a real `PROMPT:` description and verify the first visible bilingual prompt and category pages.
- Done in Task 12 (kept for history): add `security.yml`/job `security` deliberately to the workflow-file and action allowlists; owner-approve and live-pin gitleaks/CodeQL actions; preserve `# vX.Y.Z` comments through Dependabot; explicitly dispatch security for bot PRs if it is required; never grant the ingest job write permission.
- Task 8 deviation (owner to confirm): AGENTS.md section 4 bans `set:html` everywhere; the prompt page uses it once for the JSON-LD block, as the Task 8 brief directs. AGENTS.md section 4 now names that single exception; `tests/no-unsafe-html.test.ts` and `tests/layout-source.test.ts` allow only that exact element, bound once to `videoJsonLd(item, ...)`, in that one file.
- Task 8: `og:title` replaces `<` and `>` in feed titles with U+2039/U+203A (`metaText`), because Astro does not escape `<` in attributes; `<title>` and JSON-LD keep the exact title.
- Task 8: to use a prompt's `i.ytimg.com` thumbnail as its share image, change `ogImagePath()` and `OG_IMAGE` in `src/lib/seo.ts` only (the prompt page already passes the item); CSP `img-src` already allows `i.ytimg.com`, but crawlers fetch it, not browsers.
- Task 9: CI builds with the placeholder unless `SITE_URL` is set; tests read the same variable, so CI may leave it unset. Add a guard that the deploy build (Task 10) never uses `https://cue.example`.
- Task 10: set the Cloudflare build variable `SITE_URL` to the real https origin (no path) before the first deploy; the placeholder must never be served or indexed. Check that `/robots.txt`, `/sitemap-index.xml` and `/sitemap-0.xml` are served as static assets with the right content types and are not blocked by `_headers` or `not_found_handling`.
- Task 11: run Lighthouse SEO and the Rich Results Test on one prompt page (needs a visible prompt); check the share preview (OG image, title) in one messenger.
- Done in Task 12 (kept for history): CSP needs no change for the JSON-LD block (`application/ld+json` is a data block, not executed, so `script-src 'self'` stays); keep `_headers` from blocking `/robots.txt` and `/sitemap-*.xml`.
- Astro 7 redirect note: with i18n redirect enabled, deleting `src/pages/index.astro` fails with `MissingIndexForInternationalization`; keeping the required redirect page builds correctly but logs a route-priority warning. The emitted `dist/index.html` is a script-free redirect to `/en/`.
- Closed in the Task 5 audit: header and footer logo links now have a 44 px minimum height (test in `tests/tokens.test.ts`).
- Closed in the Task 5 audit: Arabic copy now writes `Cue` and `Cue Clips` in Latin script, matching the wordmark, `brand.name` and the prototype v6 string for `Follow Cue Clips`. A test bans the transliteration. If the owner prefers the transliteration, revert the audit commits for this item (test and copy) together.
- Closed in Task 6: back-to-top was retested on long EN/AR pages, passive resize handling was added, and the inherited sticky-header anchor bug was fixed with a separate first-body `#top` target; both floating and footer links now return `scrollY` to 0 and focus the target.
- Task 5 audit low (open): the language link carries `lang` of the other language but its `aria-label` is in the page language, so a screen reader may read "Switch to Arabic" with an Arabic voice (and the Arabic label with an English voice). The markup is what the Task 5 prompt prescribed. Fix later: put `lang={other}` on an inner `<span>` around the visible name, or drop the `aria-label` so the accessible name is the language name in its own language.
- Task 5 audit low (open): the footer `nav` labelled `lang.label` ("Language") also holds the "Back to top" link. Give the to-top link its own place outside that `nav`, or label the `nav` differently.
- Closed in Task 6: Arabic `header.follow` now says \u201CFollow on YouTube.\u201D Remaining wording note: Arabic `home.description` ends with \u201Cin Arabic,\u201D which can read as if prompts were Arabic even though prompts are always English; owner/Claude may revise it in audit.
- Task 5 audit low (open): `src/pages/index.astro` must exist for Astro i18n, but its body is ignored (Astro's i18n redirect wins, with the route-priority warning). The emitted root is a meta refresh after 2 s with English text and no `lang`. Task 10: real 301 from `/` to `/en/`.
- Closed in Task 6: the shared HTML policy covers iframe/source/video/audio/track/object/embed/frame/frameset/portal/applet and exact thumbnail, watch-link and no-cookie embed allowlists; scratch external media correctly fails it.
- Task 5 audit low (open): `.icon-cutout` is filled with `--charcoal` (as the prompt says) while the footer background is `--raise`, so icon holes are a shade darker than the footer. Use `--raise` for cut-outs inside the footer if it shows.
- Closed in Task 6: `back-to-top.ts` registers exactly one passive scroll listener and one passive resize listener, with one animation-frame update.
- Closed in Task 7: the typed demo `pre.demo-live` is `aria-hidden` but scrolls (`overflow: auto`, 11rem cap), so Chrome's keyboard-focusable scrollers can give it a tab stop inside `aria-hidden` for long prompts. The `p.sr-only` copy keeps the text available. Revisit with Task 7 (for example a non-scrolling clipped demo with the full prompt on the prompt page).
- Task 6 audit low (open): `p.library-filter-empty` is rendered but `library-ui.ts` never shows it; it is only reachable if every card of a chip is skipped as malformed. Wire it or remove it.
- Task 6 audit low (open): the library eyebrow reuses `library.categories` ("Categories") above the "Prompt library" heading. Owner wording choice: drop the eyebrow or give it its own key.
- Task 6 audit low (open): the `aria-live` region is only the `<strong>` number, so a screen reader hears "5" without "Prompts shown". Put `aria-live` on the whole count line if it matters.
- Task 6 audit low (open): Safari can show its native `details` marker next to the "+" (`list-style: none` does not hide `::-webkit-details-marker`).
- Closed in Task 7 (`altKey` ignored, tested): the facade does not skip Alt+click (download in some browsers); the prompt lists only Ctrl, Meta, Shift and non-left buttons.
- Closed in Task 7 (now `480x360`, tested): thumbnails declared `width="480" height="270"` while `hqdefault` is 480x360; CSS sets the real size, so there is no visible effect.
- Task 6 audit note: `Base.astro` and `Header.astro` changed outside the prompt's file list to fix the owner-found `#top` bug; the change is tested in `layout-source` and `layout-dist`. Making `.top-target` sticky or positioned is not guarded (unlikely).

- Task 9 audit low (open): the `publish` job checks out the tip of `main`, not the commit the `ingest` job read; if another data PR merges between the two jobs, this run's artifact (built from the older `main`) replaces it. Both are built from the same feed, so the difference is usually only view counts; fix later by passing the ingest commit to publish.
- Task 9 audit low (open): re-running a failed `publish` job reuses `ingest/<run id>`, so `git push` is rejected if the branch already exists; if `gh pr create` fails after the push, an `ingest/<run id>` branch without a PR remains. Owner: delete that branch on github.com, then start a new run (do not re-run the old one).
- Task 9 audit low (open): when a younger ingest PR is open, the summary says `no changes` although this run's data is dropped (the next run recomputes it).
- Task 9 audit low (open): `check-ingest-artifact.mjs` reads a file fully before the 5 MiB check; an oversized artifact fails closed but can use a lot of memory.
- Task 9 live finding (fix in `task-09-fix-ci-status`): GitHub does not evaluate checks from `workflow_dispatch` for pull-request required checks, even on the exact head SHA. The fix waits for and validates that run, then uses the GitHub Actions app's `checks: write` permission to create the required `ci` check on the same SHA. It also repairs validated stale `ingest/<run id>` PRs, including PR #11, without accepting fork or malformed branches.
- Task 10 audit (open): on Windows, `tests/deploy-config.test.ts:120` (four `astro.config` subprocess loads) goes past the 5 s Vitest default, so local `npm test` shows 673/674; `npx vitest run --testTimeout=30000` passes 674. CI on Linux passes. Fix later with an explicit per-test timeout.
- Task 12: `security` is not a required check (decision 116): bot `ingest/*` PRs cannot trigger it, so requiring it needs an ingest bridge first (later prompt).
- Task 12: Dependabot PRs will often fail `ci` by design, because `tests/workflows.test.ts` pins exact action SHAs and `tests/lockfile.test.ts` pins two package versions; each is a proposal handled by the owner with a new prompt.
- Task 12: Cloudflare zone items (Always Use HTTPS, zone HSTS, WAF, Bot Fight Mode) and registrar items stay `N/A` until a custom domain exists.
- Task 12: Task 13 inputs: Access, D1 and admin paths need their own headers and robots rules in Task 13, not here.
- Task 12: the `security` job downloads gitleaks from github.com release assets; a new gitleaks version means a new reviewed PR that changes `GITLEAKS_VERSION` and `GITLEAKS_SHA256` together (Dependabot does not update them).

### Task 13 bundle B conflicts resolved

| # | Conflict | Resolution |
|---|---|---|
| B1 | Spec wants one shared validator, but the `publish` job runs no `npm`/`tsx`, so the `.mjs` checker cannot import TS | TS validation in the `ingest` job, a structural `.mjs` re-check in `publish`, and a parity test (P5) |
| B2 | Spec section 2 item 6 allows only the fixed `site.json` URL, but media come from `/export/v1/media/<sha>` | AGENTS.md also allows the media URL built from a validated sha256 |
| B3 | Spec 13i `visibleItems(items, cp)` vs "`hidden-items.test.ts` unchanged" | Optional `cp`; a source test forces the pages to pass it (P6) |
| B4 | Spec "nothing live disappears" vs a build rule that hides every unapproved item | Seed guard plus counts guard (P1); owner rollout steps in `docs/cp-setup.md` |
| B5 | 13h and 13i ship in one PR while `data/cp/site.json` is still the 13b seed | The seed guard keeps the gate off until the first real pull (P1) |
| B6 | Spec says hreflang lists only existing languages, but `Base.astro` always emits both | Optional `languages` prop, default unchanged (P8) |
| B7 | No language-switch target for a single-language template page | The other language's templates index, else its home page (P8) |
| B8 | Spec does not say when `/[L]/templates/` is built | Only with at least one matching template (P7) |
| B9 | Spec 13l test "cron retries" vs 13m "facts refresh" | 13l retries `pending`/`rate_limited`; 13m refreshes stale `ok` (P11) |
| B10 | Spec `needs_check` names are snake_case, API keys are camelCase | Follow `db.ts`: snake_case (B25) |
| B11 | Spec `approve_anyway` is not in bundle A's transition body allowlist | `approveAnyway`, skills only (P11) |
| B12 | Bundle A config test allows only the `DB` binding | Add the `AI` binding to `wrangler.cp.jsonc` only; see B21 for the guard test it also touches |
| B13 | Spec "download follow-gate stays" but the prototype is not in the repo | Deferred; a plain link in 13k (P7) |
| B14 | `system` cannot move skills to `pending_review` | The import inserts the row with a fixed status in its own SQL (P11) |
| B15 | Spec file list for 13h has no apply script | An `--apply` mode inside `check-ingest-artifact.mjs` (P2) |
| B16 | Spec architecture says "same run" but the workflow has two jobs with different credentials | Fetch in `ingest` (read-only), apply in `publish` (P2) |
| B17 | "One commit per sub-task" vs the AGENTS.md TDD red-first rule | Exactly two commits per sub-task; docs and handoff commits are separate |
| B18 | Bundle A deferred "[verify] sync CPU at about 1 MB" to 13h | Owner live check in `docs/cp-setup.md`, not an agent step |
| B19 | Hard blocker 7: `parseGithubRepoUrl` in `src/lib/cp/validate.ts` uses a lazy `{1,100}?` repo group and the `i` flag, while spec threat 5 shows a greedy `{1,100}` | Decided by Claude on the owner's standing delegation (owner said 'do the best/heavy lifting'), relayed through the Claude Code blocker report on 2026-11-30; no section 5 row records a separate owner answer. The accept sets are not the same: the `i` flag also accepts an uppercase scheme, host and `/TREE/` (for example `HTTPS://GITHUB.COM/o/r` or `https://github.com/o/r/TREE/x`), which the spec regex rejects; the owner and repo classes already allow both cases and the host is still github.com, so no other host can be reached. The lazy group also strips one trailing `.git` (`r.git` gives `r`, where the spec captures `r.git`), so `o/..git` and `o/...git` reduce to `.` and `..` and are rejected. `validate.ts` is not edited; a test pins `.../r.git` giving `r` |
| B20 | The prompt expects shared 30 s and 120 s timeout settings, but `vitest.config.ts` has none | Leave `vitest.config.ts` and the existing constants alone; apply the rerun rule (`--testTimeout=30000`, once, per file); new process-spawning tests get an explicit 30_000 timeout in their own file |
| B21 | `worker-source-guards.test.ts` bans a `"ai"` config key for both Worker configs, which 13l's required `AI` binding violates | Done in 13l: the ban stays for `wrangler.ai.jsonc` and for every other key; `wrangler.cp.jsonc` may carry exactly the `ai` binding, and `wrangler-config.test.ts` pins its exact shape |
| B22 | P8 needs the language switch of a single-language page to leave the same-path default, but the file list names only `Base.astro` | Optional `switchHref` prop on `Base.astro`, `Header.astro` and `LangLink.astro` (default unchanged, so every existing page is byte-identical; three baseline heads and headers are compared in `layout-dist.test.ts`). `Header.astro` and `LangLink.astro` are not on the no-diff list |
| B23 | `tests/i18n.test.ts` pins the exact key list, so 18 new keys fail it | `expectedKeys` lists the 18 new keys; every other check in that file is unchanged and passes |
| B24 | A `templates.css` import in `TemplateCard` adds a stylesheet link to the home head, and P8 says the heads of existing pages are unchanged | The home row uses a text-only `compact` card and `TemplateCard` imports no CSS; the three template pages import `templates.css`. Owner can ask for thumbnails on the home row later (that would add one stylesheet link to the home page) |
| B25 | P11 puts the warning codes `archived`, `fork` and `no_license` and camelCase names in `needs_check`, but `db.ts` (frozen) accepts only `description_en`, `description_ar`, `category`, `tags`, `install_command` and re-validates the stored list on every PATCH, so a stored warning code would break every later edit | `needs_check` holds the five snake_case names; the three warnings are derived from the row (`archived`, `is_fork`, a null licence) and returned as `warnings` next to the skill |
| B26 | P11 ties `approveAnyway` to `no_license` in `needs_check` (see B25) | Approving a skill whose licence is null needs `approveAnyway: true`; `guardSkill` already requires `facts_status` ok, so only skills that went through a facts fetch can be approved at all. The key is allowed on skill transitions only; elsewhere it is still the generic unknown_key 400. On a skill move other than to `approved` it is a 400 `approveAnyway: invalid` (B29) |
| B27 | The prompt lists `{ skill }` for the 202 response and `{ item }` is the shape of every other create | The import answers `{ skill, warnings }` for both 201 and 202 |
| B28 | The prompt says a workflow `git add` runs "after the --paths check on that same list" | `--apply` checks its own list with the same anchored patterns, the existing `git ls-files ... --paths` check still runs on the whole tree, and the `git add` reads the NUL list that `--apply` wrote |
| B29 | Audit PR #30 L11: `approveAnyway` was accepted silently on skill moves other than to `approved` | Stricter option: the key, `true` or `false`, on any other skill move answers 400 `approveAnyway: invalid` before any write or audit entry; approval is unchanged (B26) |
| B30 | CodeQL `js/file-system-race` on PR #30 (`scripts/ci/check-ingest-artifact.mjs`, `lstatSync` then `readFileSync` on `cp/site.json` and each media file) | Fixed: each file is opened once and every check runs on that handle (`readRegularFile`: `O_NOFOLLOW` where the platform has it, `fstatSync` for type and size, bounded read from the same fd). Reasons and exit codes are unchanged; an unreadable media file now answers `invalid-cp` instead of throwing. The 13h reviewer must re-review this file |
| F1 | MED-1 review workflow step summary | Dropped: `workflow-policy.ts` is frozen. The PR body line, warning annotation, no auto-merge and required CI remain. |
| F2 | MED-1 detection | `scripts/ci/cp-review.mjs` uses per-URL detection and fail-closed review; counts and text-only updates remain automatic. |
| F3 | Review signal | No label or draft; PR body line, workflow warning and absent auto-merge signal owner review. |
| F4 | Review PR lifecycle | A review PR blocks later data PRs; the existing stale alarm remains the owner signal. |
| F5 | LOW-2 | Large visible-set shrink is a review reason, not a rejection. |
| F6 | LOW-1 | Refuse only visible-today to zero-visible-next; current archive is all hidden. |
| F7 | Parallel work | C1 runs in parallel; shared files are append-only and rebase is forbidden. |
| F8 | Deferred L7 and L8 | Templates meta description and breadcrumbs are in `src/`, outside this scripts/workflow PR. |
| F9 | Deferred L10 | Daily skill-import cap is in Worker route code, outside this PR. |
| F10 | L9 | Not done; needs owner `OK L9`. |
| F11 | L12 | PR #30 process deviations and trailer note recorded only. |
| F12 | PR #31 | Untouched: owner decides whether to close PR #31 and delete `ingest/46616120082`; stale alarm continues until then. |
| F13 | PR #32 Stage 2: per-field `url_in_text` | url_in_text is per field (old vs new); type change outside stars, forks, pushedAt, downloadBytes, sortOrder, rev, category (`TYPE_FLEX_KEYS`) forces review (unknown_shape); audit AUDIT-PR32 INFO-2 noise removed; applied by owner delegation (2026-12-04). `updatedAt`/`createdAt` are not in `NON_URL_KEYS` (unknown keys stay URL-bearing), so they are not listed. A null to text change on another text field (e.g. `descriptionEn`) is a type change and goes to review. |
| F14 | PR #32 Stage 2: M12 equivalent mutation | `MAX_TOTAL_BYTES` (80 MiB = 83886080) is unreachable: at most 200 files x 409600 bytes = 81920000. Removing it changes no behaviour, so it is pinned by a source test (`3f4be6a`); kept as defence in depth. Applied by owner delegation (2026-12-04). |
| F15 | PR #32 Stage 2 finding: tampered local media stays on disk | `cp-pull.ts` refetches a local media file whose bytes do not hash to its name, but the write loop skips names already present, so the tampered bytes stay in `public/media/cp/` after a `changed` run (shown with a temporary assertion, not committed). `cp-pull.ts` is outside Stage 2 scope; the publish job's `--apply` re-checks every artifact media hash. Fix in a later PR (write when the reused bytes differ). |
| F16 | PR #32 Stage 2 worktree | Case B: `task-13b-followups-med1` was checked out in the main folder, so Stage 2 used local branch `pr32-stage2` in `cue-site-pr32`, pushed with `git push origin HEAD:task-13b-followups-med1`. |
| F17 | PR #32 LOW-B | Not delivered: `54da437` added only the missing Content-Type test; the LOW-5 gaps and the two-way parity corpus are deferred (audit LOW-B: record as not done). |
| F18 | PR #32 Stage 2 strict tsc | Two new errors from the C9 tests fixed with `String()`; the pre-existing error at `tests/check-ingest-artifact.test.ts:55` (helper return, not an assertion) fixed with an `in` check; 54 -> 53. |
| F19 | PR #32 delta patch (AUDIT-PR32-DELTA) | F19 (owner delegation, 2026-12-04, audit AUDIT-PR32-DELTA): flex keys change type only null <-> number|string (D-2); linear text URL regex (D-1); a cp-review exception gives internal_error and review, exit 0 (D-5); promoting URL text already on main auto-merges, documented residual risk (D-3). `15b6650`/`294d0d1` (D-2), `df03b18`/`a534793` (D-1), `75d9450`/`c1a2045` (D-5), D-3 in the delta handoff commit. Why: stars -> object/array and sortOrder -> string auto-merged; textUrl took 27 s at 160k chars (98 s at 200k in the red run); exceptions exited 1 with a stack trace. visible() unchanged: `cp-pull.ts` `visibleCount` approves `String(item.id)` (numeric id 5 matches prompt '5'), so a string-only check in cp-review would diverge from cp-pull; an id that cannot become a string now gives internal_error and review. |
| B33 | Existing tests pin `/api/admin/tokens*`, `/api/admin/proposals/*` (and possibly `/mcp`, settings, audit) to 404, and possibly the AGENTS.md "not authorised" line (bundle C) | The ONLY assertions that change, each in the red commit of the group that adds the route; 13m adds no route and changed no 404 pin. The AGENTS.md authorisation line is not pinned by any test (13m AGENTS commit `9e9a71e` changed no test) |
| B42 | Spec 13m says "facts refresh", but stars and `pushed_at` are exported, so each refresh could open a bot PR and redeploy every hour (bundle C) | Churn guard; one request per run; owner fields never touched (P16) |
| B43 | The spec gives no rule for a repository that disappears after approval (bundle C) | `facts_status = 'not_found'`, shown in the CP; never auto-hidden (P16) |
| B44 | Spec section 6 lists "Sort options Latest and Stars" without a sort date or control (bundle C) | `pushed_at` for Latest; two static pages and a link switch, no client script (P1, P2) |
| B50 | The security audit MED-1 follow-up (no auto-merge for URL changes in `site.json`) was not done when bundle C was planned, and bundle C makes AI proposals possible (bundle C) | MED-1 follow-up merged as `ff41c7a` (PR #32) before the 13m PR; merged into `task-13m-skills-pages` with a normal merge (`1ed7bfa`). Every B50 warning stays in `docs/cp-setup.md` Bundle C step 1 |
| B52 | `tests/i18n.test.ts` pins the exact sorted key list, so the 19 new `skills.*` keys fail it (13m) | `expectedKeys` lists the 19 new keys (as B23 did for 13k); every other check in that file is unchanged; no existing key had one of these names |
| B53 | P16 says a 304 stamps only, but the frozen `worker/src/github.ts` returns a 304 as `ok` with the cached body (13m) | The cached body goes through the same churn guard; it holds the facts last written from GitHub, so a 304 stamps only (tested with a matching cache entry). No change to `github.ts` |
| B54 | The file list names `src/pages/[lang]/index.astro` "or its home component"; the templates row lives in `Library.astro` (13m) | Both change: `Library.astro` gets optional `skills`/`skillsHref` props and renders the teaser after the templates row only when non-empty (byte-identical output when absent, tested); the home page passes them |
| B55 | P2 asks to reuse the prompt page copy component; the prompt page copies through a page script tied to the prompt box (`scripts/copy-prompt`), not a component (13m) | No copy button on the skill page; the install command is text in `<pre><code>`. No CSP change |
| B56 | No date helper exists in `src/lib/format.ts`, which is not on the 13m file list (13m) | A pure `formatSkillDate` in `src/lib/cp/skill-routes.ts`: UTC calendar date, `en` or `ar-u-nu-latn`, the locale rule of `formatViews` |
| B57 | P16 sets `not_found` on a 404; the 13l retry also bumps `rev` there (13m) | The refresh does not bump `rev` on `not_found` (`facts_status` is not exported, so no bot PR is needed and an owner edit in progress is not refused); stamps `facts_fetched_at` |
| B58 | The 13m session was interrupted after a one-test red commit (`1fb2909`) (13m) | A second red commit (`8f2f03e`) completed the red set before any code; one `test(13m): correct` commit (`a3b332f`) fixed four wrong red assertions (subject says three); listed in the PR body |
| B59 | PR #33 audit L-7: the stale SELECT also picked draft, rejected or hidden rows (13m) | P16 narrowed: the facts refresh only picks skills whose status is exported (approved, published, as in `worker/src/export.ts`); draft, pending_review, rejected and hidden rows no longer spend the one-per-run slot or GitHub quota (PR #33 audit L-7) |
| B60 | PR #33 audit M-1: a deleted and re-created repository at the same owner/name would pass its facts to the approved skill (13m) | M-1: a 200 whose repository id differs from the stored `repo_id` stamps only and logs `repo_changed`; facts are never copied from a different repository; the owner resolves it in the CP |
| B61 | PR #33 audit L-3/L-4: a failed facts write starved the queue; a rev-guarded write that changed nothing was logged as success (13m) | L-3/L-4: a failed facts write stamps the row and logs `write_failed` (no queue stall); a guarded UPDATE that changes 0 rows logs `rev_conflict`, never `ok` or `no_change` |
| B62 | PR #33 audit L-7 needs a status filter, but the 13m guard banned every status literal in `skill-facts.ts` (13m) | Stricter option: the guard still bans every status literal there except the exact stale SELECT filter `status IN ('approved', 'published')`, which must appear exactly once; the "never sets a status" rule is unchanged |
| B63 | PR #33 final check 9.6 found raw non-ASCII in `tests/skills-render.test.ts` (Arabic fixture text, U+202E, U+00A0), written in 13m when the Write tool turned `\u` escapes into raw characters; the patch allows that file for the L-6 directives only (13m) | Stricter option: the ASCII rule for every changed file wins; the three characters are `\u` escapes again (same strings at runtime, 26/26). `tests/skill-routes.test.ts` has the same defect (lines 36, 157, 159: Arabic fixture text) but was not on the patch's allowed-file list; its three lines were escaped in the PR #33 re-audit commit |

- [verify] Bundle B follow-ups final `npm test`: Codex shell captured only the Vitest banner, not a completion summary. Owner must run `npm test` in PowerShell and paste the last 15 lines; record that actual result here.
- [x] Bundle B follow-ups mutation table: killed and restored cleanly: fail-open parse (`tests/cp-review.test.ts`), `repoOwner` non-URL (`tests/cp-review.test.ts`), text URL detection removed (`tests/cp-review.test.ts`), review auto-merge (`tests/workflows.test.ts`), detector after apply (`tests/workflows.test.ts`), LOW-1 guard removed (`tests/check-ingest-artifact.test.ts`), LOW-3 Content-Type check removed (`tests/cp-pull.test.ts`).
- [x] PR #32 audit-patch Stage 1: MED-B workflow tests (`3e82290`), LOW-A own `__proto__` fail-closed (`7f8bde0`), `autoPublish` `gate_changed` (`3a12772`), and LOW-E open-once reads (`fd335f7`). `SECURITY.md` is part of this PR file list.
- [x] Stage 2 (2026-12-04, Claude Code): LOW-B cp-pull gap tests and two-way parity corpus NOT done, deferred (`54da437` added only the missing Content-Type test; see F17); 7.1-7.3 matrix cases added `825730b`, `7d429b4`, `2660b39`, `68ff132` (match-by-id test already in the audit form, `9399836`); all 13 planned mutations killed, M12 by `3f4be6a`; LOW-D note `34ecd5e`; D1 per-field `url_in_text` `0410012`/`710a184`; HANDOFF rows in the `docs: PR #32 Stage 2 handoff` commit.
- PROGRESS (PR #32 Stage 2): done S0, D1, C1-C10, M (13/13 killed), LD (note only), H, B, V; delta patch D-2, D-1, D-5, D-3 done (F19); head = the commit after `c1a2045` that carries this line.
- D-4 deferred: null<->value on non-flex keys forces review once (noise, F13).
- D-6 deferred: site.version not compared.
- D-7 deferred: 1e400 and -0 not rejected; no URL bypass.
- D-8 deferred: FIFO at cp/site.json blocks; not reachable from a zip.
- D-9 deferred: text blind spots (bare domain, javascript:, data:); text renders as text only.

PR #30 audit patch behaviour notes:
- M1: a failed cron retry (403/429, GitHub down, unparsable facts, or a repository id another row owns) now stamps only `facts_fetched_at`; the queue orders by `COALESCE(facts_fetched_at, created_at)`, so one failing row no longer blocks newer ones. `facts_fetched_at` on a non-ok row means "last attempt"; 13m reads it only for ok rows.
- L5: `no_license` is reported only when `facts_status` is ok; a 202 rate-limited import returns `warnings: []`.
- L6: a caller-supplied draft (13n) goes through `validateDraft` (the AI draft checks, exported from `ai-draft.ts`); a failing draft leaves the four fields empty and makes no AI call.

PR #30 audit follow-ups, not in the audit patch (one line each):
- L4 (`AUDIT-PR30.md`): the 13i parity test checks only zero/non-zero; export `visibleCount` from `scripts/cp-pull.ts` and assert it equals `visibleItems(items, cp).length`. Needs a `scripts/` change, so the 13h reviewer must accept it.
- L7: every Templates page has the same meta description; use the template's own description (through `metaText`) on the detail page.
- L8: the Templates detail and category pages have no home breadcrumb, and "Templates" is plain text when no index is built.
- L9: `public/media/cp/**` is not marked `binary` in `.gitattributes` and has no immutable `Cache-Control` in `public/_headers`; both files are outside bundle B, owner decision.
- L10: skill import has no daily cap beyond the shared owner rate limit (2 GitHub calls and 1 Workers AI call each); add one in `admin-skills-import.ts`.
- L12: process deviations (commit order, red tests edited in green commits, B20 timeouts, strict tsc 49 to 54, `Header.astro`/`LangLink.astro` outside the file list, the N5 behaviour change in `template-live.ts`) are recorded; no code change.
- Security MED-1 (`SECURITY-AUDIT-PR30-13H.md`), owner decision pending: a CP export reaches `main` through the auto-merged bot PR with no human review; option (a) no `--auto` when `data/cp/site.json` changes, or (b) `needs-review` when any URL is new or changed.
- Security LOW-1: the publish job does not re-run the counts guard, and nothing rejects an `items.json` with every item hidden.
- Security LOW-2: the counts guard stops only a drop to exactly 0, not a large shrink.
- Security LOW-3: the `site.json` Content-Type is never checked.
- Security LOW-4: every hourly run downloads all media again; reuse local files whose bytes hash to their name.
- Security LOW-5: `cp-pull.test.ts` gaps (`items_unreadable`, a non-seed site with visible today > 0, `MAX_TOTAL_BYTES`, `TOTAL_MS`, conflicting dimensions) and one-directional validator parity.

N5 strict tsc (typescript 5.9.3), 49 errors left after the `worker/src` fixes, none fixed on purpose:
- frozen files: `scripts/ingest.ts` (2), `vitest.config.ts` (1);
- test files outside the section 3 list: `tests/wait-for-run.test.ts` (16), `tests/prompt-render.test.ts` (5), `tests/home-render.test.ts` (4), `tests/seo-head.test.ts` (5), `tests/ingest.test.ts` (2), `tests/back-to-top.test.ts` (1), `tests/helpers/cp-app.ts` (1), `worker/tests/db.test.ts` (4), `worker/tests/template-live.test.ts` (3), `worker/tests/http.test.ts` (1);
- test files in the list but "add tests only": `worker/tests/sync.test.ts` (1), `worker/tests/m5-13f.test.ts` (1, a deliberate key-order fixture), `worker/tests/m5-13j.test.ts` (1), `tests/check-ingest-artifact.test.ts` (1);
- root causes: `.astro` module typings missing for the render tests (needs `astro/client` types or a `tsconfig.json` change), the hand-typed `D1Database` in `worker/src/db.ts` (frozen; "Promise-only D1 types" is already a deferred item), and `Uint8Array<ArrayBufferLike>` versus `BodyInit` in test code.

N7: `worker/src/ai.ts` memoises a failed export (`{ ok: false }`) for 60 s, so a transient D1 error is served as 500 for up to a minute. Accepted.


### PR #38 audit patch decisions and deviations

| # | Finding / decision | Resolution |
|---|---|---|
| B146 | H1 | Select properties restored after all six paints; pure editorSelects/promptSelects; frozen DOM and fake DOM untouched. |
| B147 | M1 with E5, owner decision | M1 wins over original E5. changedFields stays generic. `prepareSave('template', { nameEn: 'Old' }, { nameEn: '' })` returns `{ fields: { nameEn: '' }, errors: { nameEn: 'required' } }`; errors block every PATCH and focus the first field. Optional clears become null; separate required-name screen tests added. |
| B148 | M2 | Unplaced errors show a banner and focusable other-errors list; placed-only errors stay inline. |
| B149 | M3 and extra leave race | Guard main/say/showError/navigation by route; stale cleanup cannot replace newer cleanup. Late token POST discarded before storing a secret or loading tokens. |
| B150 | M4 | One request in flight for create/import and editor actions; disable controls; finally resets busy and repaints, retaining field-error focus. |
| B151 | M5 | Refresh only field extras and Arabic preview; refresh placement/preview hints; capture selected Blob on change; clear obsolete aria-describedby after a field error clears. |
| B152 | L1 with E6/E7 | Open uses native click only; Enter/Space reach click in a browser. Authorized keyboard assertions replaced; original click checks kept. |
| B153 | L2 | Transitions retain unsaved fields and take the new rev; Save still accepts the server item. |
| B154 | L4 | Skills preview descriptionAr only; templates nameAr then descAr; no English fallback. |
| B155 | L5 | Delete focuses confirm-delete; Escape cancels without a request and restores editor-delete focus. |
| B156 | L7 with E8 | Null/unsafe preview URL shows No preview link yet. without an anchor; preview updates without rebuilding the editor. |
| B157 | L8 with E9 | Mocks return requested token ids; missing rows throw; two-row and Enable/Revoke replacement checks pass and kill append mutation. Source behavior was already correct. |
| B158 | Docs correction | import_skill creates a skill directly with pending_review (not draft) and created_by token:<id>; not a proposal or in list_my_proposals; Review and owner approval required. |
| B159 | E1 | Added lib/selects.js to both exact module lists; screens list remains sorted. |
| B160 | Deferred L3/L6/L9 | L3 generic save 409 banner/currentRev unused; L6 settings checkbox while confirmation armed; L9 bad-path call throws by existing pins and route-validated ids. Explicit patch deferrals; no implementation. |
| B161 | M3 messages, owner decision | Four callers pass unchanged messages to navigate(hash, message). A live call sets one pending shell message, consumed after the new route clears status. Stale navigation cannot set it; stale say/main/showError stay dropped. Earlier say-before-navigate rejected because routing clears status. E10 unused; existing message assertions unchanged. |
| B162 | Approval test synchronization | 8f796e0 adds a wait for Approve to be enabled after the Back to draft response; all existing assertions unchanged. Previous test clicked during an in-flight request. |
| B163 | Mutation follow-ups | H1 list-status survived; eabf396 waits for the replacement select and kills it. M-M1-5 initially ran against the wrong file, then the requested Templates name pin killed it; no assertion weakened. Final 42/42 distinct mutations killed. |
| B164 | P8 gate retry and limits | First full run: frozen deploy-config.test.ts:125 timed out (2495 passed, 1 failed, 1 skipped). Unchanged file rerun 7/7; unchanged full rerun 2496 passed, 1 skipped. No timeout/config/frozen edit. No finding found wrong beyond supplied docs correction; real browser/live checks pending. |
| B166 | B96 frozen-test load flakes | The prior deploy-config.test.ts and hidden-items.test.ts timeouts were machine-load flakes: paired HEAD/base 4439f8d runs in HEAD, base, HEAD, base order all passed 11/11. The two long tests took 17.6/11.8, 28.7/13.4, 27.3/18.7, and 22.4/16.5 seconds respectively against the 30-second test limit. No code or test change for them. |
| B167 | B96 measured query counts | Before to after: export L=1/L=30 6/64 to 5/5; export P=1/P=260 4/9 to 5/5; new sync V=1/V=120 7/245 to 10/11; unchanged sync 6/125 to 9/9; publish check small/large 9/305 to 10/10; scheduled V=E=120 369 to 15. After: cue-ai site L=1/L=30 5/5 and MCP live list 9/9. Before export used 1 settings + paged P/S/T table reads + 2L media reads; sync used 1 settings + 1-2 reads/writes per visible item + 2 run writes; publish used 1-3 per entry + 2 run writes. After: export 5 fixed reads; syncFromMain 9 fixed queries plus one per 100-statement write batch; scheduled reserves 15 more for the tail. |
| B168 | B96 batch rule | [Cloudflare D1 limits](https://developers.cloudflare.com/d1/platform/limits/) says a `db.batch()` call "counts as a single query against it, not one query per statement" under Queries per Worker invocation (50 Free), checked 2026-12-14. Workers limits also lists subrequest categories without saying which covers D1; rely on D1's explicit rule and leave live confirmation [verify] in section 6. |
| B169 | B96 design | `db.ts` appended `allPromptRows`, `allSkillRows`, `allTemplateRows`, `allTemplateMedia` (metadata, no BLOB), and `publishStatement` reusing private guarded builders. `sync.ts` reads each table once, keeps items/site order, batches at most 100 writes, budgets 45 whole-schedule queries with 15 reserved for the fixed tail, records `query_budget` on partial runs, and resumes on the next run. A failed batch throws and rolls back its chunk without a finished sync run; earlier chunks can remain. No exported signature changed except the authorised SyncRun error code. |
| B170 | B96 tests and mutations | New helper and 3 budget test files cover exact export bytes/media, row/run/audit parity, query counts, T5 planner, T6 near-1 MB partial progress (4,128 items/1,048,514 bytes/3 runs), T7 transaction rollback, T8 revision race, T9 real cue-ai routes, and the N=1/N=120 growth guard (test commit `17b26a9`, docs commit `0f90271`). M1-M4 and M5-M14 were killed and restored. Guard fail proof: a scratch per-template query made export/template 125 versus 6; restored guard 7/7. Final G3 passed after B171 load check. |
| B171 | B96 cp-site timing load check | Unchanged `tests/cp-site-data.test.ts` passed 81/81 in all six runs. Verbose duration of the timed test: HEAD 812, 758, 1633 ms; base `4439f8d` 452, 421, 499 ms. Each passing assertion proves its internal `parseCpSite` measurement was below 1000 ms; Vitest does not print that exact internal value on pass, and the 1633 ms test duration includes work after the assertion. The prior full-suite 1608.4185 ms parse assertion was a load flake. No frozen file edited. Repeat full G3 passed with 0 failures; no exception applied to a failing assertion. |

## 8. Environment notes

- Test-only CLI overrides: `CUE_FEED_FILE` replaces the network feed with a local fixture, and `CUE_DATA_DIR` redirects reads/writes to a temporary data directory. Neither may be set in a workflow.
- Anything unusual about this PC or install: Windows PowerShell; repository path contains spaces; Node v22.23.5 installed.
- Claude left `task-01-audit-pr-body.md` and `task-01-audit.patch` as untracked local artifacts; Codex has not altered or committed them.

## 9. Audit log

One block per PR. Severity: critical, high, medium, low. Critical, high and medium are fixed before merge. Low may be fixed or recorded in section 7 with the owner's agreement.

### PR #1: chore: task 1 audit fixes and handoff

Audited by: Claude on 2026-11-24. Commit audited: `db105a0` on `main`, `4cffe0f` on the audit branch. Merged as `4c0c601`.
Commands: `npm ci` ok, `npm test` 3 files/4 tests passed, `npm run build` ok, `npm audit --audit-level=high` 0 vulnerabilities, CI `ci` passed.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | medium | `AGENTS.md` section 5 item 8 | Invisible-character escape example was corrupted. | Restored the `\\u202E` escape example. | `1889959` | fixed |
| 2 | low | `package.json`, `tests/engines.test.ts` | `engines.node` allowed Node 24 despite the Node 22 requirement. | Added a failing guard test, then restricted the engine to `>=22.23.4 <23`. | `36ca3dd`, `6757874` | fixed |
| 3 | low | `README.md` | Setup used `npm install` instead of reproducible `npm ci`. | Changed setup command to `npm ci`. | `ae723f2` | fixed |
| 4 | low | `package-lock.json` root metadata | Root `engines.node` still had the old range because the web editor could not open the generated lockfile. | Ran `npm install --package-lock-only`; only the root engine range changed to `>=22.23.4 <23`. | Task 2 `73f8ef7` | fixed |

Result: merged and ready for Task 2. Other recorded low notes: unreferenced scaffold ICO; unsafe-HTML guard intentionally matches the current never-do list; CI has no timeout/concurrency yet.

### PR #2: feat: parse prompt, model and category from video descriptions

Audited by: Claude on 2026-11-24. Merged as `551be90`.
Commands: focused suite 29 passed, full suite 33 passed, build ok, audit 0 vulnerabilities; CI passed before merge.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | medium | `src/lib/parse-description.ts` | U+2028/U+2029 inside a `PROMPT:` or `MODEL:` line broke marker matching. | Failing test, then `s` flag on the marker patterns. | `eb30661`, `ee04ad3` | fixed |
| 2 | low | `tests/parse-description.test.ts` | No test for C1 control characters. | Added test. | `eb30661` | fixed |
| 3 | low | `src/lib/parse-description.ts` | Hashtag-only line with a Unicode space is not treated as the prompt end. | None yet. | - | open (section 7) |
| 4 | low | `tests/parse-description.test.ts` | Literal Arabic and emoji in test source (ASCII-only rule). | Converted to `\u` escapes. | Task 3 audit `4f8bfe4` | fixed |
| 5 | low | `docs/HANDOFF.md` | Stale status line. | Rewritten in Task 3 handoff and audit. | Task 3 | fixed |

Result: merged and ready for Task 3.

### PR #3: feat: parse youtube feed and merge into archive

Audited by: Claude on 2026-11-24 at `db0813f`. Owner supplied `task-03-audit.patch`; Codex applied six commits, ran tests/build, and pushed through `dcc74b0`. PR squash-merged as `3d8ec41`.
Commands: `npm ci` ok, `npm test` 6 files/58 tests before and 75 after (focused 23 before, 40 after), `npm run build` ok, `npm audit --audit-level=high` 0 vulnerabilities, lockfile 361 packages all `https://registry.npmjs.org/` with sha512.
D1-D19: D1, D2, D3, D4, D5, D10, D11, D14, D15, D16, D17, D18 pass; D6-D9, D12, D13, D19 not applicable (no scripts or workflow changes). Mutations: 18 tried; 6 survived at first (DOCTYPE check, XML validator, HTML entities, window `>=`, input mutation, key order), all caught after the audit tests.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | high | `tests/parse-feed.test.ts`, `tests/merge-items.test.ts` | Six mutations survived; the DOCTYPE test passed even without the DOCTYPE check, because its input had no entries. | Guard tests with a valid entry; boundary, immutability and key-order tests. | `8b90811` | fixed |
| 2 | medium | `src/lib/parse-feed.ts:60` | `published` not validated; an empty date became the oldest window date and hid every vanished archive item. | Drop entries without a valid ISO 8601 timestamp. | `5c16966`, `1172feb` | fixed |
| 3 | medium | `src/lib/merge-items.ts:51` | Sort used `localeCompare`, so ID order depends on the machine locale (PC and CI could write different bytes). | Code-point comparison. | `5c16966`, `1e49aed` | fixed |
| 4 | low | `src/lib/parse-feed.ts:36` | Views accepted `1e3`, `12.5`, `0x10` and unsafe integers. | Plain digits only, else 0. | `5c16966`, `1172feb` | fixed |
| 5 | low | `tests/parse-feed.test.ts`, `tests/merge-items.test.ts` | Literal Arabic and emoji in test source. | `\u` escapes. | `4f8bfe4` | fixed |
| 6 | low | `docs/HANDOFF.md` | "handoff commit pending" stale; PR #2 audit log incomplete; open lows missing from section 7. | Updated. | this commit | fixed |
| 7 | low | `src/lib/parse-feed.ts` | Numeric character references kept literally; text date comparison; new dependency published 11 days ago. | Recorded. | - | open (section 7) |

Result: merged and ready for Task 4. Four low follow-ups from section 7 were closed or mitigated at Task 4 start with failing regression tests.

### PR #4: feat: add youtube ingest script

Audited by: Claude on 2026-11-24 at `313f2ad` (base `3d8ec41`). Pushing from the audit session returned 403, so fixes are delivered as `task-04-audit.patch` (7 commits, last one is this audit log).
Commands: `npm ci` ok, `npm test` 8 files/112 tests before and 132 after, `npm run build` ok (`dist/index.html` exists), `npm audit --audit-level=high` 0 vulnerabilities, `git status --porcelain` clean after build and tests. CI not checked from the audit session (no push).
D1-D19: D1, D2, D3, D4, D5, D6, D7, D8, D9, D10, D11, D14, D15, D16, D17, D18, D19 pass after fixes; D12, D13 not applicable (no `.github` changes; `ci.yml` unchanged). Data: `data/items.json` has 13 records, exact `Item` key order, valid IDs, URLs built from IDs, all hidden, bytes identical to `serializeItems`, LF, single final newline, no invisible characters; `data/channels.json` holds only id, name and `feed: shorts`. Hidden-item `dist` search: 0 of 13 IDs and 0 of 13 titles found. Adversarial timing: 200k-character hashtag and whitespace lines under 20 ms; 1 MB entity bodies about 0.2 s; 1500 entries 0.13 s; 100k-item merge 0.1 s; `runIngest` with 100k stored items 0.5 s.
Mutations: 42 tried. 8 survived at first: 6 real (CLI hour gate replaced with a constant, `runIngest` 2 MB check removed, timeout 10 s changed to 60 s, status 200 widened to any 2xx, invalid code-point guard removed, raw error message logged), all caught after the audit tests; 2 equivalent (removing the empty-feed guard or the fetch-failure return is still covered by the downstream empty-parse guard).

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | high | `tests/ingest.test.ts:132` | The "body over 2 MB" case was not XML, so it passed with the `runIngest` size check removed (a test that cannot fail). | Added a valid feed padded over 2 MB. | `c52ea82` | fixed |
| 2 | medium | `scripts/ingest.ts:278` | CLI wiring of the UTC hour 0 views-only gate was untested (replacing it with `true` or `false` passed). | Exported `cliMain(now)`; tests at 05:00Z (no write) and 00:30Z (views written). | `9e6caa3` | fixed |
| 3 | medium | `scripts/ingest.ts:145` | `items.json` validation checked only types: a stored `url` such as `javascript:`, a foreign `thumb`, a bad ID, extra keys, negative or fractional views, or duplicate IDs were accepted and written forward. | Full record validation and unique IDs; 9 CLI cases exit 1 with the file unchanged. | `e967c27` | fixed |
| 4 | medium | `tests/hidden-items.test.ts:35` | Guard hard-coded 13 records, all hidden; the first new video or first `PROMPT:` description would fail CI on `main`. | Invariant checks for every record; visible filter tested with sample data; `dist` check kept for hidden IDs. | `6670eb7` | fixed |
| 5 | medium | `tests/ingest.test.ts` | Fetch rules not pinned: 10 s timeout value and "status must be 200" (201/204/206 accepted by a `response.ok` mutation). | Timeout spy test and non-200 2xx tests. | `abf2da8` | fixed |
| 6 | medium | `tests/parse-feed.test.ts` | Invalid code-point guard untested; without it `&#x110000;` throws and the whole feed is dropped. | Test that invalid references stay literal and the entry survives. | `abf2da8` | fixed |
| 7 | low | `scripts/ingest.ts:307` | Mapping of unexpected errors to `local-error` untested. | CLI test with an unwritable tmp path. | `7dde9a4` | fixed |
| 8 | low | `scripts/ingest.ts:206` | Stale lock after a killed run blocks later runs with exit 1. | Recorded. | - | open (section 7) |
| 9 | low | `src/lib/parse-feed.ts:44` | CDATA text is now entity-decoded once. | Recorded. | - | open (section 7) |
| 10 | low | `scripts/ingest.ts:220` | Daily views commit depends on a run inside UTC hour 0. | Hourly minute-17 schedule, serialized workflow and existing UTC-hour policy tests; no hourly views-only commits. | `22d7ba3` | fixed in Task 9 |
| 11 | low | `scripts/ingest.ts:240` | Test-only env overrides need a workflow guard. | Shared all-workflows policy rejects `CUE_FEED_FILE` and `CUE_DATA_DIR`; mutation proof recorded. The separate fsync low remains open in section 7. | `723a30f` | fixed in Task 9 |

Earlier audit fixes confirmed intact: U+2028/U+2029 marker matching, code-point ID tie-break, published-timestamp validation, plain-digit views, DOCTYPE/ENTITY rejection before parsing. Lockfile: only change is the exact `fast-xml-parser` 5.12.1 pin; all `resolved` URLs on `registry.npmjs.org`; install-script packages unchanged (esbuild, fsevents). No new dependency or npm script.
Security scan (owner-run, 2026-11-24, 18 files): 0 verified findings; 1 low fixed (prototype-name hashtag lookup such as `#constructor` returned an inherited value instead of `other`) in the two commits on top of `59711c5` (test, then fix).
Result: ready to merge after the patch is applied and pushed, `ci` passes, and the owner-run security scan has no unfixed high or medium finding.

### PR #5: feat: layout, tokens and bilingual routing

Audited by: Claude on 2026-11-24 at `16e54d4` (base `6927c44`). Fixes delivered as `task-05-audit.patch` (6 commits, last one is this audit log); commit IDs below are from the audit branch and change when the patch is applied with `git am`.
PR: title exact, base `main`, branch `task-05-layout-i18n`, `ci` pass at `16e54d4`. PR body has all sections; [verify] results are inside "Tests and verification" (Astro redirect) rather than a separate heading.
Commands: `npm ci` ok, `npm test` 12 files/172 tests before and 13 files/183 after, `npm run build` ok (`Complete!`, 3 pages), `npm audit --audit-level=high` 0 vulnerabilities, `git status --porcelain` clean after build and tests. Dist checks (prompt step 4): `dist/en/index.html`, `dist/ar/index.html`, `dist/index.html` exist; `dir="rtl"` on line 1 of the AR page; no inline `<style>`, `style=`, `on*=` or inline `<script>`; no banned words or Google Fonts hosts; 4 `.woff2`; 0 `.map`; non-ASCII in `src`/`tests` only in the four binary fonts and the pre-existing feed fixtures. Hidden items: 13 of 13 hidden, 0 IDs found in `dist/`.
D1-D19: D1 (0 invisible, 0 non-ASCII added lines), D2, D10, D11 (lockfile and `package.json` unchanged), D14, D15 (only the approved `TranslationKey` narrowing), D16 pass; D3-D9, D12, D13, D17-D19 not applicable (no parser, `scripts/` or `.github/` change). Brand colours, logical properties, weights, motion, no external requests, text-only rendering: pass after fixes.
Mutations: 63 tried on the guard tests (tokens 15, layout-source 11, layout-dist 14, i18n 16, back-to-top 6, touch target 1). Before the audit 15 of the 56 applicable survived: `fill="white"`, `transition: all`, durations in seconds, named colour `red`, `font: 700` shorthand, a dropped footer social icon, `most-used`, Arabic "most used" without tanween, an AI name in Arabic script, U+200F in Arabic copy, Arabic-Indic digits, plus 3 below; the back-to-top script had no test. After the audit all are caught except 3: root `index.astro` redirect target (equivalent: Astro ignores that page body), `inlineStylesheets: 'auto'` (equivalent while the CSS bundle is over 4 KB; any inline `<style>` is still caught in `dist`), external `<iframe>` (not covered; Task 6 requirement in section 7).

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | high | `tests/tokens.test.ts` | Guards could not fail for rules they claim: `fill="white"` or `color: red`, `transition: all`, durations in `s`, `font: 700 ...` shorthand all passed. | Paint values only tokens or `currentColor`; no `white`/`black` anywhere; `all` removed from allowed transition words; seconds banned in transition/animation; font shorthand weights checked. | `00a5da7` | fixed |
| 2 | high | `tests/i18n.test.ts` | Copy rules were English-only: `most-used`, Arabic "most used" without tanween, AI names in Arabic script, U+200E/U+200F/U+061C and Arabic-Indic digits all passed. | Hyphen/space-tolerant English pattern; Arabic stems and AI names after removing diacritics and unifying alef; bidi-mark and Arabic-digit checks. | `35a1746` | fixed |
| 3 | medium | `src/i18n/ar.json` | Arabic copy transliterated the brand (8 values) while the wordmark, `brand.name` and the prototype's reused string (`Follow Cue Clips` -> Arabic with Latin `Cue Clips`) use Latin; prompt question 5 says reuse prototype strings. | Test, then Latin `Cue` / `Cue Clips` in those 8 values; no other wording changed. | `35a1746`, `22bbe2d` | fixed |
| 4 | medium | `tests/layout-dist.test.ts:79` | Removing a footer social icon passed, because the YouTube URL is also in the header follow button. | Footer must hold exactly the four `.social-link` anchors, in order, each with its URL and translated `aria-label`. | `5a71107` | fixed |
| 5 | medium | `src/scripts/back-to-top.ts` | Floating control untested (manual check impossible on a short page). | `tests/back-to-top.test.ts` with fake `window`/`document`; 6 mutations caught. | `5a71107` | fixed |
| 6 | low | `public/favicon.svg:4` | Mask colours changed from white/black to bone/charcoal, so the luminance mask drew the bone ring at about 85% opacity. | Test, then the gap drawn with a charcoal circle; no mask, brand colours only. | `00a5da7`, `d0b82fd` | fixed |
| 7 | low | `src/styles/base.css:150` | Logo home links 32 px tall (other header links 44 px). | Test, then `min-block-size: 44px` on `.brand`. | `00a5da7`, `d0b82fd` | fixed |
| 8 | low | `src/components/LangLink.astro:17` | `aria-label` in the page language on an element with the other `lang`. | Recorded (prompt-mandated markup). | - | open (section 7) |
| 9 | low | `src/components/Footer.astro:37` | "Back to top" sits inside the `nav` labelled "Language". | Recorded. | - | open (section 7) |
| 10 | low | `src/i18n/ar.json` | `header.follow` drops "YouTube"; `home.description` "in Arabic" ambiguity. | Recorded as owner wording choices. | - | open (section 7) |
| 11 | low | `src/pages/index.astro` | Page body ignored by Astro i18n; root is a 2 s meta refresh. | Recorded for Task 10. | - | open (section 7) |
| 12 | low | `tests/layout-dist.test.ts:98` | Same-origin check skips `iframe`/`source`/`video`/`object`/`embed`. | Recorded as a Task 6 requirement. | - | open (section 7) |
| 13 | low | `src/styles/base.css:281`, `src/scripts/back-to-top.ts:18` | Icon cut-outs charcoal on a raise footer; no resize update. | Recorded. | - | open (section 7) |

Arabic review: grammar and spelling correct; key parity exact (21 keys, same order); every value except `brand.name` differs from English. Wording natural for UI (`\u0628\u0631\u0648\u0645\u0628\u062a\u0627\u062a` for "prompts" matches the prototype's usage). Brand fixed as item 3; two optional wording changes in section 7.
Security scan: not required by the playbook (no change under `scripts/` or `.github/`; `src/scripts/back-to-top.ts` is a browser script with no network, storage or HTML writes). The owner may still run it.
Result: ready to merge after the patch is applied and pushed and `ci` passes.

### PR #6: feat: home page with hero demo and filterable library

Audited by: Claude on 2026-11-24 at `84409c7` (base `d3db4e1`). Fixes delivered as `task-06-audit.patch` (4 commits, last one is this audit log); commit IDs below are from the audit branch and change when the patch is applied with `git am`.
PR: title exact, base `main`, branch `task-06-home-library`, `ci` pass at `84409c7`. PR body has what changed, clarifications, owner answers, tests, guard proofs, EN/AR table, manual checks, [verify] results, open scenarios and Task 7/8/12 notes.
Commands: `npm ci` ok, `npm test` 20 files/251 tests before and 21 files/285 after, `npm run build` ok (`Complete!`, 3 pages), `npm audit --audit-level=high` 0 vulnerabilities, `git status --porcelain` clean after build and tests. Prompt step 6 dist scans: no inline `<style>`, `style=`, `on*=`, inline `<script>`, `<iframe>`, `<video>`, `<object>`, `<embed>`; no banned copy or Google Fonts host; `btn-ember` 2 across EN/AR; non-ASCII only in the four fonts and the pre-existing feed fixtures. `tests/hidden-items.test.ts` byte-for-byte unchanged; `data/`, `scripts/`, `.github/`, parsers, `visible-items.ts`, `package.json` and lockfile unchanged.
D1-D19: D1 (0 invisible characters added), D2, D10, D11, D14, D15 (planned `filterAndSort`, `slugFor`, `promptPath`, `formatViews`, `embedSrc` signatures), D16 pass; D3-D9, D12, D13, D17-D19 not applicable (no parser, `scripts/` or `.github/` change). Brand tokens only, one ember action, logical properties, weights, transform/opacity motion, text-only rendering, `visibleItems` boundary, no-cookie facade built only from a validated ID, `i.ytimg.com` thumbnails with `no-referrer`, iframe `strict-origin-when-cross-origin`: pass after fixes. Client scripts: no `innerHTML`/`set:html`, URLs only from the validated ID, only `textContent`/`setAttribute`/`hidden`/`append`; no slow regex; loops bounded (20 typing ticks, one pass over cards).
Mutations: 90 tried on the new guards. Before the audit 23 of 89 guard mutations survived (locale ID compare, in-place input sort, slug cut ending in `-`, ID regex without `^` or `$`, reduced-motion query string changed, picker never revealed, malformed card left visible, unparseable date accepted, resize update outside the frame, an ungated second hover zoom rule, protocol-relative `img`/`a`/`link`/JS URLs, eager thumbnails, ember hex aliased to another variable, hero showing hidden items or more than three, screen-reader prompt removed, a component `<style>` block, a 40 px control). After the audit all are caught except 1: making `.top-target` sticky (not guarded, recorded in section 7).

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | medium | `tests/helpers/html-policy.ts:25`, `tests/layout-dist.test.ts:140` | Same-origin check (any value starting with `/`) accepted protocol-relative `//evil.example/...` for `img`, `link`, `script`, CSS `url()`; `a` check skipped `//` links; JS check skipped `'//host'` strings. A third-party request before a click could pass every guard. | `\/(?!\/)`; `a` check covers `//`; JS check bans quoted `//host`; new `tests/html-policy.test.ts` (6 accepted, 11 rejected cases). | `10949d1` | fixed |
| 2 | medium | `src/components/Hero.astro:54` | Screen-reader copy of each prompt (`p.sr-only`) had no `lang="en" dir="ltr"`, so on `/ar/` the English prompt is read with the Arabic voice (Global Constraint: prompt text always English, ltr). | Test, then `lang="en" dir="ltr"`. | `f79cac6` | fixed |
| 3 | medium | `src/components/VideoFacade.astro:18` | Facade link had `target="_blank" rel="noopener noreferrer"`: not in the prompt ("a normal link to `item.url`") and against the site rule that external links open in the same tab. | Test, then removed. | `f79cac6` | fixed |
| 4 | medium | `tests/hero-demo.test.ts`, `tests/library-ui.test.ts`, `tests/back-to-top.test.ts`, `tests/video-facade.test.ts`, `tests/library.test.ts`, `tests/slug.test.ts` | Listed cases without a failing test: reduced-motion query string, picker revealed by the script, malformed cards hidden and unparseable dates skipped, resize waits for a frame, 12-character/prefixed IDs, code-point (not locale) ties, input order kept, slug cut ending in `-`. | Tests added; each matching mutation now fails. | `3b93237` | fixed |
| 5 | medium | `tests/tokens.test.ts:134` | Owner-found reduced-motion zoom fix was guarded only by "a gated rule exists"; a second ungated `.card:hover ... transform` passed. Ember could be re-declared as `--accent: #FF5A36` and used elsewhere. | No hover transform outside the hover plus no-preference block; `#FF5A36` only once, as `--ember`. | `3b93237` | fixed |
| 6 | low | `tests/layout-source.test.ts`, `tests/tokens.test.ts`, `tests/home-render.test.ts` | Prompt rules untested: no `<style>` blocks in components, 44 px targets, hero shows at most three visible items, thumbnails lazy. | Tests added. | `3b93237` | fixed |
| 7 | low | `src/components/Hero.astro:56`, `src/scripts/library-ui.ts`, `src/components/Library.astro:22`, `src/styles/home.css:398`, `src/scripts/video-facade.ts:11`, `src/components/Card.astro:24` | Focusable scroller inside `aria-hidden`; unused filter-empty element; "Categories" eyebrow; count live region; Safari details marker; Alt+click; thumbnail size attributes. | Recorded. | - | open (section 7) |

Owner manual-check fixes verified: `#top` target (separate first-body element; moving `id="top"` back to the header, after it, or removing it fails `layout-source` and `layout-dist`), reduced-motion zoom (ungating fails `tokens`, now also for extra rules), picker hidden without JS (removing `hidden` or the `[hidden]` rule fails `layout-source`/`home-render`).
Arabic review: grammar and spelling correct, wording natural for UI; key parity exact (53 keys, same order); every value except `brand.name` differs from English; Latin `Cue`/`Cue Clips`; no Arabic-Indic digits (views use `ar-u-nu-latn`, for example `1.2 \u0623\u0644\u0641`). Optional: `library.empty` could say `\u0645\u0642\u0627\u0637\u0639 Shorts` instead of `\u0641\u064a\u062f\u064a\u0648\u0647\u0627\u062a \u0627\u0644\u0642\u0646\u0627\u0629 \u0627\u0644\u0642\u0635\u064a\u0631\u0629` to match the English "Shorts"; the PR table shows `video.frameTitle` with a shadda that the file does not have (either spelling is correct).
Security scan: not required by the playbook (no change under `scripts/` or `.github/`); the three new browser scripts make no network request, use no storage and write no HTML. The owner may still run it.
Result: ready to merge after the patch is applied and pushed and `ci` passes.

### PR #7: feat: prompt and category pages

Audited by: Claude (Opus, a different agent from the builder) on 2026-11-25 at `cdafadb` (base `d68a957`). Fixes delivered as `task-07-audit.patch` (4 commits, last one is this audit log); commit IDs below are from the audit branch and change when the patch is applied with `git am`.
PR: title exact, base `main`, branch `task-07-prompt-pages`, `ci` pass at `cdafadb`, mergeable. PR body has what changed, clarifications, owner answers, tests, guard proofs, EN/AR table, dist checks, sample run, [verify] results, open scenarios and Task 8-12 notes. The audit did not reuse the builder's test or mutation results; everything below was rerun.
Commands: `npm ci` ok, `npm test` 24 files/380 tests before and 24 files/385 after, `npm run build` ok (`Complete!`, 3 pages on real data), `npm audit --audit-level=high` 0 vulnerabilities, `git status --porcelain` clean after build and tests. Prompt step 6 scans on real data: scan 1 and 3 no output; scan 2 only `dist/index.html` (Task 5 root redirect); `dist/{en,ar}/{p,c}` absent; non-ASCII only in the four fonts and the two pre-existing feed fixtures. `tests/hidden-items.test.ts`, the sample fixture, `data/`, `scripts/`, `.github/`, `package.json`, lockfile, `slug.ts`, `visible-items.ts`, `library.ts`, `Base.astro` unchanged.
Sample-data run (`tests/fixtures/items.sample.json` over `data/items.json`, restored with `git restore`): 24 files/380 tests pass (before fixes), build 31 pages: 8 prompt pages and 6 category pages per language. Each prompt page exactly one `btn-ember`, each category page none; every same-origin link and fragment resolves (0 broken); no hidden ID in any dist path or file; no inline script; images only `i.ytimg.com` with `no-referrer`; `youtube-nocookie.com` only inside the facade module; no `<` inside any attribute on the built pages (the Hero case below was not hit only because the hostile sample title is not among the three newest).
D1-D19: D1 (0 invisible or non-ASCII added lines), D2, D10, D11 (no dependency or lockfile change), D14, D15 (planned `categoryPath`, `libraryPath`, route builders, `copyText`, `initCopyButtons` signatures), D16 pass; D3-D9, D12, D13, D17-D19 not applicable. Brand tokens only, one ember per prompt page and none on category pages, logical properties, transform/opacity motion with reduced-motion gate, `[hidden]` rule, `getStaticPaths` only through `visibleItems`, prompt text as text in an English ltr `pre`, no canonical/OG/hreflang link/JSON-LD: pass.
Mutations: 62 tried in a scratch copy (routes 12, prompt view 10, category view 4, breadcrumb 3, copy script 15, CSS 5, facade/hero/home 4, dist on sample data 9: fragment target, link without trailing slash, copy module on a category page or missing on a prompt page, pages for hidden items, ember on a category page or twice on a prompt page, `pre` without `lang`, a missing category page). Of the 60 that apply to the PR code, 4 survived: breadcrumb last item linked, a failed click keeping the copied state (item 3), and 2 equivalents (section 7 note); the stale-click bug (item 2) was found by review. After the audit all 62 are caught except the 2 equivalents.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | medium | `src/components/Hero.astro:35` | Picker buttons put the feed title in `aria-label`; Astro does not escape `<` there, so a title with markup puts `<script>` text into an attribute on the home page; on real data that fails the dist inline-script scan and CI once such a title is among the three newest. PR recorded it as a low. | Test, then title in an `sr-only` span, number `aria-hidden`. | `638b12e` | fixed |
| 2 | medium | `src/scripts/copy-prompt.ts:38` | Overlapping clicks: an earlier `writeText` that rejects after a later success cleared the later timer, replaced "Copied" with the failure text and selected the prompt. | Test, then each click ignores its result when a newer click started. | `9a45e9e` | fixed |
| 3 | medium | `tests/copy-prompt.test.ts`, `tests/prompt-render.test.ts` | Surviving mutations: a failing click after a success could keep `data-state="copied"`; linking the last breadcrumb was untested. | Tests added; both mutations now fail. | `9dc5573` | fixed |
| 4 | low | `src/components/Breadcrumbs.astro:20` | Any crumb without `href` got `aria-current="page"`, not only the last (unreachable with today's callers). | Test, then `aria-current` only on the last item. | `9dc5573` | fixed |
| 5 | low | `src/components/Hero.astro:35` | Visible picker numbers are not part of the accessible name. | Recorded. | - | open (section 7) |
| 6 | low | `src/components/VideoFacade.astro:19` | Above-the-fold facade image is lazy on prompt pages. | Recorded for Task 11. | - | open (section 7) |
| 7 | low | `src/i18n/ar.json` | Arabic wording: "category" is `\u0627\u0644\u0641\u0626\u0629` in the new keys but `\u0627\u0644\u062a\u0635\u0646\u064a\u0641\u0627\u062a` / `\u062a\u0635\u0646\u064a\u0641\u064b\u0627` in the existing library strings; `prompt.note` word order; `prompt.description` "exact". | Suggestions below; owner decides. | - | open (owner) |

VideoFacade change outside the file list (builder's own finding): verified. The `aria-label` is gone; the link's accessible name is the `sr-only` text "Play video: <title>" (title escaped as text, `dir="auto"`); image `alt=""` and the play icon are `aria-hidden`; `video-facade.ts` reads only `data-video-id` and `data-frame-title`, so behaviour is unchanged.
Copy script review: no HTML sink, URL, storage or network; writes only `textContent`, `hidden`, `dataset`; status text comes from dictionary `data-*` attributes. Empty prompt cannot reach a page (the parser hides items whose prompt is empty). Huge text: passed whole to `writeText`, no slicing. One timer per button, cleared on every click and after 2000 ms, so no leak. Concurrent clicks: fixed in item 2.
Arabic review: grammar and spelling correct; key parity exact (67 keys, same order, sorted); all 14 new values stored as `\u` escapes; no digits, AI names or banned phrases. The four strings the PR marks as drafts are fine: `prompt.copyFailed` natural; `prompt.model` matches `faq.a3`; `prompt.views` correct (card uses the singular `\u0645\u0634\u0627\u0647\u062f\u0629` after a number, the label the plural). Suggested (owner choice, not applied): (a) use `\u0627\u0644\u062a\u0635\u0646\u064a\u0641` for "category" in `prompt.category`, `categoryPage.description` (`\u0628\u0631\u0648\u0645\u0628\u062a\u0627\u062a \u0647\u0630\u0627 \u0627\u0644\u062a\u0635\u0646\u064a\u0641 \u0645\u0646 \u0642\u0646\u0627\u0629 Cue Clips.`) and `categoryPage.intro` (`\u0643\u0644 \u0628\u0631\u0648\u0645\u0628\u062a\u0627\u062a \u0647\u0630\u0627 \u0627\u0644\u062a\u0635\u0646\u064a\u0641\u060c \u0627\u0644\u0623\u062d\u062f\u062b \u0623\u0648\u0644\u064b\u0627.`) to match the library chips; (b) `prompt.note`: `\u0645\u0639\u0631\u0648\u0636 \u062a\u0645\u0627\u0645\u064b\u0627 \u0643\u0645\u0627 \u0627\u0633\u062a\u064f\u062e\u062f\u0645\u060c \u0628\u0627\u0644\u0625\u0646\u062c\u0644\u064a\u0632\u064a\u0629` ("exactly" before "as used"); (c) `prompt.description`: `\u0634\u0627\u0647\u062f \u0627\u0644\u0641\u064a\u062f\u064a\u0648 \u0648\u0627\u0646\u0633\u062e \u0627\u0644\u0628\u0631\u0648\u0645\u0628\u062a \u0627\u0644\u0630\u064a \u0635\u0646\u0639\u0647 \u0628\u0646\u0635\u0651\u0647 \u0627\u0644\u062d\u0631\u0641\u064a.` ("its literal text"; "video" as in `hero.sub` and `library.intro`, and "as it is" no longer reads as if it modified "made").
Security scan: not required by the playbook (no change under `scripts/` or `.github/`; `src/scripts/copy-prompt.ts` is a browser script with no network, storage or HTML writes). The owner may still run it.
Result: ready to merge after the patch is applied and pushed, `ci` passes, and the owner's browser checks (task prompt steps 7-8) pass.

### Task 8: feat: seo metadata, hreflang, sitemap and video json-ld (PR not opened yet)

Audited by: Claude (Opus, a different agent from the builder) on 2026-11-25. `task-08-seo` was not on origin and no PR existed, so the branch was rebuilt on a fresh clone (path with a space) from `origin/main` `498ab27` plus `task-08.patch` (5 commits) and the Windows fix `fix: make seo head tests path-independent on windows`; the tree is identical to the builder's local branch. The fix commit is present. PR title, base and `ci` must be checked once the owner opens the PR.
Commands: `npm ci` ok, `npm test` 28 files/544 tests, `npm run build` `Complete!` (3 pages plus `robots.txt`, `sitemap-index.xml`, `sitemap-0.xml`, `og-default.png`), `npm audit --audit-level=high` 0 vulnerabilities, `git status --porcelain` clean after tests and build. Suite run 3 times on sample data and once with `SITE_URL=https://cue-site.example.workers.dev/`: 544/544 each time (no flakiness; test files run serially, so the three build-spawning tests never share `dist`).
Sample-data run (fixture over `data/items.json`, restored with `git restore`): 544/544, 31 pages, sitemap 30 URLs, root not listed, no hidden ID. Extra hostile item (title and prompt with `"`, `</title>`, `</script><script>`, `&`, `<!--`, U+2028/U+2029) built and passed the whole suite: script open/close tags balanced, JSON-LD parses with no `<`, `<title>` escaped, `og:title` has U+2039/U+203A instead of `<`/`>`, page listed once in the sitemap.
D1 (0 invisible characters added), D2, D10 (only the documented JSON-LD `set:html`), D11 (all `resolved` on registry.npmjs.org), D14, D16 pass; D12/D13 not applicable (no workflow change). `tests/hidden-items.test.ts` byte-unchanged. New tests fail on the old source with "Cannot find module". Policy-helper changes only add checks (exact JSON-LD tag, no `<` in it, valid JSON; absolute URLs only on canonical/alternate links and meta content, and only on the site origin; no unbundled `.astro?` script); `normalizeContainerScripts` is test-only and never applied to dist.
Head review: canonical is self-referencing on every page; hreflang en/ar/x-default (= en) reciprocal and every target exists; `og:url` = canonical; same-origin `og-default.png` 1200x630 PNG, 13.6 KB, brand mark and wordmark, so the alt "Cue logo" / `\u0634\u0639\u0627\u0631 Cue` is accurate; Arabic correct, Latin `Cue`, no AI tool names, no "most used". JSON-LD escapes `<`, `>`, `&`, U+2028, U+2029, rejects bad IDs, foreign thumbnails and non-https page URLs. CSP: the only inline script is the `application/ld+json` data block (not executed); no inline style or handler.
Mutations: 18 tried (JSON-LD `<`, U+2028/9, `&`, ID check; x-default to Arabic; Arabic hreflang to English; canonical to English; sitemap filter removed; `metaText` identity; `og:image:alt` always English; `og:locale` fixed; robots `Disallow`; `SITE_URL` with path; `SITE_URL` http prefix check; unsafe-HTML exception without the file check; policy any `rel`; policy JSON-LD `<` check; policy meta URL check). 17 caught; 1 equivalent survivor (removing the `https://` prefix check in `siteUrl`: `new URL(...).protocol !== 'https:'` still rejects http).

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | high (owner decision) | `package.json:17`, AGENTS.md section 4 "Dependencies" | `@astrojs/sitemap` 3.7.6 (plus `sitemap` 10.0.0, `@types/sax`, `@types/node`, `undici-types`) is not on the AGENTS.md approved list; decision 47 says "treated as approved" because the plan names it, not an owner answer. Playbook D11: high until the owner approves. Package checks are clean (withastro publisher, latest, exact pin, no install script, audit 0). | No code change. Owner: approve (then add `@astrojs/sitemap` to the approved list in AGENTS.md section 4) or ask for a hand-written sitemap endpoint instead. | - | open (owner) |
| 2 | low | `pr-08-body.md` (not committed) | PR body still says 28 files/518 tests; with the Windows fix it is 544, and it does not mention the fix commit. | Update the counts when opening the PR. | - | open (owner) |
| 3 | low | `astro.config.mjs:16` | Sitemap alternates list `en` and `ar` but not `x-default` (the integration cannot emit it); the HTML heads have it. Not a conflict for crawlers. | Recorded. | - | open (section 7) |
| 4 | low | `astro.config.mjs:9` | A build without `SITE_URL` uses `https://cue.example` silently (no warning). Safe until Task 10; the deploy guard is already a Task 9/10 note. | Recorded. | - | open (Task 9/10) |
| 5 | low | `dist/index.html` (Astro i18n redirect) | Root redirect has both `noindex` and an absolute canonical to `/en/` (Astro default, not Task 8 code). Harmless. | Recorded. | - | open (section 7) |
| 6 | low | `src/pages/[lang]/p/[slug].astro:33` | Every prompt page shares one meta description per language (decision 49: no prompt text in meta). Search engines may show their own snippet. | Owner choice; recorded. | - | open (owner) |

Not checked here: Windows run of the new tests (the fix was reproduced with a Windows-style root only; the owner runs `npm test` on Windows), Rich Results Test and share preview (Task 11).
Result: no code defects. Ready to merge after the owner approves the `@astrojs/sitemap` dependency (item 1) and confirms the `set:html` exception (PR open question 4), `npm test` passes on Windows and `ci` passes on the PR.

### Task 9: ci: add test/build workflow and hourly ingest (PR #9)

Audited by: Claude (Opus, a different agent from the builder) on 2026-11-25 at `04a78fd`, fresh clone in a path with a space. PR #9: title exact, base `main`, branch `task-09-ci-ingest`, mergeable; `ci` check-run on the head SHA: success, app `github-actions` (15368), run `45588235963` (HANDOFF sections 1 and 6 name the earlier run `45587811697`; the head run is `45588235963`).
Commands: `npm ci` ok, `npm test` 31 files/633 tests (645 after the audit fixes), `npm run build` `Complete!`, `dist/index.html` present, `npm audit --audit-level=high` 0 vulnerabilities, `git status --porcelain` clean after tests and build.
Pins (live `git ls-remote --tags`, lightweight tags, no `^{}` lines): checkout v7.0.1 `3d3c42e5...`, setup-node v7.1.0 `949feb24...`, upload-artifact v7.0.2 `cf430e03...`, download-artifact v8.0.2 `9000827c...`: all match the PR body and are the latest tags. Ruleset 27892987 read live: unchanged (`strict_required_status_checks_policy: false`, so the bot branch need not be up to date).
D1, D2, D11, D13, D14, D16 pass; `tests/hidden-items.test.ts`, `data/items.json`, `src/`, `scripts/ingest.ts`, `package.json`, `package-lock.json` unchanged; no new dependency; no `${{ }}` in `run:`; no `GITHUB_ENV`/`GITHUB_PATH`; `GITHUB_OUTPUT` and the summary only with fixed lines; no `SITE_URL`/`CUE_*`/secrets; stop-commands tokens from `openssl rand -hex 16` (not exported, so child processes cannot read them); commit allowlist exact (`git add -- data/items.json data/heartbeat.txt`; any other changed, untracked or deleted path fails both path checks; a deleted file is listed twice by `git ls-files` and is rejected as a duplicate). Artifact: download-artifact v8.0.2 extracts inside the target folder; `checkArtifactDir` accepts only regular files `items.json`/`heartbeat.txt` (no folder, no symlink) and validates both again in `publish` before copying. AGENTS.md section 4/6 edits match the prompt (decisions 54 and 66 named; `@astrojs/sitemap` 3.7.6 listed once; JSON-LD exception now says "owner decision 50"). Heartbeat: UTC month, write only when bytes differ, LF only. Tests are path-independent (URL/`join`, temp folders with spaces, no shell); real workflow text now normalised from CRLF (simulated CRLF checkout: 44/44 pass).
Mutations: 22 tried after the fixes (dash-form `uses`, extra `.yaml` workflow, job-level `write-all`, extra `id-token`/`packages` write, `|-` block without stop-commands, `format()` expression with braces, stop-commands after the command, fixed token, missing closer, stale guard `exit 0`, age comparison flipped, fork filter removed, NaN date treated as young, `ingest` prefix without slash, ingest exit status masked, `github.token` in the npm job, `shell: python`, symlink check removed, heartbeat local month, heartbeat always written, `url` check removed): 22 caught. Before the fixes 13 of the first 17 survived.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | medium | `.github/workflows/ingest.yml:143` | Open-PR guard counted any open PR whose branch starts with `ingest/`, including PRs from forks (public repo). Anyone could block every data update, and after 3 hours turn every hourly run red. Guard logic was untested. | Guard reads `isCrossRepository` and ignores fork PRs; uses the oldest bot PR; unreadable date counts as stale; `--limit 100`. The guard script is extracted from `ingest.yml` and executed by a test (none/young/stale, 2h55 vs 3h05, fork, other branches, two PRs, bad date). | `fa94985` | fixed |
| 2 | high | `tests/helpers/workflow-policy.ts:68` | `usesLines` ignored dash-form steps (`- uses: evil/action@main` passed every test). | Strip a leading `- `; unit test. | `fa94985` | fixed |
| 3 | high | `tests/workflows.test.ts:266` | Workflow folder test and all-files policy loop looked only at `.yml`; an extra `.yaml` workflow (which GitHub runs) passed. | Folder must hold exactly `ci.yml` and `ingest.yml` (any extension); policy loop covers `.yml` and `.yaml`. | `fa94985` | fixed |
| 4 | high | `tests/helpers/workflow-policy.ts:152` | `write-all`/`read-all` flagged only at top level; real-file tests used `toContain`, so a job-level `write-all` in `ci` or an extra `id-token: write`/`packages: write` in `ingest`/`publish` passed. | Broad permissions flagged at any level; exact permission list per job; `ci` job has none; permission block counts fixed. | `fa94985` | fixed |
| 5 | medium | `tests/helpers/workflow-policy.ts:40` | `runBodies` read only `|` and `>`; `run: |-` (or `|+`, `>-`, `|2`) bodies were skipped, so stop-commands and `GITHUB_OUTPUT` checks could be bypassed. | Accept YAML chomping/indent indicators; unit tests. | `fa94985` | fixed |
| 6 | medium | `tests/helpers/workflow-policy.ts:157` | Expression scan `[^}]+?` skipped expressions containing `}` (`${{ format('{0}', github.event...) }}`). | Non-greedy match up to `}}`; unit test. | `fa94985` | fixed |
| 7 | medium | `tests/helpers/workflow-policy.ts:217` | Stop-commands checked by presence only: opener after the command, no closer, or a fixed token passed. | Require `token="$(openssl rand -hex 16)"`, opener before the first and closer after the last `npm test`/`build`/`ingest` line. | `fa94985` | fixed |
| 8 | medium | `tests/helpers/workflow-policy.ts:146` | Forbidden triggers detected only in block form; `on: [push, pull_request_target]` or `on: workflow_run` passed. | Forbidden trigger names banned anywhere in a workflow. | `fa94985` | fixed |
| 9 | medium | `tests/helpers/workflow-policy.ts:13` | `github.token` was allowlisted everywhere, so it could be put into the `ingest` job next to `npm ci`. | New code `token-outside-publish`: only in the `publish` job of `ingest.yml`. | `fa94985` | fixed |
| 10 | medium | `tests/workflows.test.ts` (ingest job) | Masking the ingest exit status (`status=0`), the stale `exit 1`, and the age comparison were untested (mutations survived). | Exact-line tests for exit-code preservation and the young/stale shell branches; behaviour test of the guard (item 1). | `fa94985` | fixed |
| 11 | high | `tests/check-ingest-artifact.test.ts:204` | Symlink test put `target.json` inside the artifact folder, so it was rejected as an extra file; removing the symlink check passed. | Target lives in a second temp folder and is first shown valid on its own. | `12857de` | fixed |
| 12 | low | `tests/helpers/workflow-policy.ts:214` | Only `shell: pwsh` rejected; other shells passed (prompt: bash everywhere). | New code `shell-not-bash`. | `fa94985` | fixed |
| 13 | low | `tests/workflows.test.ts:16` | Real workflow text checked without CRLF normalisation (prompt rule; `.gitattributes` makes it LF today). | Normalise on read. | `fa94985` | fixed |
| 14 | low | `.github/workflows/ingest.yml:130` | `publish` checks out `main` tip, not the commit `ingest` read. | Recorded. | - | open (section 7) |
| 15 | low | `.github/workflows/ingest.yml:179` | Re-run reuses `ingest/<run id>` (push rejected); orphan branch if `gh pr create` fails. Fails closed. | Recorded; owner step in section 7. | - | open (section 7) |
| 16 | low | `.github/workflows/ingest.yml:158` | Young-PR path writes summary `no changes`. | Recorded. | - | open (section 7) |
| 17 | low | `scripts/ci/check-ingest-artifact.mjs:116` | File read before the size check. Fails closed. | Recorded. | - | open (section 7) |

Owner [verify] after merge (cannot be tested before `ingest.yml` is on `main`): (1) settings: "Allow GitHub Actions to create and approve pull requests" on, workflow permissions still read-only, "Allow auto-merge" and "Automatically delete head branches" on; (2) Actions > ingest > Run workflow on `main` is green, summary `no changes`, no `WARN ingest: feed unavailable` (YouTube reachable from the runner); (3) `gh` present on `ubuntu-latest` (the publish step runs); (4) on the first data PR: `ci` is started by `workflow_dispatch`, appears as the `ci` check on the PR's head commit and satisfies the required check; auto-merge squashes it; `require_extra_approval_for_unattributed_changes` does not block it; the merge commit on `main` touches only `data/items.json` and/or `data/heartbeat.txt` and the head branch is deleted; (5) first scheduled run appears at minute 17 UTC, and the 00:17 UTC run commits view changes; (6) on 2026-12-01 the first run opens a heartbeat PR (`2026-12`); (7) failure emails reach the owner (GitHub emails the user who last changed the `cron` line; after a squash merge that should be the owner); (8) bot merges count as repository activity for the 60-day schedule rule; (9) Cloudflare builds on bot merges (Task 10); (10) `ci` on `main` does not run after bot merges (pushes made with `GITHUB_TOKEN` start no workflow); this is expected, the PR's dispatched `ci` covers it.
Security scan: the PR touches `scripts/` and `.github/`; the owner should run `/claude-security:claude-security` ("scan changes") before merging.
Result: ready to merge after the audit patch is applied, pushed, and `ci` passes. No critical findings.

### Task 9 fix: fix: bridge dispatched ci to required check (PR #12)

Audited by: Claude (Opus, a different agent from the builder) on 2026-11-26 at `6a2ee1e`, fresh clone. PR #12: base `main`, branch `task-09-fix-ci-status`, mergeable `clean`; `ci` check-run on the head SHA: success, app `github-actions` (15368). Ruleset 27892987 read live: required check `ci` from integration 15368, 0 approvals, `strict_required_status_checks_policy: false`.
Commands: `npm ci` ok, `npm test` 32 files/651 tests (659 after the audit patch), `npm run build` `Complete!`, `dist/index.html` present, `npm audit --audit-level=high` 0 vulnerabilities, `git status --porcelain` clean.
D1, D2, D11 to D14, D16 pass; no `uses:` change; no `${{ }}` in `run:`; `checks: write` only in `publish`; no `statuses` API; `package*.json`, `data/`, `src/` unchanged. New tests fail on `main` with `Cannot find module` (correct reason).
Bridge (new-PR path) verified: run id comes only from the run URL that `gh workflow run` prints and must match `https://github.com/<repo>/actions/runs/<digits>`; the payload is built only after `gh run watch --exit-status` and a re-read that requires name `ci`, event `workflow_dispatch`, status `completed`, conclusion `success`, the same URL and `headSha` equal to the commit the job created; the check is created on that SHA. A push between dispatch and run start changes `headSha` and fails closed. Fork PRs are excluded by `isCrossRepository`.
Live check: PR #11 was merged at 2026-11-26 07:38 UTC by auto-merge after the owner re-ran its held `pull_request` `ci` run (attempt 2), so the repair path was not needed for it.
Mutations: 19 tried (author/base/fork filters, stale path allowlist and alarm, bridge check app/SHA/result/external id, run name/event/SHA/status/conclusion/URL/server/prefix guards, `gh run watch` removed): 19 caught after the patch; 2 (server URL and URL-prefix guards) survived before it.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | high | `.github/workflows/ingest.yml:161-204` | Stale repair trusted any same-repo open PR on `ingest/<digits>`: no author, base or changed-file check. Anyone with push access (a person or a coding agent) could open `ingest/1` with code changes, or push to a bot branch, and after 3 hours the bot dispatched `ci` from that branch's own `ci.yml` and created a passing required `ci` check for it. | Stale repair only for PRs by `app/github-actions` (bot) into `main`; any other stale `ingest/` PR raises the stale alarm. Before dispatch, the compare API lists the files changed at the exact head SHA and `check-ingest-artifact.mjs --paths` must accept them (only `data/items.json`, `data/heartbeat.txt`), so the dispatched `ci.yml` is `main`'s. | `eafb779` | fixed |
| 2 | high | `.github/workflows/ingest.yml:200-204` | The stale-PR alarm was removed: every stale PR was repaired and the run ended green. If the created check is not accepted, or the PR is stuck for another reason (conflict, auto-merge off), each hourly run dispatches `ci` again, adds another check and stays green, so data updates stop with no alarm. | `required-check.mjs --bridged` reports whether a successful bridge check (`external_id` `workflow-run:<id>`, app 15368, same SHA) already exists; if so, the original `::error` stale alarm fails the run. Repair happens at most once per commit. | `2dce56f`, `eafb779` | fixed |
| 3 | medium | `tests/required-check.test.ts:56-82` | The server-URL and run-URL-prefix guards could be deleted without a failing test (other guards hid them). | Two single-guard tests. | `4e098e0` | fixed |
| 4 | medium | `.github/workflows/ingest.yml:158` | Not verifiable before a real data PR: GitHub documents that the `workflow_dispatch` limit applies to checks created by workflow jobs, not to app checks, but a check created through the API with `GITHUB_TOKEN` is from the same `github-actions` app. Whether the ruleset accepts it is unproven. | Owner [verify] in section 4; with fix 2 a rejected check now ends in the stale alarm, not a silent loop. | - | open ([verify]) |
| 5 | low | `.github/workflows/ingest.yml:156` | `gh run view` does not read or check `headBranch`; the SHA check already ties the run to the commit. | Recorded. | - | open |
| 6 | low | `docs/HANDOFF.md:145` | Next command said to repair PR #11, which was already merged. | Section 4 updated. | this commit | fixed |
| 7 | low | `.github/workflows/ingest.yml:161` | Open `ingest/<non-digits>` PRs no longer block publishing (before: any `ingest/` prefix). Harmless; noted for the record. | Recorded. | - | open |

Security scan: the PR touches `scripts/` and `.github/`; the owner should run `/claude-security:claude-security` ("scan changes") on the patched branch before merging.
Result: merge after the audit patch is applied, pushed, and `ci` passes. No critical findings.

### Task 10: chore: cloudflare deploy config (PR #14)

Audited by: Claude (Opus, a different agent from the builder) on 2026-11-26 at `6a90e52`, fresh clone. PR #14: base `main`, branch `task-10-cloudflare-deploy`, title exact, mergeable; `ci` check-run on the head SHA: success, app `github-actions`. No Cloudflare check yet (repository not connected; expected).
Commands: `npm ci` ok (0 vulnerabilities), `npm test` 35 files/673 tests (674 after the audit patch), `npm run build` `Complete!` (only the known root-route warning), `npm audit --audit-level=high` 0, `git status --porcelain` clean. Sample fixture over `data/items.json`: 673 passed, build complete, 16 JSON-LD blocks, then restored with no diff.
dist: `_headers` and `_redirects` equal `public/`; `404.html` noindex, `lang="en"` shell with one `lang="ar" dir="rtl"` block, one ember action, no canonical/hreflang/OG/JSON-LD; `index.html` is the meta-refresh fallback only; robots, sitemap, canonical, OG and JSON-LD `embedUrl` use `https://cue.muatazthaaer.workers.dev`; `cue.example` absent from `dist`; sitemap has no `/404`. Inline `<script>` in dist (real and sample data): only `type="application/ld+json"`; no `<style>` element or `style=` attribute; scripts, stylesheets and fonts same-origin; images same-origin or `i.ytimg.com`; the only external host in built JS is `www.youtube-nocookie.com` (frame-src). No `<form>`, so `form-action 'none'` breaks nothing. `WORKERS_CI=1 SITE_URL=https://cue.example npm run build` exits 1 with `SITE_URL not deployable`; `WORKERS_CI=1` with the committed origin builds.
D1, D2, D10, D11, D14, D16 pass; protected paths (`.github`, `scripts`, `data`, package files, `src/pages/index.astro`, hidden/unsafe-HTML tests, fixtures, `jsonld.ts`, `seo.ts`) unchanged. New tests fail on `main` for the right reason (missing files, `assertDeploySite is not a function`, placeholder origin). No test weakened: the only removed test lines are the sanctioned `DEFAULT_SITE_URL` expectation and the replaced (stricter) workflow-env regex.
Mutations: 13 tried (unsafe-inline, 302, no `not_found_handling`, config without the guard, placeholder-only guard, `style=` on 404, Node 24, no noindex, no HSTS, no `dir="rtl"`, inline script on 404, `wrangler versions upload`/`preview`/`pages deploy` in a workflow): all caught after the patch; 2 survived before it (config without the guard; non-deploy Wrangler commands).

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | high | `astro.config.mjs:8` | `assertDeploySite` was only unit-tested; removing the call from the Astro config left all 673 tests green, so the "a Cloudflare build cannot ship the placeholder" guarantee had no test. | Test loads the real config with `WORKERS_CI=1`: fails for the placeholder and `https://other.workers.dev`, loads for the committed origin and for local overrides. | audit patch 0001 | fixed |
| 2 | medium | `tests/helpers/workflow-policy.ts:231` | Policy matched only `wrangler deploy`; `wrangler versions upload`/`versions deploy`/`preview`/`pages deploy` and `npm install --global wrangler` passed, contrary to AGENTS.md section 4 and decision 84 ("no `wrangler` command in GitHub"). | Test cases first (red 1/47), then `forbidden-command` for any `wrangler` word. | audit patches 0002, 0003 | fixed |
| 3 | low | `tests/headers.test.ts:72` | `dist/_headers` was not compared with `public/_headers` (only `_redirects` was). | Byte-equality assertion. | audit patch 0004 | fixed |
| 4 | low | `src/components/Header.astro:8`, `Footer.astro:9`, `LangLink.astro:9` | Files outside the prompt's Modify list (new `includeHreflang` prop, default on, off only on the 404 page) and not named in the PR body (HANDOFF section 2 mentions it). Behaviour on other pages unchanged and pinned by `layout-dist` hreflang tests. | Recorded here. | - | accepted |
| 5 | low | `astro.config.mjs:16` | `!page.includes('/404')` (as the prompt specified) would also drop a prompt page whose slug starts with `404` (title beginning "404"). `@astrojs/sitemap` already omits the 404 page by itself (checked: removing the clause still gives 0 `/404` entries). | Owner choice for a later PR: match `${site}/404/` exactly or drop the clause. | - | open |
| 6 | low | `docs/HANDOFF.md:148` | Section 3 had no open Task 10 items (merge, Step 12 dashboard and live checks). PR body "Tasks 11-12" omits Lighthouse, Search Console and the channel URL items (HANDOFF section 7 has them). | Two open rows added to section 3. | this commit | fixed |
| 7 | low | `wrangler.jsonc:3` | `compatibility_date` 2026-11-26 is two days newer than Wrangler 4.168.0 (2026-11-24). Deploys normally accept any date up to today. | Owner [verify]: first build log shows no compatibility-date error or fallback warning. | - | closed (first production build passed, no compatibility-date error) |
| 8 | low | `wrangler.jsonc:8` | With `auto-trailing-slash`, `/404/` (and `/404.html` via redirect) likely serves the 404 page with status 200. Noindex, so harmless. | Owner [verify] with `curl.exe -sI "$s/404/"` during Step 12. | - | open ([verify]) |

Not verifiable offline (Step 12): live headers on 200, 404 and redirect responses; `/` 301 and `/en` 307; `_headers`/`_redirects` returning 404; Node version and clean install in the Cloudflare log; preview `X-Robots-Tag`; facade playback, copy button and fonts under the live CSP and Permissions-Policy (Chrome console clean).
Result: merge after the audit patch is applied, pushed, and `ci` passes. No critical findings.

### Task 10 fix: fix: add workers previews configuration (PR #16)

Audited by: Claude (Opus, a different agent from the builder) on 2026-11-26 at `9673760`, REST only. PR #16: base `main`, branch `task-10-fix-previews-block`; checks `ci` (github-actions) and `Workers Builds: cue` (cloudflare-workers-and-pages) success on the head. Three files changed, as the task requires; no workflow, script, package, lockfile or data change. The new test fails without the block and no assertion was weakened; no helper or sibling test reads `wrangler.jsonc`. Cloudflare docs: the top-level `previews` block is required and may be empty; `assets` and `compatibility_date` stay top-level.
Live preview check (Claude, 2026-11-26): the preview build ran `wrangler preview` and deployed; the Cloudflare PR comment links only to the build log, the preview URL is in the log; `/en/` on the preview returned 200 with `x-robots-tag: noindex` and a CSP header; its canonical still points at the production origin.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | medium | `docs/HANDOFF.md` section 9 | The builder added its own row to the PR #14 audit table. | Row removed there and recorded in this block. | audit patch | fixed |
| 2 | medium | `tests/deploy-config.test.ts:120` | On Windows four `astro.config` subprocess loads go past the 5 s default, so local `npm test` shows 673/674; CI on Linux passes. | Recorded in section 7; raise the timeout in a separate PR. | - | open (section 7) |
| 3 | low | `docs/HANDOFF.md` section 9 | PR #14 row 7 (`compatibility_date`) still said open after the first production build passed. | Marked closed. | audit patch | fixed |

Result: merge after the audit patch is applied and `ci` passes. No critical or high findings.

### Task 11: docs: launch checklist (PR #17)

Audited by: Claude (Opus, a different agent from the builder, who was Claude Sonnet 5.5) on 2026-11-26 at `b63bac7`, REST plus a fresh clone. 37 files/683 tests and the build pass; six mutations of its own each failed a guard. Scope is exactly the five allowed files; no secret, email, code or sample data. Verdict: merge after a small docs patch.

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | medium | PR #13 may be blocked by more than the missing bridge: its `pull_request` check suite is `action_required` and the ruleset requires extra approval for unattributed changes; REST cannot show which blocks the merge | recorded in section 7; the fix PR must confirm the merge unblocks |
| 2 | medium | Search Console deviation (decision 91) lacked a recorded owner OK | fixed: decision 91 records the owner's delegation |
| 3 | low | `tests/site-links.test.ts` regex check is redundant after the exact `toBe` | open, harmless |
| 4 | low | the `google*.html` guard reads only the top level of `public/` | open, harmless |
| 5 | low | section 1 said "PR: not opened yet" | fixed |
| 6 | low | the Lighthouse row check does not catch duplicate rows | open, harmless |

Not re-verifiable from the auditor's shell (workers.dev returns 403): live status codes, headers, redirects, robots and sitemap on the production origin, and the YouTube channel page. The builder checked these in Chrome; see section 6.

### Ingest fix: fix: poll for dispatched ci run before watching (PR #18)

PR #18 changed four files and squash-merged as `1eaa7de`. It added a bounded pre-watch API poll: 10 attempts at 3-second intervals, retrying only HTTP 404 and failing closed on any other response. Tests covered both new-PR and stale-repair paths. The reported verification was 36 files/684 tests passed, production build `Complete!`, and audit found 0 vulnerabilities.

Live ingest run #6 still failed: the poll found CI run `45900690771`, then `gh run watch` received HTTP 404 about one second later. PR #19 therefore superseded the watch portion of this approach.

Audit summary not supplied; factual record transcribed from the PR body and this Opus prompt.

Result: merged, then superseded in part by PR #19.

### Ingest fix: fix: poll the whole ci run instead of gh run watch (PR #19)

Built from an Opus design and applied by Claude Sonnet 5.5 in the web editor; the resulting blobs were identical. Opus audited as a different agent, returned a merge verdict, and live-checked the helper against a real Actions run. The helper polls every 10 seconds, permits at most 20 HTTP 404 responses in total, and has a 15-minute deadline.

Verification: 36 files/691 tests passed; 24/24 mutations were caught. PR #19 squash-merged as `6861268`.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| L1 | low | `scripts/ci/wait-for-run.mjs:19` | `spawnSync` has no timeout | Future separate prompt | - | open |
| L2 | low | `tests/wait-for-run.test.ts` | The test can hang rather than fail if a non-404 response is retried because the fake clock never advances | Future separate prompt | - | open |
| L3 | low | `tests/workflows.test.ts` | No test pins `GH_TOKEN: ${{ github.token }}` in the publish job (`.github/workflows/ingest.yml:127`) | Future separate prompt | - | open |

Result: merged; live-verified on the stale-repair path by run #7 (PR #13 auto-merged as `4284e34`); the new-PR path waits for the next bot PR.

### Task 12: chore: security headers, input validation and scanning (PR #21)

Built by Claude Opus 5.5 from `CODEX-TASK-12-PROMPT.md` (Opus) while Codex was rate-limited. Audit: pending; a separate Opus agent fills this block. The builder writes no audit row.

### Task 13a: feat: CP validators (task 13a) (PR #24)

Merged as `e75959e`. Audit by Opus: patch then merge; U+2028/U+2029 line cap and normalised-URL cap fixed, HANDOFF rows 131-138 added, low notes deferred to 13l (section 3 row).

### Task 13b: feat: CP export contract (task 13b) (PR #25)

Built by Claude Opus 5.5 from `CODEX-TASK-13B-PROMPT.md` (Opus) while Codex was out of messages; the build sandbox cannot push, so the files were published through the GitHub web editor. Questions 1-12: recommended defaults applied by owner delegation (rows 139-150). Audit by Opus: patch then merge; release-file detection made case-insensitive and anchored to owner/repo, CodeQL test alert fixed, HANDOFF stale lines fixed, four regression tests added; low notes deferred to 13l. Merged as `e2354ca`.

### Task 13c: feat: CP D1 schema and repository (task 13c)

Built by Codex from CODEX-TASK-13C-PROMPT.md (Opus). Questions 1-12: owner approved all defaults (rows 151-162). Audit by Opus: patch then merge; setTemplateMedia now writes the media slot only when the template rev still matches (stale writes changed media before), strict TypeScript errors fixed, the test migration loader accepts wrangler-style names and rejects any other .sql file, AGENTS backticks restored, audit test block added (licence shape, ID cases, single FKs, putMedia idempotency, media rev, live-edit guards, null export mapping, list filters, error mapping); deferred notes in section 3. Merged as `34f9a26`.

### Task 13d: feat: CP Access auth and CSRF (task 13d)

Built by Claude Opus 5.5 from `CODEX-TASK-13D-PROMPT.md` (Opus) because Codex is not building Task 13d; the build sandbox cannot push, so the files are published through the GitHub web editor. Questions 1-12: recommended defaults applied by owner delegation (rows 163-174).

Builder deviations from the prompt (each covered by a named test):
- An empty signature segment is well-formed at the segment step, so `alg: none` with an empty signature reaches the alg check (`alg none with an empty signature gives alg_not_allowed`); the "empty segment" malformed cases use an empty header or payload segment; with RS256 an empty signature fails the length check (`a signature of the wrong length gives bad_signature before WebCrypto runs`).
- A payload over 8192 bytes cannot reach the payload cap: the 8192-character token cap stops it first, so the test expects `token_too_large` (`refuses a payload over 8192 bytes: the 8192-character token cap stops it first`). The 8192-byte payload cap stays as a second limit.
- `X-Cue-CSRF: 1 ` (trailing space) cannot be sent through `Headers`, which strips outer whitespace (test `records that Headers strips outer whitespace`); `11`, `1 1`, empty and two headers are refused instead.
- Node's `Request` refuses TRACE and upper-cases `post` and `get`, so those raw methods are tested through an own `method` property (`raw method ... gives method`); this changed `csrf.test.ts` after its red commit.
- The key-set brand is a module-private `WeakMap` (brand plus private key storage) instead of a `WeakSet`; the check is the same (`refuses a key set it did not create`).
- An unreadable request gives `method` in `checkCsrf` and `missing_token` in `auth.ts` (fail closed, `never throws on an unreadable request`, `never throws on hostile input`).

Builder mutation table (each change made alone, the focused suites run, then reverted):

| # | Mutation | Killed by |
|---|---|---|
| 1 | `alg` compared case-insensitively | `alg rs256 gives alg_not_allowed even when RSA-signed` |
| 2 | `HS256` allowed | `HS256 signed with the public key as the HMAC secret gives alg_not_allowed` |
| 3 | `aud` check skipped | `aud wrong string gives wrong_audience` (11 tests) |
| 4 | `iss` check skipped | `iss other team gives wrong_issuer` (10 tests) |
| 5 | skew 61 | `uses the 60 s skew on exp`, `... on nbf`, `... on iat` |
| 6 | `now < exp + skew` changed to `<=` | `uses the 60 s skew on exp` |
| 7 | `nbf` skipped | `uses the 60 s skew on nbf` (5 tests) |
| 8 | first key used when `kid` is unknown | `kid key-z not in the set gives unknown_kid and no fallback key` (8 tests) |
| 9 | modulus bit-length check dropped | `1024-bit key gives keys_invalid`, `2047-bit fake modulus ...`, `4104-bit fake modulus ...` |
| 10 | signature-length check dropped | `a signature of the wrong length gives bad_signature before WebCrypto runs` (verify spy) |
| 11 | payload parsed before the signature check | `a bad signature over a garbage payload gives bad_signature, not claims_invalid` |
| 12 | `jku` allowed in the header | `header member jku gives header_invalid` |
| 13 | `CF_Authorization` cookie fallback | `never reads the token from the cookie or the Authorization header` (and the source guard) |
| 14 | email compared with `endsWith` | `prefix trick gives not_owner` |
| 15 | email claim trimmed | `trailing space gives not_owner` |
| 16 | unbranded key set accepted | `refuses a key set it did not create` |
| 17 | `Sec-Fetch-Site: same-site` allowed | `checkCsrf: POST same-site gives its exact reason` (all 4 methods) |
| 18 | missing `Origin` accepted | `checkCsrf: POST no Origin gives its exact reason` (all 4 methods, order test) |
| 19 | `text/plain` accepted | `checkCsrf: POST text/plain gives its exact reason` (all 4 methods) |
| 20 | `X-Cue-CSRF` skipped | `checkCsrf: POST missing X-Cue-CSRF gives its exact reason` (27 tests) |
| 21 | `OPTIONS` treated as safe | `OPTIONS gives method even with valid CSRF headers` |
| 22 | `requireOwner` before `checkCsrf` | `a valid owner token with a foreign Origin on PATCH gives 403 and costs no crypto` (verify spy, 0 calls) |
| 23 | `constantTimeEqual` call sites replaced by `===` | behaviourally equivalent; only the source guard `auth.ts and csrf.ts pass every module rule` kills it (constant-time call count) |

Audit (separate Opus agent, PR #28): verdict approve with patch. No security defect found (alg pinning, signature before claims, iss/aud, clock skew, owner allow-list, CSRF-first, fail-closed all correct). One Medium: `worker/src/auth.ts` `new TextDecoder('utf-8', { fatal: true })` fails strict tsc against `@cloudflare/workers-types` (TS2345, `ignoreBOM` required); fixed with `ignoreBOM: false` (same runtime behaviour). Two Low HANDOFF status fixes applied. The six recorded deviations are acceptable. Strict tsc 5.9.3: 0 errors after the patch (DOM lib and workers-types); focused 427 tests, full 47 files/1471 tests passed; 24 of 25 extra mutations killed, the `constantTimeEqual` to `===` mutation survives as documented.

### Task 13 bundle A: feat: CP worker core, YouTube sync, export and templates API (task 13 bundle A)

Merged as `4d00c9a` (PR #29); re-audit N1-N5 closed in bundle B by `1f29c85`, `74d7de0`, `d092079`, `a24cc86`, `c14731a`, `02ea8b6`, `a920dc9`, `a06b936`, `79b39e0`, `cb39bcc`; N6 handled at the squash merge. The PR #29 checklist had 8 of 20 boxes ticked, and its "step 0 baseline 22 files / 667 tests" label was the `52617c5` count, not the `73b8dbe` count.

### Task 13 bundle B: feat: CP publish pull, build gate, templates pages and skill import (task 13 bundle B)

Audit: pending; a separate Opus agent fills this block. The audit splits 13h (.github/, scripts/, AGENTS.md) from the rest.

Merged as `6917b2e` (PR #30), with the audit patch.

### Bundle B follow-ups: PR #32 fix: owner review for CP URL changes and PR #30 follow-ups (task 13 bundle B follow-ups)

Audit: AUDIT-PR32.md, verdict MERGE AFTER PATCH; Stage 1 (Codex, through `cbd94cf`, `54da437`, `9399836`, `958b5a5`) and Stage 2 (Claude Code, `0410012`..this commit) pushed; re-audit pending. Owner replaces the PR body in the GitHub UI, runs `npm test`, asks Claude to re-audit, and merges only by saying "merge PR #32".

Merged as `ff41c7a` (PR #32).

### Task 13m: feat: public Skills pages and facts refresh (task 13m)

Merged as `3eb6ed6` (PR #33).

Audit: pending; a separate Opus agent fills this block.

#### PR #33 audit patch (2026-12-05)

- M-1 (`worker/src/skill-facts.ts`): the stale SELECT reads `repo_id`; a 200 with a different repository id stamps only and logs `repo_changed` (B60). `github_cache` is written by the frozen `worker/src/github.ts`, not by `skill-facts.ts`, so it is left as is; a later 304 returns the new repository's cached body, whose id still differs, so the mismatch is reported again, never hidden as `no_change`.
- L-1 (`docs/HANDOFF.md`): section 6 joined bullets split; section 1 status set to PR #33 open, audit patch applied, waiting for re-audit.
- L-2 (`AGENTS.md`): 13n-13p no longer "authorised only by their own bundle C PRs"; not authorised without a new owner prompt (section 3 row too). No test pins the line.
- L-3 (`worker/src/skill-facts.ts`): a throwing facts UPDATE stamps and logs `write_failed`; `PUSHED` copies the column GLOB, and a refused `pushed_at` string is `bad_json` (B61). `worker/src/cp.ts` unchanged: the fix fits inside `skill-facts.ts`.
- L-4 (`worker/src/skill-facts.ts`): `meta.changes` 0 on the stamp, not_found or facts UPDATE logs `rev_conflict` (B61).
- L-5 (`worker/tests/worker-source-guards.test.ts`): the facts UPDATE column guard strips parenthesised groups before reading the SET list.
- L-6 (`tests/skills-render.test.ts`): option A, `@ts-ignore` on the five `.astro` imports with one reason line.
- L-7 (`worker/src/skill-facts.ts`): the refresh picks only approved and published skills (B59, guard B62).
- Deferred: L-INFO-1 (one shared meta description), L-INFO-2 (zero-width marks in names); section 3.
- Commits: red `9e58842`; correct `9430b0f` (L-5); fixes `ba83b3c` (M-1), `4147ba8` (L-7), `09bbae3` (L-3), `85ec440` (L-4); `7f8d010` (L-6); `711368f` (L-2 AGENTS); this handoff commit.
- Counts: worker suite 33 files / 854 tests before, 33 / 864 after; skills-render 26/26 before and after; `npm test` before the patch: not re-run in this patch (13m hand-off: 2094 passed, 1 skipped, 1 timeout in `tests/ingest.test.ts`); after: 83 files / 2106 tests, 2104 passed, 1 skipped, 1 failed only on time (existing `tests/deploy-config.test.ts` "wires the guard into the Astro config ...", 32.1 s against its own 30 s `ASTRO_CONFIG_IMPORT_TIMEOUT_MS`); rerun once with `--testTimeout=30000`: 6/7, the same test timed out again at 35.7 s (its per-test value overrides the flag; no timeout edited; the file, `src/` and `astro.config.mjs` have no diff in this patch).
- Strict tsc (typescript 5.9.3): state B (`.astro/types.d.ts` present, as after `npm run build` or `npx astro sync`) 53 before and after; state A (no `.astro`) 54 before and after, the extra one being the pre-existing `src/lib/cp/load.ts` `?raw` import; `tests/skills-render.test.ts` 0 errors in both. The baseline of 53 is state B.
- Mutations, 11 of 11 killed (one at a time in `worker/src/skill-facts.ts`, restored, clean):

| # | Mutation | Killed by |
|---|---|---|
| 1 | remove the stored vs parsed `repo_id` comparison | R-M1a |
| 2 | compare ids but still write facts on mismatch | R-M1a |
| 3 | never fill a null `repo_id` | R-M1b (and the 7 existing write cases) |
| 4 | remove the status filter from the stale SELECT | R-L7 (and the B62 guard) |
| 5 | remove the try/catch around the facts UPDATE | R-L3a |
| 6 | restore `\d{2}` for month and day in `PUSHED` | R-L3b |
| 7 | ignore `meta.changes` (always ok/no_change) | R-L4 (all four cases) |
| 8 | facts UPDATE also sets `description_en` after the subquery | worker-source-guards (L-5) and the owner-field write cases |
| 9 | C1 mutation 6: facts refresh writes `description_en` | existing 13m write cases |
| 10 | C1 mutation 7: no stamp on 429 | existing 13m stamp-only tests |
| 11 | C1 mutation 8: no churn guard | existing 13m threshold tests |

### Task 13n: feat: AI tokens and MCP on cue-ai (task 13n)

Audit: pending; a separate Opus agent fills this block. 13n (tokens, auth, MCP) gets a separate security audit.

- Built by Codex on `task-13n-tokens-mcp`, BASE `3eb6ed6`, with owner Amendment A1. Four red/green pairs are listed in section 3. Security diff: `git diff bfac692^ 5de87e8`.
- Tokens, MCP transport/auth, eight tools and owner proposal decisions are complete. Frozen repository/state/auth/CSRF/export/GitHub/draft/facts modules and all configs/migrations remain unchanged; skill-import changes only its createdBy option.
- 15/15 requested mutations killed and restored, plus source/SQL/unsafe-HTML guard proofs; see section 3. No red assertion was edited in a green commit and no test was weakened.
- Local code checks: worker 38 files / 964. T4 full 88 files / 2206 (2205 passed, 1 existing skip); final full same total with 1 existing owner-cap timeout, followed by one unchanged affected-file rerun at 30 seconds (1 / 8 passed). Final build Complete!, audit 0; tsc 5.9.3 at 53 baseline errors, zero in touched files. Monitor PASS, no fixes needed; the separate Opus security audit remains pending.
- MED-1 merged as `ff41c7a` (PR #32). No live token, Worker, AI, deployment or settings action. Real-client/header/CPU checks and PR security checks remain pending. Codex does not open or merge the PR.
- PR #35 separate security audit (Claude Opus 5.5): MERGE AFTER FIXES; H0 M2 L5 I9; patched by red `086961b`, fixes `ce9d821` (M-1), `121e47e` (M-2), `95f7998` (L-1, A2), `9882233` (L-2), tests `feb2095` (L-4), `136574a` (L-5), and the docs commit (L-3, I-4). Rows B89-B94. Base stays `3eb6ed6` (owner: main's `0ebc375` is data-only and not merged). Also `671b5a7` (ASCII escapes in the L-4 test).
- PR #35 delta re-audit (Claude Opus 5.5): MERGE AFTER FIXES; H0 M1 L3 I7; patched by red `89571f4`, fixes `ffe93d4` (db.ts D-1), `21ad46c` (mine), `670a71f` (Review), `d44c415` (N-4), `86227ef` (live memo, D-1), and the docs commit (N-3). Rows B95-B98. Re-check of the delta pending.

### Task 13o: feat: CP UI part 1, shell, review, sync and audit (task 13o)

Audit: MERGE with Lows (Opus); patch pushed; re-audit pending. UI serving reviewed separately.

- Audit patch built by Codex on top of 26982fe; code/test head e72f8ed. CQ, L-1/L-2/L-3/L-4, I-1/I-2/I-4 complete; red/green commits, correction, probe and mutation evidence in section 3.
- Owner I-1 clarification and the single tree-identical message amend are recorded in B122/B123; L-2 fixture correction in B124. No other history rewrite, PR action, live token or Worker action.
- P1/P2 gates passed; restored focus 4 / 157 and final worker 42 / 1045 passed; TypeScript 5.9.3 remains 53, zero patch-file errors. P3 is required after this docs commit before push; final report carries its actual result and full head. CodeQL and Opus re-audit remain with the orchestrator.

- Built by Claude Code (Opus 5.5) on `task-13o-cp-ui-part1`, base `3590472`. Step 1 PR #35 follow-ups F-1..F-5 first, then G1 serving, G2 core, G3 screens; commits and gates in section 3. 20/20 mutations killed and restored. No live token, deploy, Worker call or settings change; every `auto_publish` at 0.

### Task 13p: feat: CP UI part 2, editors, AI access and settings (task 13p)

Audit: pending (Opus).

- Built on `task-13p-cp-ui-part2`, base `ba238da`: Codex P1-P2 (and the P3 red), Claude Code (Opus 5.5) P3 green to P6 from the RESUME block. Commits, gates and mutations in section 3; owner decisions 215-226; rows B126-B145. No live token, deploy, Worker call or settings change; every `auto_publish` at 0.

- PR #38 audit patch by Codex: `84e3b57..58477ac` code/test/doc delta; P7 `eabf396`, P8 `ba3ba41`, P9 `58477ac` pushed after gates (section 3); 42/42 mutations killed and restored; rows B146-B164. P10 HANDOFF commit, final gate and full head in builder report. Owner E5/M1 and pending navigation-message decisions applied; E10 unused. Claude updates PR body; Opus delta re-audit next. No PR action or merge by Codex.
