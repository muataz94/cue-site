# HANDOFF

Copy this file to `docs/HANDOFF.md` in the `cue-site` repo. Every agent updates it after every completed step. Any model must be able to continue from this file alone, together with `AGENTS.md` and the task prompt.

Last updated: 2026-11-25 (UTC+3) by Codex (Task 9 Step 11)

## 1. Where we are

| Field | Value |
|---|---|
| Phase | Task 9 authorized after Task 8 completion |
| Current task | Task 9: CI and scheduled ingest |
| Branch | `task-09-ci-ingest` (from `main` at `eddf1ea`) |
| Step | Step 11: PR open and handoff ready |
| Status | PR open, waiting for audit |
| PR | #9: `ci: add test/build workflow and hourly ingest`; `ci` passed in 29 s |
| Last commit on branch | `22ffc69 ci: add test/build workflow and hourly ingest` |
| Task prompt | `# Prompt 07 (Codex): Cue Task 9 = CI and scheduled ingest` (attachment, not committed) |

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

## 3. Not done yet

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
- [ ] Task 9 audit/merge and Step 12: owner settings plus the first manual ingest run on `main`.

## 4. Exact next command

After the owner says `AUDIT DONE`, run `gh pr view 9 --json state,mergedAt`; if merged, update `main`, read the audit log, guide the owner through the documented settings, and verify one manual `ingest` run.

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
| 21 | Hero action | One ember “Browse the library” action; quiet “Open prompt” link; no copy button | 2026-11-24 |
| 22 | Cards | Compact thumbnail, category, two-line title and views; one whole-card prompt link | 2026-11-24 |
| 23 | Prompt links before Task 7 | Option (a): add `slugFor` now and link to `/<lang>/p/<slug>/` | 2026-11-24 |
| 24 | Filters and sorting | `aria-pressed` buttons; present categories only; Latest/Most watched select; progressive enhancement; no URL/storage state | 2026-11-24 |
| 25 | Arabic ASMR label | Use a distinct Arabic draft and keep the existing translation-difference test | 2026-11-24 |
| 26 | FAQ | Include prototype questions 1-3 and omit the AI-tool question; answer 3 confirmed: prompts are free to use including client work, while generated-media rights depend on the model's terms | 2026-11-24 |
| 27 | Typing demo | 100 ms ticks, finishes within 20 ticks, restarts on selection, disabled for reduced motion, full no-JS text | 2026-11-24 |
| 28 | `filterAndSort` | Keep the exact signature and deterministic latest/views tie rules | 2026-11-24 |
| 29 | Component tests | Astro Container API plus `getViteConfig`, no package; retain serialized test files | 2026-11-24 |
| 30 | Task 5 lows | Add passive resize handling to back-to-top and change Arabic header copy to “Follow on YouTube” | 2026-11-24 |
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

## 7. Known issues and deviations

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
- Task 12: `script-src 'self'` covers the external copy and facade modules; no inline code was added. `Permissions-Policy` must allow `clipboard-write=(self)` [verify browser support] and the iframe features from Task 6; CSP needs nothing new for the clipboard.
- Later: Library chips could link to the category pages as their no-JavaScript fallback.
- Done in Task 8 (kept for history): home title/description remain `home.title`/`home.description`; add canonical, `hreflang` (`en`, `ar`, `x-default`) and Open Graph through Base's named head slot; set Astro `site` when the address is known; retain trailing slashes and keep the OG image same-origin. Do not add FAQ JSON-LD unless the owner asks.
- Task 12: keep CSP strict with `style-src 'self'`, `script-src 'self'`, `frame-src https://www.youtube-nocookie.com`, and `img-src 'self' https://i.ytimg.com data:`. Permissions Policy must allow the iframe's autoplay/encrypted-media/fullscreen/picture-in-picture features; retain `Referrer-Policy: strict-origin-when-cross-origin`. Task 6 added no inline styles or scripts.
- Task 10: Cloudflare must build pushes to `main`, including bot squash merges made with `GITHUB_TOKEN` [verify]; set deployment `SITE_URL`, reject `https://cue.example` in deployment, assess preview-build limits for about 30 monthly data PRs [verify], replace the root meta refresh with a real 301 if supported, and verify an end-to-end YouTube description update.
- Task 11: include one full ingest cycle with a real `PROMPT:` description and verify the first visible bilingual prompt and category pages.
- Task 12: add `security.yml`/job `security` deliberately to the workflow-file and action allowlists; owner-approve and live-pin gitleaks/CodeQL actions; preserve `# vX.Y.Z` comments through Dependabot; explicitly dispatch security for bot PRs if it is required; never grant the ingest job write permission.
- Task 8 deviation (owner to confirm): AGENTS.md section 4 bans `set:html` everywhere; the prompt page uses it once for the JSON-LD block, as the Task 8 brief directs. AGENTS.md section 4 now names that single exception; `tests/no-unsafe-html.test.ts` and `tests/layout-source.test.ts` allow only that exact element, bound once to `videoJsonLd(item, ...)`, in that one file.
- Task 8: `og:title` replaces `<` and `>` in feed titles with U+2039/U+203A (`metaText`), because Astro does not escape `<` in attributes; `<title>` and JSON-LD keep the exact title.
- Task 8: to use a prompt's `i.ytimg.com` thumbnail as its share image, change `ogImagePath()` and `OG_IMAGE` in `src/lib/seo.ts` only (the prompt page already passes the item); CSP `img-src` already allows `i.ytimg.com`, but crawlers fetch it, not browsers.
- Task 9: CI builds with the placeholder unless `SITE_URL` is set; tests read the same variable, so CI may leave it unset. Add a guard that the deploy build (Task 10) never uses `https://cue.example`.
- Task 10: set the Cloudflare build variable `SITE_URL` to the real https origin (no path) before the first deploy; the placeholder must never be served or indexed. Check that `/robots.txt`, `/sitemap-index.xml` and `/sitemap-0.xml` are served as static assets with the right content types and are not blocked by `_headers` or `not_found_handling`.
- Task 11: run Lighthouse SEO and the Rich Results Test on one prompt page (needs a visible prompt); check the share preview (OG image, title) in one messenger.
- Task 12: CSP needs no change for the JSON-LD block (`application/ld+json` is a data block, not executed, so `script-src 'self'` stays); keep `_headers` from blocking `/robots.txt` and `/sitemap-*.xml`.
- Astro 7 redirect note: with i18n redirect enabled, deleting `src/pages/index.astro` fails with `MissingIndexForInternationalization`; keeping the required redirect page builds correctly but logs a route-priority warning. The emitted `dist/index.html` is a script-free redirect to `/en/`.
- Closed in the Task 5 audit: header and footer logo links now have a 44 px minimum height (test in `tests/tokens.test.ts`).
- Closed in the Task 5 audit: Arabic copy now writes `Cue` and `Cue Clips` in Latin script, matching the wordmark, `brand.name` and the prototype v6 string for `Follow Cue Clips`. A test bans the transliteration. If the owner prefers the transliteration, revert the audit commits for this item (test and copy) together.
- Closed in Task 6: back-to-top was retested on long EN/AR pages, passive resize handling was added, and the inherited sticky-header anchor bug was fixed with a separate first-body `#top` target; both floating and footer links now return `scrollY` to 0 and focus the target.
- Task 5 audit low (open): the language link carries `lang` of the other language but its `aria-label` is in the page language, so a screen reader may read "Switch to Arabic" with an Arabic voice (and the Arabic label with an English voice). The markup is what the Task 5 prompt prescribed. Fix later: put `lang={other}` on an inner `<span>` around the visible name, or drop the `aria-label` so the accessible name is the language name in its own language.
- Task 5 audit low (open): the footer `nav` labelled `lang.label` ("Language") also holds the "Back to top" link. Give the to-top link its own place outside that `nav`, or label the `nav` differently.
- Closed in Task 6: Arabic `header.follow` now says “Follow on YouTube.” Remaining wording note: Arabic `home.description` ends with “in Arabic,” which can read as if prompts were Arabic even though prompts are always English; owner/Claude may revise it in audit.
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
