# Data PR review guard

MED-1: an ingest data PR opens without auto-merge and needs owner review when `data/cp/site.json` adds or changes a URL-bearing value, or the comparison cannot be completed with certainty. Other data-only updates keep auto-merge.

| Entity | Non-URL keys | URL-bearing keys |
| --- | --- | --- |
| prompts | id, category, rev | any future key |
| skills | id, displayName, descriptionEn, descriptionAr, category, tags, licenseSpdx, stars, forks, pushedAt, archived, isFork, placeSkillsPage, placeHome, language, pinned, sortOrder, rev | repoOwner, repoName, homepageUrl, installCommand, any future key |
| templates | id, slug, kind, nameEn, nameAr, descEn, descAr, category, tags, downloadBytes, licenseSpdx, placeTemplatesPage, placeHome, placeCategory, placeSearch, language, pinned, sortOrder, rev | previewUrl, downloadUrl, media, any future key |

Review codes are `parse_failed`, `unknown_shape`, `duplicate_id`, `url_added`, `url_changed`, `url_in_text`, `gate_changed`, `shrink`, and `items_unreadable`. A changed `youtube.autoPublish` is `gate_changed`. New or changed non-URL text containing a URL or media-like path also needs review. Unknown keys fail closed.

LOW-1 refuses an artifact only when it would take a site with visible items to zero visible items. LOW-2 sends a large visible-set shrink to review rather than rejecting it.

A data PR with the body line `Owner review required` does not merge by itself. Open the diff of `data/cp/site.json`, check every new or changed link, then merge with squash (title `data: update prompts`) or close it and fix the CP. While it is open, later runs skip for 3 h and then fail on the stale alarm until you act.

Per-field text rule (PR #32 Stage 2): `url_in_text` compares each non-URL field's old and new value separately and flags only a new or changed field whose new value (nested strings included) contains a URL or media-like path, so an old URL in an unchanged field next to a stars or date change stays automatic. A JSON type change (null, boolean, number, string, array, object) on a non-URL field gives `unknown_shape` unless the key is in `TYPE_FLEX_KEYS`: stars, forks, pushedAt, downloadBytes, sortOrder, rev, category; those keys are still scanned for URLs.

Delta patch (PR #32, AUDIT-PR32-DELTA): `TYPE_FLEX_KEYS` may change type only between null and a number or string; any other type change is `unknown_shape`. An exception inside the detector gives the code `internal_error` and `review` (exit 0).

Promoting an entity whose text already contains a URL (placeHome, pinned, sortOrder) auto-merges, because that text is already on main.
