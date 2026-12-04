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
