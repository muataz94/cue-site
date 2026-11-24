# HANDOFF

Copy this file to `docs/HANDOFF.md` in the `cue-site` repo. Every agent updates it after every completed step. Any model must be able to continue from this file alone, together with `AGENTS.md` and the task prompt.

Last updated: 2026-11-24 12:12 (UTC+3) by Codex

## 1. Where we are

| Field | Value |
|---|---|
| Phase | A (plan Tasks 1-4) |
| Current task | Task 2: Description parser |
| Branch | `task-02-description-parser` |
| Step | Step 5: PR open; waiting for audit |
| Status | PR open, waiting for audit |
| PR | #2: https://github.com/muataz94/cue-site/pull/2 |
| Last commit on branch | `611b9ab feat: parse prompt, model and category from video descriptions`; handoff commit pending |
| Task prompt | `02-codex-foundation-prompt.md` (kept in the planning folder, not in the repo) |

## 2. Done in this task

- [x] Step 0: verified Task 1 audit PR #1 merged, fast-forwarded `main` to `4c0c601`, read the audit results, and created `task-02-description-parser`.
- [x] Task 2 failure scenarios identified: missing or empty `PROMPT:`, absent/empty `MODEL:`, unknown and mixed-case hashtags, first-category precedence, CRLF input, inline and multiline prompts, hashtag-only terminator, hostile HTML text, long input, mixed Arabic/English, removable and preserved invisible characters, `#productshot` alias, and linear-time performance on 200 KB input.
- [x] Audit follow-up: `npm install --package-lock-only` changed only the root engine range to `>=22.23.4 <23`; `npm audit --audit-level=high --json` reported 0 vulnerabilities.
- [x] Step 1: wrote `tests/parse-description.test.ts` with 29 tests covering every required behavior and edge case.
- [x] Step 2: focused test run failed as expected: `Cannot find module '../src/lib/parse-description'`.
- [x] Step 3: implemented exact `Category` and `Item` types plus linear, line-by-line `parseDescription`; no nested-quantifier regex or HTML interpretation.
- [x] Step 4: focused suite passed 29 tests. Self-review added and proved a failing regression for a model after a hashtag-only prompt terminator, then separated model and prompt scans; 29 tests passed again.
- [x] Step 4 verification: full suite passed 4 files/33 tests; `npm run build` ended `Complete!`; `dist/index.html` exists; `npm audit --audit-level=high` found 0 vulnerabilities; `git diff --check` passed; secret-like scan found none.
- [x] Step 5: self-reviewed the complete diff, pushed `task-02-description-parser`, and opened PR #2 with the exact required title and complete verification body.

## 3. Not done yet

- [ ] Claude: audit PR #2 and push any fixes to `task-02-description-parser`.
- [ ] Owner: squash-merge PR #2 when Claude says it is ready, then tell Codex `AUDIT DONE`.

## 4. Exact next command

```powershell
gh pr view 2 --json state,mergedAt
```

Expected result after the owner finishes the audit and squash-merges: `state` is `MERGED` and `mergedAt` is non-null.

## 5. Owner decisions (exact answers, with date)

| # | Question | Answer | Date |
|---|---|---|---|
| 1 | GitHub username; `gh` installed and logged in | `muataz94`; installed and authenticated | 2026-11-23 |
| 2 | Repo name `cue-site`, public | Confirmed live: `cue-site`, Public | 2026-11-23 |
| 3 | Licence | MIT | 2026-11-23 |
| 4 | Git email is the GitHub noreply address | Yes, configured locally (address intentionally omitted here) | 2026-11-23 |
| 5 | `#product` only, or also `#productshot` as alias | Accept both `#product` and `#productshot` | 2026-11-23 |
| 6 | View-count commits: (a) hourly, (b) views-only changes once a day | Option (b), daily; commit view-only changes at UTC hour 0 | 2026-11-23 |
| 7 | Use the Shorts-only feed (asked in Task 3) | Yes if the channel's Shorts appear in the feed; verify in Task 3 | 2026-11-23 |
| 8 | Commit filled `data/items.json` in the Task 4 PR | Not asked yet | |

## 6. [verify] items and results

| Item | How checked | Result | Date |
|---|---|---|---|
| Node version is 22.x | `node -v` | v22.23.5 | 2026-11-23 |
| `create-astro` accepts `--typescript strict` | scaffold run | Yes; create-astro 5.3.2 succeeded | 2026-11-23 |
| `tsconfig.json` extends `astro/tsconfigs/strict` | file check | Yes | 2026-11-23 |
| Action SHAs resolved live (checkout, setup-node) | `git ls-remote` output: `3d3c42e5aac5ba805825da76410c181273ba90b1 refs/tags/v7.0.1`; `949feb2413d6458794dcd2491c4babbbce0c15c1 refs/tags/v7.1.0` | checkout v7.0.1 and setup-node v7.1.0 pinned | 2026-11-23 |
| Feed thumbnail host in real fixture | `Select-String` on `tests/fixtures/feed.xml` | | |
| `media:statistics` path and `views` attribute | fixture check | | |
| Shorts feed `playlist_id=UUSH...` works | `curl.exe` | | |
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
