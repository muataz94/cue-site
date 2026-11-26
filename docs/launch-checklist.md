# Launch checklist

Last updated: 2026-11-26. Production origin: https://cue.muatazthaaer.workers.dev (no custom domain; none is bought in Task 11).

## 1. Scope and how to read this

This file records what was checked before launch and what is still open. It holds results only: no account email, no token, no verification code, no account ID.

- Result values: `PASS`, `FAIL: <short reason>`, `PENDING`, `N/A: <reason>`.
- "local, indicative" means the check ran on a throwaway copy of the repository built with test sample data (never committed). It never fills a live row and says nothing about headers or compression.
- "live" means the check ran against the production origin above.
- Who: Owner clicks in Chrome, YouTube Studio and Search Console. Claude and Codex run commands and build checks.
- Popularity labels are phase 2; nothing on the site is ranked by use or copies.
- At the time of writing the archive holds 14 items and all are hidden (no video description has a `PROMPT:` block yet), so no prompt page or category page exists on the live site.

## 2. Lighthouse

Method: Chrome DevTools > Lighthouse in an Incognito window with extensions off; Performance, Accessibility, Best Practices and SEO; three runs per row; record the median. Targets: Performance 90+, SEO 90+, Accessibility 95+ (Best Practices is recorded without a target). A score under target is recorded as a failure with the top three audit names and is fixed in its own owner-approved PR, not in Task 11.

| Page | Device | Performance | Accessibility | Best Practices | SEO | Date |
|---|---|---|---|---|---|---|
| home /en/ | mobile | PENDING | PENDING | PENDING | PENDING | - |
| home /en/ | desktop | PENDING | PENDING | PENDING | PENDING | - |
| prompt page | mobile | PENDING | PENDING | PENDING | PENDING | - |
| prompt page | desktop | PENDING | PENDING | PENDING | PENDING | - |

## 3. Manual checks

| Check | Where | How | Result | Date |
|---|---|---|---|---|
| A prompt containing `<b>x</b>` shows literally | local sample build, English prompt page | built HTML holds the escaped text and no raw `<b>x</b>` anywhere (local, indicative) | PASS | 2026-11-26 |
| A 600-character prompt is intact | local sample build, English prompt page | full 600 characters present in the page (local, indicative) | PASS | 2026-11-26 |
| A hostile `<script>` title is escaped | local sample build, every page | no raw script tag from item text; the escaped title is present (local, indicative) | PASS | 2026-11-26 |
| Prompt pages carry one valid JSON-LD block | local sample build, 18 prompt pages | each page has exactly one block and it parses (local, indicative) | PASS | 2026-11-26 |
| Arabic pages are right-to-left | local sample build and live /ar/ | html dir is rtl on /ar/ and not on /en/ (local, indicative; live /ar/ rtl confirmed) | PASS | 2026-11-26 |
| A long Arabic title (209 characters) is in the page and the CSS wraps long words | local sample build | title text present; built CSS has an overflow-wrap rule (local, indicative) | PASS | 2026-11-26 |
| A long Arabic title does not overflow a card or page on a phone | Owner, browser at narrow width | needs a visible prompt page or the local sample build served with `npm run preview` | PENDING | - |
| Reduced motion is respected | built CSS | a prefers-reduced-motion rule is present (local, indicative) | PASS | 2026-11-26 |
| Reduced motion behaves correctly | Owner, browser setting on | animations stop on the home page | PENDING | - |
| Keyboard-only use of the home page | Owner, live /en/ and /ar/ | Tab through header, language switch, filters and follow links; focus is always visible | PENDING | - |
| Console is clean under the live CSP | Owner, live /en/ | DevTools Console shows no violation | PENDING | - |
| Copy button works under the live CSP | Owner, a live prompt page | needs the first real prompt | PENDING | - |
| Video facade loads the embed under the live CSP | Owner, a live prompt page | needs the first real prompt | PENDING | - |
| Home share preview | Owner, paste the home URL into a share preview tool | title, description and image are right | PENDING | - |
| Prompt share preview | Owner, a live prompt page | needs the first real prompt | PENDING | - |
| Rich Results Test on a prompt page | Owner, Google Rich Results Test | needs the first real prompt | PENDING | - |
| Hidden videos do not appear | live site | 14 items hidden: no prompt page, no category page, sitemap lists only /en/ and /ar/ | PASS | 2026-11-26 |
| Hidden items are absent from output | local sample build | hidden IDs absent from every page and the sitemap (local, indicative) | PASS | 2026-11-26 |

## 4. YouTube description convention

Put this in the description of a real upload. The prompt starts at `PROMPT:` and ends at the first `MODEL:` line or a line that holds only hashtags. Never put the site URL between `PROMPT:` and `MODEL:`; it would become prompt text. The category is the first hashtag in the description that is one of `#ugc`, `#product`, `#productshot`, `#portrait`, `#asmr`, `#wildlife`; otherwise it is `other`.

```
PROMPT:
Write the prompt here. It can run over several lines.

MODEL: Veo 3
#ugc #productshot
https://cue.muatazthaaer.workers.dev
```

| Check | Where | How | Result | Date |
|---|---|---|---|---|
| Convention works on three real uploads | Owner edits three descriptions; the hourly ingest publishes | each shows as a visible prompt with the right category and model | PENDING | - |
| A video without a block stays hidden | live site | see the hidden-videos row in section 3 | PASS | 2026-11-26 |
| YouTube accepts the block | Owner, YouTube Studio | Save works; angle brackets are not accepted in descriptions, so a real upload cannot carry `<b>x</b>` | PENDING | - |

## 5. Channel links and avatar

| Check | Where | How | Result | Date |
|---|---|---|---|---|
| Site channel link is the owner-approved address | source, `CHANNEL_URL` | equals https://www.youtube.com/@cue-clips; guarded by `tests/site-links.test.ts` | PASS | 2026-11-26 |
| That address is the right channel | live YouTube page | the page returns the channel ID UC739yG9R2zYRaIoA_2rsPqA, title Cue Clips | PASS | 2026-11-26 |
| Channel avatar is the new Cue logo | Owner, YouTube Studio > Customization | upload the logo | PENDING | - |
| Site URL in the channel About section | Owner, YouTube Studio > Customization | add https://cue.muatazthaaer.workers.dev | PENDING | - |
| Site URL in video descriptions | Owner | add the URL after the hashtag line, as in section 4 | PENDING | - |

## 6. Search Console

Only a URL-prefix property works on a workers.dev address (a Domain property needs DNS the owner does not control). Verification method: the HTML tag, added in a separate small pull request after the owner has the code. The code is public by design but is kept out of this file. The HTML file method is not used: the host redirects some file paths and Google does not follow redirects for that file.

| Check | Where | How | Result | Date |
|---|---|---|---|---|
| robots.txt allows crawling and names the sitemap | live /robots.txt | Allow: / and the Sitemap line on the real origin | PASS | 2026-11-26 |
| Sitemap index and its page list are correct | live /sitemap-index.xml | lists /en/ and /ar/ only, no 404 page, no preview host | PASS | 2026-11-26 |
| Production is indexable | live responses | no noindex header or robots meta on /en/ and /ar/; 404 page is noindex | PASS | 2026-11-26 |
| URL-prefix property added | Owner, Search Console | property https://cue.muatazthaaer.workers.dev/ | PENDING | - |
| Verification tag shipped | follow-up pull request | tag on /en/ and /ar/ only; kept permanently | PENDING | - |
| Property verified | Owner, Search Console | Verify succeeds | PENDING | - |
| Sitemap submitted | Owner, Search Console > Sitemaps | submit sitemap-index.xml; status Success | PENDING | - |

## 7. Carried-over verification items

| Check | Where | How | Result | Date |
|---|---|---|---|---|
| Root redirect | live / | the root request is a redirect to /en/ (301 confirmed by Codex on 2026-11-26) | PASS | 2026-11-26 |
| /404/ and /404.html redirect to /404 | live | both redirect to /404, which returns 200 and has a noindex robots meta; behaviour recorded, not changed | PASS | 2026-11-26 |
| Preview comment and noindex on the next pull request | this pull request | Cloudflare check passes, the build log gives the preview URL, the preview sends x-robots-tag noindex | PENDING | - |
| ci is still the only required check | repository ruleset | required checks list holds only ci from GitHub Actions | PASS | 2026-11-26 |
| Ingest bridge makes ci required-check green on a real bot pull request | bot pull request 13 | the publish job failed at its run lookup (HTTP 404 on the dispatched run), the bridge never ran, the pull request stays blocked although the dispatched ci run passed | FAIL: bridge did not run on a real bot pull request | 2026-11-26 |
| Production build after a bot squash merge | Cloudflare build after a data merge | needs a bot pull request that merges | PENDING | - |
| Scheduled ingest runs every hour | Actions runs for ingest | only three scheduled runs in the last 16 hours (one passed, two failed) | FAIL: schedule is irregular | 2026-11-26 |

## 8. Open owner decisions

Recorded only. None is changed in Task 11 without an exact instruction and a failing test first.

| Decision | Status | Note |
|---|---|---|
| Arabic alt text for the logo | open | the share image alt is in English only |
| Share image | open | one same-origin image for every page versus a per-prompt YouTube thumbnail |
| Single JSON-LD `set:html` exception | open | approved earlier; confirm or replace |
| Sitemap 404 rule | open | a prompt page whose slug starts with 404 is left out of the sitemap; practical rule: do not start a video title with 404 |
| Windows test timeout | open | one test can pass the 5 second default on Windows; use `npx vitest run --testTimeout=30000` locally |

## 9. After the first real prompt

These rows stay PENDING until a real description with a `PROMPT:` block is ingested. A follow-up pull request fills them.

| Item | Who |
|---|---|
| Lighthouse on a prompt page, mobile and desktop | Owner |
| Copy button and video facade under the live CSP | Owner |
| Rich Results Test and prompt share preview | Owner |
| Convention on three real uploads | Owner |
| Ingest bridge and merge of a real bot pull request | Claude, after the bridge fix |
| Search Console: tag, Verify, sitemap submission | Owner |
| Channel avatar, About link, video description links | Owner |
| Keyboard, reduced motion, console, home share preview | Owner |
