import type { D1Database } from './db';

// Workers AI binding, typed by hand (no workers-types dependency). Absent means drafting cannot run.
export type AiBinding = { run(model: string, input: unknown): Promise<unknown> };

export type CpEnv = {
  DB: D1Database;
  AI?: AiBinding;
  ACCESS_TEAM_DOMAIN: unknown;
  ACCESS_AUD: unknown;
  OWNER_EMAIL: unknown;
  ASSETS?: { fetch: (request: Request) => Promise<Response> };
};

export type AiEnv = { DB: D1Database };

export type ExecutionContextLike = { waitUntil(promise: Promise<unknown>): void };
export type ScheduledControllerLike = { scheduledTime: number };
