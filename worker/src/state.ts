export const STATUSES = ['draft', 'pending_review', 'approved', 'published', 'rejected', 'hidden'] as const;
export const ACTORS = ['owner', 'token', 'system'] as const;

export type Status = (typeof STATUSES)[number];
export type Actor = (typeof ACTORS)[number];

export const TRANSITIONS = Object.freeze([
  Object.freeze({ from: 'draft', to: 'pending_review', actors: Object.freeze(['owner', 'token']) }),
  Object.freeze({ from: 'pending_review', to: 'approved', actors: Object.freeze(['owner']) }),
  Object.freeze({ from: 'pending_review', to: 'rejected', actors: Object.freeze(['owner']) }),
  Object.freeze({ from: 'pending_review', to: 'draft', actors: Object.freeze(['owner']) }),
  Object.freeze({ from: 'approved', to: 'published', actors: Object.freeze(['system']) }),
  Object.freeze({ from: 'approved', to: 'hidden', actors: Object.freeze(['owner']) }),
  Object.freeze({ from: 'published', to: 'hidden', actors: Object.freeze(['owner']) }),
  Object.freeze({ from: 'hidden', to: 'approved', actors: Object.freeze(['owner']) }),
  Object.freeze({ from: 'rejected', to: 'draft', actors: Object.freeze(['owner']) }),
]);

export function canTransition(from: unknown, to: unknown, actor: unknown): boolean {
  if (typeof from !== 'string' || typeof to !== 'string' || typeof actor !== 'string') return false;
  return TRANSITIONS.some((transition) =>
    transition.from === from && transition.to === to && transition.actors.some((allowed) => allowed === actor));
}
