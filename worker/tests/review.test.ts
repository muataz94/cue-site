import { beforeAll, expect, it, vi } from 'vitest';
import { applyMigrations, openTestD1 } from '../../tests/helpers/d1-sqlite';
import { readReview } from '../src/routes/admin-review';

beforeAll(() => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network disabled')))));

it('lists pending entities and changed approved prompts', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  opened.db.exec("INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES('abcdefghijk','Pending',1,'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',NULL,'other',NULL,'2026-11-29T08:00:00Z','pending_review',1,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z'),('lmnopqrstuv','Changed',1,'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','other',NULL,'2026-11-29T08:00:00Z','approved',2,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z')");
  const response = await readReview(opened.db);
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.entities).toEqual([{ kind: 'prompt', id: 'abcdefghijk', status: 'pending_review', rev: 1, updatedAt: '2026-11-29T08:00:00Z', summary: 'Pending' }]);
  expect(body.changedSinceApproval).toEqual([{ id: 'lmnopqrstuv', rev: 2 }]);
  expect(body.proposals).toEqual([]);
  opened.close();
});

it('shows the current target value in a proposal diff', async () => {
  const opened = openTestD1();
  applyMigrations(opened.db);
  opened.db.exec("INSERT INTO prompts(video_id,title,has_prompt,prompt_sha256,approved_sha256,category,category_override,published_at,status,rev,published_rev,first_seen_at,updated_at) VALUES('abcdefghijk','Title',0,NULL,NULL,'other','product','2026-11-29T08:00:00Z','draft',1,NULL,'2026-11-29T08:00:00Z','2026-11-29T08:00:00Z'); INSERT INTO tool_tokens(id,tool,label,prefix,hash,scope,created_at,expires_at) VALUES('tk_00000000000000000000000000','codex','test','test','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','draft','2026-11-29T08:00:00Z','2026-11-30T08:00:00Z'); INSERT INTO proposals(id,kind,target_id,action,base_rev,payload,reason,status,token_id,created_at,decided_at) VALUES('pr_00000000000000000000000000','prompt','abcdefghijk','update',1,'{\"categoryOverride\":\"ugc\"}',NULL,'pending','tk_00000000000000000000000000','2026-11-29T08:00:00Z',NULL)");
  const body = await (await readReview(opened.db)).json();
  expect(body.proposals[0].diff).toEqual([{ field: 'categoryOverride', current: 'product', proposed: 'ugc' }]);
  opened.close();
});
