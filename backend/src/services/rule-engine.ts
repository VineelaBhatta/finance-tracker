import { RuleMatchType } from '../entities/rule.entity.js';

export interface MatchableRule {
  matchType: RuleMatchType;
  pattern: string;
  priority: number;
  createdAt?: Date;
}

const normalise = (text: string) => text.trim().toLowerCase();

function matches(rule: MatchableRule, description: string): boolean {
  const haystack = normalise(description);
  const needle = normalise(rule.pattern);
  if (!needle) return false;
  return rule.matchType === RuleMatchType.STARTS_WITH
    ? haystack.startsWith(needle)
    : haystack.includes(needle);
}

/** Lowest priority number first; ties broken by oldest rule so results are deterministic. */
export function sortRules<T extends MatchableRule>(rules: T[]): T[] {
  return [...rules].sort(
    (a, b) =>
      a.priority - b.priority ||
      (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0),
  );
}

/** Pure function: returns the first rule (by priority) that matches the description, if any. */
export function findMatchingRule<T extends MatchableRule>(
  description: string,
  rules: T[],
): T | undefined {
  return sortRules(rules).find((rule) => matches(rule, description));
}
