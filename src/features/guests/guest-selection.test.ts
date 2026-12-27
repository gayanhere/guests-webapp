// guest-selection.test.ts: unit tests for the "Select" mode rules on the guest list
// (FR-10-AC2, FR-11-AC1, FR-11-AC2). The screens are tested in tests/e2e/guests-bulk.spec.ts;
// these tests pin down the two safety rules on their own.

import { describe, expect, it } from 'vitest';
import { countOwnGreetings, selectedShownIds, withGuestTicked } from './guest-selection';

// Three made-up guests, as the screen lists them. Only "b" has their own greeting.
const GUESTS = [
  { id: 'a', greeting_is_override: false },
  { id: 'b', greeting_is_override: true },
  { id: 'c', greeting_is_override: false },
];

describe('selectedShownIds', () => {
  it('FR-10-AC2 keeps the ticked guests, in screen order', () => {
    // Arrange: "c" and "a" were ticked (in that order).
    const ticked = new Set(['c', 'a']);

    // Act + Assert: both are shown, so both count, in the order of the screen.
    expect(selectedShownIds(ticked, GUESTS)).toEqual(['a', 'c']);
  });

  it('FR-10-AC2 leaves out a ticked guest the filter now hides', () => {
    // Arrange: "a" and "b" ticked, then the filter hides "a" (only "b" and "c" are shown).
    const ticked = new Set(['a', 'b']);
    const shown = GUESTS.slice(1);

    // Act + Assert: only "b" counts, so "a" can't be changed without being seen.
    expect(selectedShownIds(ticked, shown)).toEqual(['b']);
  });

  it('FR-10-AC2 gives an empty list when nothing is ticked', () => {
    expect(selectedShownIds(new Set(), GUESTS)).toEqual([]);
  });
});

describe('withGuestTicked', () => {
  it('FR-10-AC2 ticks a guest without changing the old set', () => {
    // Arrange: "a" ticked.
    const before = new Set(['a']);

    // Act: tick "b".
    const after = withGuestTicked(before, 'b', true);

    // Assert: a new set with both; the old one is untouched (React needs a new object).
    expect([...after].sort()).toEqual(['a', 'b']);
    expect([...before]).toEqual(['a']);
    expect(after).not.toBe(before);
  });

  it('FR-10-AC2 unticks a guest', () => {
    expect([...withGuestTicked(new Set(['a', 'b']), 'a', false)]).toEqual(['b']);
  });

  it('FR-10-AC2 ticking a guest twice keeps them once', () => {
    expect([...withGuestTicked(new Set(['a']), 'a', true)]).toEqual(['a']);
  });
});

describe('countOwnGreetings', () => {
  it('FR-11-AC1 counts the ticked guests with their own greeting (for the warning)', () => {
    // "b" has their own greeting and is among the guests to change.
    expect(countOwnGreetings(GUESTS, ['a', 'b', 'c'])).toBe(1);
  });

  it('FR-11-AC2 ignores guests with their own greeting who are not ticked', () => {
    // "b" is not among the guests to change, so there is nothing to warn about.
    expect(countOwnGreetings(GUESTS, ['a', 'c'])).toBe(0);
  });
});
