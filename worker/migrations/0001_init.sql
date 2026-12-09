-- Cue CP schema 0001 (Task 13c). Forward-only: never edit this file after merge; change the schema with a new numbered file.
-- Wrangler runs each migration file in its own transaction.

CREATE TABLE settings(
  key TEXT PRIMARY KEY CHECK(length(key) BETWEEN 1 AND 64),
  value TEXT NOT NULL CHECK(length(value) BETWEEN 1 AND 64),
  updated_at TEXT NOT NULL CHECK(substr(updated_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(updated_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'));
INSERT INTO settings(key, value, updated_at) VALUES
  ('youtube.auto_publish', '0', '1970-01-01T00:00:00Z'),
  ('skills.auto_publish', '0', '1970-01-01T00:00:00Z'),
  ('templates.auto_publish', '0', '1970-01-01T00:00:00Z'),
  ('youtube.reapprove_on_edit', '0', '1970-01-01T00:00:00Z'),
  ('ai.drafting', 'workers_ai', '1970-01-01T00:00:00Z');

CREATE TABLE prompts(
  video_id TEXT PRIMARY KEY CHECK(length(video_id) = 11 AND video_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
  has_prompt INTEGER NOT NULL CHECK(has_prompt IN (0, 1)),
  prompt_sha256 TEXT CHECK(prompt_sha256 IS NULL OR (length(prompt_sha256) = 64 AND prompt_sha256 NOT GLOB '*[^0-9a-f]*')),
  approved_sha256 TEXT CHECK(approved_sha256 IS NULL OR (length(approved_sha256) = 64 AND approved_sha256 NOT GLOB '*[^0-9a-f]*')),
  category TEXT NOT NULL CHECK(category IN ('ugc', 'product', 'portrait', 'asmr', 'wildlife', 'other')),
  category_override TEXT CHECK(category_override IS NULL OR category_override IN ('ugc', 'product', 'portrait', 'asmr', 'wildlife', 'other')),
  published_at TEXT NOT NULL CHECK(length(published_at) BETWEEN 20 AND 32 AND substr(published_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(published_at, 11, 9) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden')),
  rev INTEGER NOT NULL DEFAULT 1 CHECK(typeof(rev) = 'integer' AND rev >= 1),
  published_rev INTEGER CHECK(published_rev IS NULL OR typeof(published_rev) = 'integer'),
  first_seen_at TEXT NOT NULL CHECK(substr(first_seen_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(first_seen_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  updated_at TEXT NOT NULL CHECK(substr(updated_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(updated_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  CHECK(published_rev IS NULL OR published_rev BETWEEN 1 AND rev),
  CHECK((has_prompt = 1) = (prompt_sha256 IS NOT NULL)));
CREATE INDEX prompts_status ON prompts(status, published_at DESC);

CREATE TABLE skills(
  id TEXT PRIMARY KEY CHECK(length(id) = 29 AND substr(id, 1, 3) = 'sk_' AND substr(id, 4) NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden')),
  rev INTEGER NOT NULL DEFAULT 1 CHECK(typeof(rev) = 'integer' AND rev >= 1),
  published_rev INTEGER CHECK(published_rev IS NULL OR typeof(published_rev) = 'integer'),
  created_by TEXT NOT NULL CHECK(created_by = 'owner' OR (length(created_by) = 35 AND substr(created_by, 1, 9) = 'token:tk_' AND substr(created_by, 10) NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*')),
  needs_check TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(needs_check) AND json_type(needs_check) = 'array'),
  created_at TEXT NOT NULL CHECK(substr(created_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(created_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  updated_at TEXT NOT NULL CHECK(substr(updated_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(updated_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  deleted_at TEXT CHECK(deleted_at IS NULL OR substr(deleted_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(deleted_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  repo_id INTEGER CHECK(repo_id IS NULL OR (typeof(repo_id) = 'integer' AND repo_id >= 1)),
  repo_owner TEXT NOT NULL CHECK(length(repo_owner) BETWEEN 1 AND 39 AND repo_owner NOT GLOB '*[^A-Za-z0-9-]*' AND repo_owner NOT GLOB '-*'),
  repo_name TEXT NOT NULL CHECK(length(repo_name) BETWEEN 1 AND 100 AND repo_name NOT GLOB '*[^A-Za-z0-9._-]*' AND repo_name NOT IN ('.', '..')),
  display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 80),
  description_en TEXT CHECK(description_en IS NULL OR length(description_en) BETWEEN 1 AND 280),
  description_ar TEXT CHECK(description_ar IS NULL OR length(description_ar) BETWEEN 1 AND 280),
  category TEXT NOT NULL DEFAULT 'other' CHECK(length(category) BETWEEN 1 AND 24 AND category NOT GLOB '*[^a-z0-9-]*' AND category NOT GLOB '-*'),
  tags TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(tags) AND json_type(tags) = 'array' AND json_array_length(tags) <= 8),
  license_spdx TEXT CHECK(license_spdx IS NULL OR (length(license_spdx) BETWEEN 1 AND 40 AND license_spdx NOT GLOB '*[^A-Za-z0-9.-]*')),
  stars INTEGER CHECK(stars IS NULL OR (typeof(stars) = 'integer' AND stars >= 0)),
  forks INTEGER CHECK(forks IS NULL OR (typeof(forks) = 'integer' AND forks >= 0)),
  pushed_at TEXT CHECK(pushed_at IS NULL OR substr(pushed_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(pushed_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0, 1)),
  is_fork INTEGER NOT NULL DEFAULT 0 CHECK(is_fork IN (0, 1)),
  homepage_url TEXT CHECK(homepage_url IS NULL OR (length(homepage_url) BETWEEN 9 AND 300 AND homepage_url GLOB 'https://?*')),
  install_command TEXT CHECK(install_command IS NULL OR length(install_command) BETWEEN 1 AND 300),
  facts_status TEXT NOT NULL DEFAULT 'pending' CHECK(facts_status IN ('ok', 'pending', 'rate_limited', 'not_found')),
  facts_fetched_at TEXT CHECK(facts_fetched_at IS NULL OR substr(facts_fetched_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(facts_fetched_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  place_skills_page INTEGER NOT NULL DEFAULT 1 CHECK(place_skills_page IN (0, 1)),
  place_home INTEGER NOT NULL DEFAULT 0 CHECK(place_home IN (0, 1)),
  language TEXT NOT NULL DEFAULT 'en_ar' CHECK(language IN ('en_ar', 'en', 'ar')),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 1000 CHECK(typeof(sort_order) = 'integer' AND sort_order BETWEEN 0 AND 9999),
  CHECK(published_rev IS NULL OR published_rev BETWEEN 1 AND rev));
CREATE UNIQUE INDEX skills_repo ON skills(lower(repo_owner), lower(repo_name)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX skills_route ON skills(lower(repo_owner) || '-' || lower(repo_name)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX skills_repo_id ON skills(repo_id) WHERE deleted_at IS NULL AND repo_id IS NOT NULL;
CREATE INDEX skills_status ON skills(status, pinned DESC, sort_order);

CREATE TABLE templates(
  id TEXT PRIMARY KEY CHECK(length(id) = 29 AND substr(id, 1, 3) = 'tp_' AND substr(id, 4) NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden')),
  rev INTEGER NOT NULL DEFAULT 1 CHECK(typeof(rev) = 'integer' AND rev >= 1),
  published_rev INTEGER CHECK(published_rev IS NULL OR typeof(published_rev) = 'integer'),
  created_by TEXT NOT NULL CHECK(created_by = 'owner' OR (length(created_by) = 35 AND substr(created_by, 1, 9) = 'token:tk_' AND substr(created_by, 10) NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*')),
  needs_check TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(needs_check) AND json_type(needs_check) = 'array'),
  created_at TEXT NOT NULL CHECK(substr(created_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(created_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  updated_at TEXT NOT NULL CHECK(substr(updated_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(updated_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  deleted_at TEXT CHECK(deleted_at IS NULL OR substr(deleted_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(deleted_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  slug TEXT NOT NULL CHECK(length(slug) BETWEEN 1 AND 64 AND slug NOT GLOB '*[^a-z0-9-]*' AND slug NOT GLOB '-*' AND slug NOT GLOB '*-'),
  kind TEXT NOT NULL CHECK(kind IN ('own', 'curated')),
  name_en TEXT CHECK(name_en IS NULL OR length(name_en) BETWEEN 1 AND 80),
  name_ar TEXT CHECK(name_ar IS NULL OR length(name_ar) BETWEEN 1 AND 80),
  desc_en TEXT CHECK(desc_en IS NULL OR length(desc_en) BETWEEN 1 AND 280),
  desc_ar TEXT CHECK(desc_ar IS NULL OR length(desc_ar) BETWEEN 1 AND 280),
  category TEXT NOT NULL CHECK(category IN ('landing', 'portfolio', 'blog', 'store', 'dashboard', 'docs', 'other')),
  tags TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(tags) AND json_type(tags) = 'array' AND json_array_length(tags) <= 8),
  preview_url TEXT CHECK(preview_url IS NULL OR (length(preview_url) BETWEEN 9 AND 300 AND preview_url GLOB 'https://?*')),
  download_url TEXT CHECK(download_url IS NULL OR (length(download_url) <= 300 AND download_url GLOB 'https://github.com/?*')),
  download_bytes INTEGER CHECK(download_bytes IS NULL OR (typeof(download_bytes) = 'integer' AND download_bytes BETWEEN 1 AND 2147483648)),
  license_spdx TEXT CHECK(license_spdx IS NULL OR (length(license_spdx) BETWEEN 1 AND 40 AND license_spdx NOT GLOB '*[^A-Za-z0-9.-]*')),
  place_templates_page INTEGER NOT NULL DEFAULT 1 CHECK(place_templates_page IN (0, 1)),
  place_home INTEGER NOT NULL DEFAULT 0 CHECK(place_home IN (0, 1)),
  place_category INTEGER NOT NULL DEFAULT 1 CHECK(place_category IN (0, 1)),
  place_search INTEGER NOT NULL DEFAULT 1 CHECK(place_search IN (0, 1)),
  language TEXT NOT NULL DEFAULT 'en_ar' CHECK(language IN ('en_ar', 'en', 'ar')),
  show_from TEXT CHECK(show_from IS NULL OR substr(show_from, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(show_from, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  hide_after TEXT CHECK(hide_after IS NULL OR substr(hide_after, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(hide_after, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 1000 CHECK(typeof(sort_order) = 'integer' AND sort_order BETWEEN 0 AND 9999),
  CHECK(published_rev IS NULL OR published_rev BETWEEN 1 AND rev),
  CHECK(hide_after IS NULL OR show_from IS NULL OR hide_after > show_from));
CREATE UNIQUE INDEX templates_slug ON templates(slug) WHERE deleted_at IS NULL;
CREATE INDEX templates_live ON templates(status, show_from, hide_after);

CREATE TABLE media(
  sha256 TEXT PRIMARY KEY CHECK((length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*')),
  mime TEXT NOT NULL CHECK(mime IN ('image/webp', 'image/png', 'image/jpeg')),
  bytes INTEGER NOT NULL CHECK(typeof(bytes) = 'integer' AND bytes BETWEEN 1 AND 409600),
  width INTEGER NOT NULL CHECK(typeof(width) = 'integer' AND width BETWEEN 1 AND 2560),
  height INTEGER NOT NULL CHECK(typeof(height) = 'integer' AND height BETWEEN 1 AND 2560),
  data BLOB NOT NULL CHECK(typeof(data) = 'blob' AND length(data) = bytes),
  created_at TEXT NOT NULL CHECK(substr(created_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(created_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'));
CREATE TABLE template_media(
  template_id TEXT NOT NULL REFERENCES templates(id),
  slot TEXT NOT NULL CHECK(slot IN ('desktop', 'phone')),
  sha256 TEXT NOT NULL REFERENCES media(sha256),
  PRIMARY KEY(template_id, slot));

CREATE TABLE tool_tokens(
  id TEXT PRIMARY KEY CHECK(length(id) = 29 AND substr(id, 1, 3) = 'tk_' AND substr(id, 4) NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*'),
  tool TEXT NOT NULL CHECK(tool IN ('claude_code', 'codex', 'opencode', 'gemini_cli', 'claude', 'chatgpt', 'gemini')),
  label TEXT NOT NULL CHECK(length(label) BETWEEN 1 AND 80),
  prefix TEXT NOT NULL CHECK(length(prefix) BETWEEN 1 AND 32 AND prefix NOT GLOB '*[^A-Za-z0-9_-]*'),
  hash TEXT NOT NULL UNIQUE CHECK((length(hash) = 64 AND hash NOT GLOB '*[^0-9a-f]*')),
  scope TEXT NOT NULL CHECK(scope IN ('read', 'draft')),
  enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0, 1)),
  created_at TEXT NOT NULL CHECK(substr(created_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(created_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  expires_at TEXT NOT NULL CHECK(substr(expires_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(expires_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  last_used_at TEXT CHECK(last_used_at IS NULL OR substr(last_used_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(last_used_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  revoked_at TEXT CHECK(revoked_at IS NULL OR substr(revoked_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(revoked_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  CHECK(expires_at > created_at));
CREATE TABLE proposals(
  id TEXT PRIMARY KEY CHECK(length(id) = 29 AND substr(id, 1, 3) = 'pr_' AND substr(id, 4) NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*'),
  kind TEXT NOT NULL CHECK(kind IN ('prompt', 'skill', 'template')),
  target_id TEXT CHECK(target_id IS NULL OR length(target_id) BETWEEN 11 AND 29),
  action TEXT NOT NULL CHECK(action IN ('create', 'update', 'delete')),
  base_rev INTEGER CHECK(base_rev IS NULL OR (typeof(base_rev) = 'integer' AND base_rev >= 1)),
  payload TEXT NOT NULL CHECK(length(payload) <= 65536 AND json_valid(payload) AND json_type(payload) = 'object'),
  reason TEXT CHECK(reason IS NULL OR length(reason) <= 500),
  status TEXT NOT NULL CHECK(status IN ('pending', 'approved', 'rejected', 'conflict', 'withdrawn')),
  token_id TEXT NOT NULL REFERENCES tool_tokens(id),
  created_at TEXT NOT NULL CHECK(substr(created_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(created_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  decided_at TEXT CHECK(decided_at IS NULL OR substr(decided_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(decided_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  CHECK((action = 'create') = (target_id IS NULL)));
CREATE INDEX proposals_queue ON proposals(status, created_at);
CREATE INDEX proposals_token ON proposals(token_id, status);
CREATE TABLE rate_limits(
  bucket TEXT NOT NULL CHECK(length(bucket) BETWEEN 1 AND 128),
  window_start INTEGER NOT NULL CHECK(typeof(window_start) = 'integer' AND window_start >= 0),
  count INTEGER NOT NULL CHECK(typeof(count) = 'integer' AND count >= 0),
  PRIMARY KEY(bucket, window_start));
CREATE TABLE audit_log(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL CHECK(substr(at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  actor TEXT NOT NULL CHECK(actor IN ('owner', 'system') OR (length(actor) = 35 AND substr(actor, 1, 9) = 'token:tk_' AND substr(actor, 10) NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*')),
  action TEXT NOT NULL CHECK(length(action) BETWEEN 1 AND 64),
  kind TEXT CHECK(kind IS NULL OR length(kind) BETWEEN 1 AND 32),
  target_id TEXT CHECK(target_id IS NULL OR length(target_id) BETWEEN 1 AND 64),
  detail TEXT NOT NULL DEFAULT '{}' CHECK(length(detail) <= 4096 AND json_valid(detail) AND json_type(detail) = 'object'),
  ray TEXT CHECK(ray IS NULL OR length(ray) <= 64));
CREATE INDEX audit_at ON audit_log(at DESC);
CREATE INDEX audit_target ON audit_log(target_id);
CREATE TABLE sync_runs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL CHECK(source IN ('youtube', 'publish_check', 'skill_facts')),
  started_at TEXT NOT NULL CHECK(substr(started_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(started_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  finished_at TEXT CHECK(finished_at IS NULL OR substr(finished_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(finished_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  status TEXT CHECK(status IS NULL OR status IN ('ok', 'no_change', 'error')),
  found INTEGER CHECK(found IS NULL OR (typeof(found) = 'integer' AND found >= 0)),
  added INTEGER CHECK(added IS NULL OR (typeof(added) = 'integer' AND added >= 0)),
  updated INTEGER CHECK(updated IS NULL OR (typeof(updated) = 'integer' AND updated >= 0)),
  error_code TEXT CHECK(error_code IS NULL OR length(error_code) BETWEEN 1 AND 64),
  CHECK(finished_at IS NULL OR finished_at >= started_at));
CREATE TABLE github_cache(
  key TEXT PRIMARY KEY CHECK(length(key) BETWEEN 1 AND 512),
  etag TEXT CHECK(etag IS NULL OR length(etag) <= 256),
  body TEXT CHECK(body IS NULL OR length(body) <= 300000),
  http_status INTEGER CHECK(http_status IS NULL OR (typeof(http_status) = 'integer' AND http_status BETWEEN 100 AND 599)),
  fetched_at TEXT NOT NULL CHECK(substr(fetched_at, 1, 10) GLOB '[0-9][0-9][0-9][0-9]-[01][0-9]-[0-3][0-9]' AND substr(fetched_at, 11) GLOB 'T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'));
