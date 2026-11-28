import { describe, expect, it } from 'vitest';

import { ACTORS, STATUSES, TRANSITIONS, canTransition } from '../src/state';

const allowed = new Set([
  'draft:pending_review:owner',
  'draft:pending_review:token',
  'pending_review:approved:owner',
  'pending_review:rejected:owner',
  'pending_review:draft:owner',
  'approved:published:system',
  'approved:hidden:owner',
  'published:hidden:owner',
  'hidden:approved:owner',
  'rejected:draft:owner',
]);

describe('CP content state machine', () => {
  it('matches the complete 6 x 6 x 3 transition matrix', () => {
    let accepted = 0;
    for (const from of STATUSES) {
      for (const to of STATUSES) {
        for (const actor of ACTORS) {
          const key = `${from}:${to}:${actor}`;
          expect(canTransition(from, to, actor), key).toBe(allowed.has(key));
          if (allowed.has(key)) accepted += 1;
        }
      }
    }
    expect(accepted).toBe(10);
  });

  it.each([
    [null, 'draft', 'owner'],
    ['draft', undefined, 'owner'],
    ['draft', 'pending_review', 1],
    ['unknown', 'pending_review', 'owner'],
    ['draft', 'unknown', 'owner'],
    ['draft', 'draft', 'owner'],
  ])('rejects unknown or non-string input', (from, to, actor) => {
    expect(canTransition(from, to, actor)).toBe(false);
  });

  it('exports deeply frozen transition data', () => {
    expect(Object.isFrozen(TRANSITIONS)).toBe(true);
    for (const transition of TRANSITIONS) {
      expect(Object.isFrozen(transition)).toBe(true);
      expect(Object.isFrozen(transition.actors)).toBe(true);
    }
  });

  it('never lets token or system actors approve, reject or hide', () => {
    for (const transition of TRANSITIONS) {
      if (transition.to === 'approved' || transition.to === 'rejected' || transition.to === 'hidden') {
        expect(transition.actors).toEqual(['owner']);
      }
    }
  });
});
