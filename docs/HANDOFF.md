# HANDOFF

Copy this file to `docs/HANDOFF.md` in the `cue-site` repo. Every agent updates it after every completed step. Any model must be able to continue from this file alone, together with `AGENTS.md` and the task prompt.

Last updated: 2026-11-23 14:18 (UTC+3) by Codex

## 1. Where we are

| Field | Value |
|---|---|
| Phase | A (plan Tasks 1-4) |
| Current task | Task 1: Repository, tooling and accounts |
| Branch | `task-01-audit` |
| Step | Step 13: audit branch handoff |
| Status | Task 1 on main, waiting for audit |
| PR | none; Claude will open the Task 1 audit PR |
| Last commit on branch | `db105a0 chore: scaffold astro project and tooling` on `main`; audit handoff commit pending |
| Task prompt | `02-codex-foundation-prompt.md` (kept in the planning folder, not in the repo) |

## 2. Done in this task

- [x] Step 1: tools checked; Node v22.23.5, npm 10.9.9, Git 2.55.0, GitHub CLI 2.102.0; `gh` authenticated as `muataz94`.
- [x] Step 2: global `core.autocrlf=false`; local Git identity uses `muataz94` and the supplied GitHub noreply address.
- [x] Step 3: confirmed `E:\Cue Clips Website\cue-site`, public GitHub repository, `main`, `AGENTS.md`, and `docs/HANDOFF.md`.
- [x] Step 4 partial: `create-astro` 5.3.2 accepted `--typescript strict`; minimal scaffold copied into the repository; `tsconfig.json` extends `astro/tsconfigs/strict`.
- [x] The scaffold's generic `AGENTS.md` briefly overwrote the project file; Codex caught this in robocopy output and restored the project-specific instructions captured earlier in the session.
- [x] Step 4 complete: owner deleted temporary folder; Astro 7.4.13, Vitest 5.1.1 and tsx 4.23.15 installed; npm metadata checked; `npm audit --audit-level=high` found 0 vulnerabilities.
- [x] Step 5: added `test` and `ingest` scripts and `vitest.config.ts` test include.
- [x] Step 6: added required ignores, LF/UTF-8 editor rules, README, and MIT licence.
- [x] Step 7: added the exact seven VS Code extension recommendations; scaffold launch config removed.
- [x] Step 8: added lockfile and unsafe-HTML guard tests; baseline passed (2 files, 3 tests); each guard was deliberately made to fail for the intended reason, restored, and the full suite passed again.
- [x] Step 9: added minimal `ci` workflow with read-only permissions, checkout credentials disabled, Node 22 npm cache, `npm ci`, tests, and build; both actions pinned to live-resolved full SHAs.
- [x] Step 10: `npm test` passed 2 files/3 tests; `npm run build` completed and generated `dist/index.html`; ignored outputs and environment files absent from status; secret-like string scan found none.
- [x] Step 11 partial: created the single authorised root commit on `main` with exact message `chore: scaffold astro project and tooling`; local tests and build are green.
- [x] Step 11 complete: pushed `db105a0` to `origin/main`; GitHub Actions run 45162691936 completed successfully and every `ci` step passed.
- [x] Step 12: owner created active `main` ruleset with no bypass, PR required at 0 approvals, required `ci`, deletion restriction, and force-push block; set Actions read-only permissions; disabled Actions PR approval; enabled secret scanning and push protection; confirmed account passkey or 2FA.
- [x] Step 12 proof: direct push of empty commit `8ab4193 test: ruleset check` was rejected with GH013, required `ci`, and "Changes must be made through a pull request"; owner approved `git reset --hard origin/main`, returning local `main` to `db105a0`.
- [x] Step 13 partial: created `task-01-audit` from `db105a0` and prepared this handoff for Claude.

## 3. Not done yet

- [ ] Claude: audit Task 1 using `AUDIT-PLAYBOOK.md`, commit the audit log and any fixes on `task-01-audit`, and open a PR titled `chore: task 1 audit fixes and handoff`.
- [ ] Owner: squash-merge the audit PR when Claude says it is ready, then tell Codex `AUDIT DONE`.

## 4. Exact next command

```powershell
Get-Content -Raw -LiteralPath .\AGENTS.md
```

Expected result: Claude reads the complete repository rules before auditing Task 1.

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
- Interface or plan deviations (must be owner-approved): Task 4 will add optional `commitViewsOnly?: boolean` because the owner chose daily view-only commits. No other deviations.

## 8. Environment notes

- Feed override env var used by CLI tests: not chosen yet (tests only; never set in workflows)
- Anything unusual about this PC or install: Windows PowerShell; repository path contains spaces; Node v22.23.5 installed.

## 9. Audit log

One block per PR. Severity: critical, high, medium, low. Critical, high and medium are fixed before merge. Low may be fixed or recorded in section 7 with the owner's agreement.

### PR #<n>: <exact PR title>

Audited by: <Claude> on <date>. Commit audited: <short SHA>.
Commands: `npm ci` <ok/fail>, `npm test` <n passed>, `npm run build` <ok/fail>, `npm audit --audit-level=high` <0 high/critical>, CI `ci` <pass/fail>.

| # | Severity | File:line | Finding | Fix | Fix commit | Status |
|---|---|---|---|---|---|---|
| 1 | <high> | <src/lib/parse-feed.ts:42> | <what is wrong and why it matters> | <what was changed; test added> | <short SHA> | <fixed / open / accepted by owner> |

Result: <ready to merge / blocked: reason>
