import { describe, it, expect } from 'vitest';
import { ROUND_TYPES, ROUND_RESULTS, ROLES, DECISION_ACTIONS } from './index';

describe('shared vocabulary', () => {
  it('lists rounds in interview order', () => {
    expect(ROUND_TYPES).toEqual(['LVL1', 'LVL2', 'MANAGERIAL', 'HR']);
  });

  it('includes CANCELLED as a round result (set on later rounds after a reject)', () => {
    expect(ROUND_RESULTS).toContain('CANCELLED');
  });

  it('has the five roles and four decision actions from the specs', () => {
    expect(ROLES).toHaveLength(5);
    expect(DECISION_ACTIONS).toEqual(['ISSUE', 'WAIT', 'VERIFY', 'AWAIT_APPROVAL']);
  });
});
