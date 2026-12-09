import { RuleMatchType } from '../entities/rule.entity.js';
import { findMatchingRule, type MatchableRule } from './rule-engine.js';

const rule = (
  pattern: string,
  priority = 100,
  matchType = RuleMatchType.CONTAINS,
  createdAt = new Date('2026-01-01'),
): MatchableRule & { id: string } => ({ id: `${pattern}-${priority}`, pattern, priority, matchType, createdAt });

describe('findMatchingRule', () => {
  it('matches "contains" case-insensitively and ignores surrounding spaces', () => {
    const r = rule('  SwIggy ');
    expect(findMatchingRule('UPI-swiggy order 123', [r])).toBe(r);
  });

  it('"starts_with" only matches at the beginning', () => {
    const r = rule('uber', 100, RuleMatchType.STARTS_WITH);
    expect(findMatchingRule('UBER TRIP', [r])).toBe(r);
    expect(findMatchingRule('Paid to UBER', [r])).toBeUndefined();
  });

  it('returns undefined when nothing matches or the pattern is blank', () => {
    expect(findMatchingRule('Rent', [rule('swiggy')])).toBeUndefined();
    expect(findMatchingRule('Rent', [rule('   ')])).toBeUndefined();
    expect(findMatchingRule('Rent', [])).toBeUndefined();
  });

  it('the lowest priority number wins, regardless of array order', () => {
    const generic = rule('amazon', 200);
    const specific = rule('amazon prime', 10);
    expect(findMatchingRule('AMAZON PRIME VIDEO', [generic, specific])).toBe(specific);
  });

  it('breaks priority ties by the oldest rule', () => {
    const older = rule('food', 50, RuleMatchType.CONTAINS, new Date('2026-01-01'));
    const newer = rule('food', 50, RuleMatchType.CONTAINS, new Date('2026-06-01'));
    expect(findMatchingRule('food court', [newer, older])).toBe(older);
  });

  it('does not mutate the input array', () => {
    const rules = [rule('b', 2), rule('a', 1)];
    findMatchingRule('a', rules);
    expect(rules.map((r) => r.pattern)).toEqual(['b', 'a']);
  });
});
