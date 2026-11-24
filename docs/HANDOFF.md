# HANDOFF

Copy this file to `docs/HANDOFF.md` in the `cue-site` repo. Every agent updates it after every completed step. Any model must be able to continue from this file alone, together with `AGENTS.md` and the task prompt.

Last updated: 2026-11-24 12:54 (UTC+3) by Codex

## 1. Where we are

| Field | Value |
|---|---|
| Phase | A (plan Tasks 1-4) |
| Current task | Task 3: Feed parser and merge |
| Branch | `task-03-feed-merge` |
| Step | Step 7: PR open; waiting for audit |
| Status | PR open, waiting for audit |
| PR | #3: https://github.com/muataz94/cue-site/pull/3 |
| Last commit on branch | `d67e068 feat: parse youtube feed and merge into archive`; handoff commit pending |
| Task prompt | `02-codex-foundation-prompt.md` (kept in the planning folder, not in the repo) |

## 2. Done in this task

- [x] Step 0: verified Task 2 PR #2 merged as `551be90`, fast-forwarded `main`, read the merged audit commits, and created `task-03-feed-merge`.
- [x] Task 2 audit: Claude added coverage for C1 controls and U+2028/U+2029 around marker lines, then fixed marker matching; merged commits `eb30661` and `ee04ad3`.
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

## 3. Not done yet

- [ ] Claude: audit PR #3 and push any fixes to `task-03-feed-merge`.
- [ ] Owner: squash-merge PR #3 when Claude says it is ready, then tell Codex `AUDIT DONE`.

## 4. Exact next command

```powershell
gh pr view 3 --json state,mergedAt
```

Expected result after audit and squash merge: `state` is `MERGED` and `mergedAt` is non-null.

## 5. Owner decisions (exact answers, with date)

| # | Question | Answer | Date |
|---|---|---|---|
| 1 | GitHub username; `gh` installed and logged in | `muataz94`; installed and authenticated | 2026-11-23 |
| 2 | Repo name `cue-site`, public | Confirmed live: `cue-site`, Public | 2026-11-23 |
| 3 | Licence | MIT | 2026-11-23 |
| 4 | Git email is the GitHub noreply address | Yes, configured locally (address intentionally omitted here) | 2026-11-23 |
| 5 | `#product` only, or also `#productshot` as alias | Accept both `#product` and `#productshot` | 2026-11-23 |
| 6 | View-count commits: (a) hourly, (b) views-only changes once a day | Option (b), daily; commit view-only changes at UTC hour 0 | 2026-11-23 |
| 7 | Use the Shorts-only feed (asked in Task 3) | Yes; feed works and contains the same 13 channel video IDs as uploads | 2026-11-24 |
| 8 | Commit filled `data/items.json` in the Task 4 PR | Not asked yet | |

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

## 7. Known issues and deviations

- Node v24.19.0 was initially installed; owner replaced it with required Node v22.23.5 before scaffolding.
- The prescribed robocopy command copied Astro's generic `AGENTS.md` over the project-specific file. Codex restored the captured project instructions; future scaffold copies must exclude `AGENTS.md`.
- Deleting `E:\Cue Clips Website\cue-scaffold` was blocked twice by execution policy; owner completed it manually.
- The generated `public/favicon.ico` remains in the repository but is unreferenced; deletion was blocked once by execution policy. The active SVG favicon uses only brand colors.
- Task 1 audit follow-up completed in Task 2: root lockfile engine range is synchronized to `>=22.23.4 <23`.
- Interface or plan deviations (must be owner-approved): Task 4 will add optional `commitViewsOnly?: boolean` because the owner chose daily view-only commits. No other deviations.

## 8. Environment notes

- Feed override env var used by CLI tests: not chosen yet (tests only; never set in workflows)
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
Commands before audit: focused suite 29 passed, full suite 33 passed, build ok, audit 0 vulnerabilities; CI passed before merge.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | medium | `src/lib/parse-description.ts`, `tests/parse-description.test.ts` | C1 separators and U+2028/U+2029 around `PROMPT:`/`MODEL:` markers needed explicit coverage and robust matching. | Added failing coverage, then updated marker matching. | `eb30661`, `ee04ad3` | fixed |

Result: merged and ready for Task 3.
