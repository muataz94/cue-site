CREATE INDEX IF NOT EXISTS skills_created_by ON skills(created_by, id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS templates_created_by ON templates(created_by, id) WHERE deleted_at IS NULL;
