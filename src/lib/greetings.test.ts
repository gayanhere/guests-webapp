// greetings.test.ts: unit tests for the greeting choices and the automatic greeting rule
// (FR-11-AC5, owner decision 2026-12-24). The same rule is tested in the database by
// tests/api/households.spec.ts; these tests prove the screens will show the same thing.

import { describe, expect, it } from 'vitest';
import { GREETINGS, automaticGreeting, greetingAfterHouseholdChange } from './greetings';

describe('GREETINGS', () => {
  it('FR-11 lists the three choices in screen order, as the database stores them', () => {
    // Assert: exactly the three words the database's check allows, "you" first (the default).
    expect(GREETINGS).toEqual(['you', 'both', 'family']);
  });
});

describe('automaticGreeting', () => {
  it('FR-11-AC5 a guest outside a household is greeted as "you"', () => {
    expect(automaticGreeting(false)).toBe('you');
  });

  it('FR-11-AC5 a guest in a household is greeted as "whole family"', () => {
    expect(automaticGreeting(true)).toBe('family');
  });
});

describe('greetingAfterHouseholdChange', () => {
  // Each row: current greeting, is it the guest's own?, in a household afterwards?, expected.
  it.each([
    // Not their own greeting: the household decides.
    ['you', false, true, 'family'],
    ['both', false, true, 'family'],
    ['family', false, false, 'you'],
    ['both', false, false, 'you'],
    // Their own greeting: always kept, joining or leaving.
    ['both', true, true, 'both'],
    ['you', true, true, 'you'],
    ['family', true, false, 'family'],
  ] as const)(
    'FR-11-AC5 greeting "%s" (own: %s), in a household afterwards: %s → "%s"',
    (current, isOwn, inHouseholdAfter, expected) => {
      // Act + Assert
      expect(greetingAfterHouseholdChange(current, isOwn, inHouseholdAfter)).toBe(expected);
    },
  );
});
