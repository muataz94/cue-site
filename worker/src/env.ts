import type { D1Database } from './db';

export type CpEnv = {
  DB: D1Database;
  ACCESS_TEAM_DOMAIN: unknown;
  ACCESS_AUD: unknown;
  OWNER_EMAIL: unknown;
};

export type AiEnv = { DB: D1Database };

export type ExecutionContextLike = { waitUntil(promise: Promise<unknown>): void };
export type ScheduledControllerLike = { scheduledTime: number };
