// duplicate-rules.test.ts: unit tests for the duplicate warnings on the guest form (FR-12):
// "who already has this number?", "which names look alike?" and what "Merge" / "Replace with
// new" save. All names, numbers and ids are made up (test strategy section 7).

import { describe, expect, it } from 'vitest';
import {
  REPLACE_PICKS,
  defaultPicks,
  editDistance,
  findPhoneMatches,
  findSimilarNames,
  isSimilarName,
  mergeFields,
  mergedValues,
  nameKey,
  type ComparableGuest,
} from './duplicate-rules';
import type { GuestFormValues } from '../../lib/validation/guests';

/** A made-up saved guest: no email, no events, no household, automatic "you", unless changed. */
function saved(changes: Partial<ComparableGuest> = {}): ComparableGuest {
  return {
    id: 'existing',
    full_name: 'Nimal Perera',
    phone_e164: '+94771234567',
    email: null,
    event_ids: [],
    household_id: null,
    greeting: 'you',
    greeting_is_override: false,
    ...changes,
  };
}

/** Made-up typed form values (already checked), with the same number, unless changed. */
function typed(changes: Partial<GuestFormValues> = {}): GuestFormValues {
  return {
    full_name: 'Nimal Perera',
    phone: '+94771234567',
    email: null,
    event_ids: [],
    household_id: null,
    greeting: 'you',
    greeting_is_override: false,
    ...changes,
  };
}

describe('findPhoneMatches (FR-12-AC1, AC3)', () => {
  const guests = [
    { id: 'a', phone_e164: '+94771234567' },
    { id: 'b', phone_e164: null },
    { id: 'c', phone_e164: '+94771234567' },
    { id: 'd', phone_e164: '+61491570006' },
  ];

  it('FR-12-AC1 finds every guest with the same standard number', () => {
    // Act: "077 123 4567" typed on the form became "+94771234567" (lib/phone.ts).
    const matches = findPhoneMatches(guests, '+94771234567');
    // Assert: both guests with that number, in list order.
    expect(matches.map((guest) => guest.id)).toEqual(['a', 'c']);
  });

  it('FR-12-AC1 leaves out the guest being edited', () => {
    expect(findPhoneMatches(guests, '+94771234567', 'a').map((guest) => guest.id)).toEqual(['c']);
  });

  it('FR-12-AC3 makes no check when there is no phone number', () => {
    // Assert: a guest without a number never matches the guests without a number.
    expect(findPhoneMatches(guests, null)).toEqual([]);
  });

  it('FR-12-AC1 finds nothing for a number no one has', () => {
    expect(findPhoneMatches(guests, '+94712345678')).toEqual([]);
  });
});

describe('nameKey and editDistance', () => {
  it('FR-12-AC3 ignores capitals, extra spaces, dots, commas and word order', () => {
    expect(nameKey('  Perera,  NIMAL ')).toBe('nimal perera');
    expect(nameKey('A. B. Perera')).toBe(nameKey('a b perera'));
    expect(nameKey('Mr & Mrs Perera')).toBe(nameKey('mrs mr perera'));
  });

  it('FR-12-AC3 ignores the invisible joiner in Sinhala joined letters', () => {
    // Arrange: ශ්‍රී typed with the joiner (U+200D) and without it.
    expect(nameKey('ශ්\u200dරී ප්\u200dරියන්ත')).toBe(nameKey('ශ්රී ප්රියන්ත'));
  });

  it('counts added, removed and changed letters', () => {
    expect(editDistance('perera', 'pereira', 5)).toBe(1);
    expect(editDistance('nimal', 'kamal', 5)).toBe(2);
    expect(editDistance('abc', 'abc', 5)).toBe(0);
  });

  it('stops early above the limit', () => {
    expect(editDistance('a', 'abcdefgh', 2)).toBe(3);
    expect(editDistance('abcdef', 'uvwxyz', 2)).toBe(3);
  });
});

describe('isSimilarName (FR-12-AC3, owner decision 2026-12-27)', () => {
  it('FR-12-AC3 the same words in another order or case are similar', () => {
    expect(isSimilarName('Nimal Perera', 'perera nimal')).toBe(true);
  });

  it('FR-12-AC3 up to 2 letters different are similar for names of 6+ letters', () => {
    expect(isSimilarName('Nimal Perera', 'Nimal Pereira')).toBe(true);
    expect(isSimilarName('Nimal Perera', 'Nimal Pereiraa')).toBe(true);
    expect(isSimilarName('Nimal Perera', 'NimalPerera')).toBe(true);
  });

  it('FR-12-AC3 three letters different are not similar', () => {
    expect(isSimilarName('Nimal Perera', 'Nimal Pereiraaa')).toBe(false);
  });

  it('FR-12-AC3 short names must have the same words', () => {
    // "Nimal" and "Kamal" are two letters apart, but they are different people.
    expect(isSimilarName('Nimal', 'Kamal')).toBe(false);
    expect(isSimilarName('Nimal', 'nimal')).toBe(true);
  });

  it('FR-12-AC3 works for Sinhala and Tamil names', () => {
    // Sinhala: the same name with the words swapped; Tamil: one letter left out.
    expect(isSimilarName('සුනිල් පෙරේරා', 'පෙරේරා සුනිල්')).toBe(true);
    expect(isSimilarName('சுரேஷ் குமார்', 'சுரேஷ் குமா')).toBe(true);
    // Different scripts are never similar.
    expect(isSimilarName('සුනිල් පෙරේරා', 'Sunil Perera')).toBe(false);
  });

  it('FR-12-AC3 an empty name is never similar', () => {
    expect(isSimilarName('', '')).toBe(false);
    expect(isSimilarName(' . ', 'Nimal')).toBe(false);
  });
});

describe('findSimilarNames (FR-12-AC3)', () => {
  const guests = [
    { id: '1', full_name: 'Nimal Perera' },
    { id: '2', full_name: 'Amal Silva' },
    { id: '3', full_name: 'perera nimal' },
    { id: '4', full_name: 'Nimal Pereira' },
    { id: '5', full_name: 'Nimal  Perera' },
  ];

  it('FR-12-AC3 gives at most 3, in list order', () => {
    expect(findSimilarNames('Nimal Perera', guests).map((guest) => guest.id)).toEqual([
      '1',
      '3',
      '4',
    ]);
  });

  it('FR-12-AC3 leaves out the guest being edited', () => {
    expect(findSimilarNames('Nimal Perera', guests, '1').map((guest) => guest.id)).toEqual([
      '3',
      '4',
      '5',
    ]);
  });

  it('FR-12-AC3 gives nothing while the name box is empty', () => {
    expect(findSimilarNames('  ', guests)).toEqual([]);
  });
});

describe('mergeFields (FR-12-AC2)', () => {
  it('FR-12-AC2 lists only the details that differ', () => {
    const fields = mergeFields(
      saved({ email: 'nimal@example.test', event_ids: ['wedding'] }),
      typed({ full_name: 'Nimal Perera Snr', email: 'nimal@example.test', event_ids: ['wedding'] }),
      false,
    );
    expect(fields).toEqual(['full_name']);
  });

  it('FR-12-AC2 events in another order are the same', () => {
    const fields = mergeFields(
      saved({ event_ids: ['wedding', 'homecoming'] }),
      typed({ event_ids: ['homecoming', 'wedding'] }),
      false,
    );
    expect(fields).toEqual([]);
  });

  it('FR-12-AC2 a main contact has no household to choose (FR-09-AC4)', () => {
    const fields = mergeFields(saved({ household_id: 'h1' }), typed({ household_id: null }), true);
    expect(fields).not.toContain('household_id');
  });

  it('FR-12-AC2 two automatic greetings follow the household, so there is nothing to choose', () => {
    const fields = mergeFields(
      saved({ household_id: 'h1', greeting: 'family' }),
      typed({ household_id: null, greeting: 'you' }),
      false,
    );
    expect(fields).toEqual(['household_id']);
  });

  it('FR-12-AC2 an own greeting on either side can be chosen', () => {
    const fields = mergeFields(
      saved({ greeting: 'both', greeting_is_override: true }),
      typed({ greeting: 'you' }),
      false,
    );
    expect(fields).toEqual(['greeting']);
  });
});

describe('defaultPicks (owner decision 2026-12-27)', () => {
  it('FR-12-AC2 starts with the existing values and both sets of events', () => {
    expect(defaultPicks(saved({ email: 'nimal@example.test', household_id: 'h1' }))).toEqual({
      full_name: 'existing',
      email: 'existing',
      event_ids: 'both',
      household_id: 'existing',
      greeting: 'existing',
    });
  });

  it('FR-12-AC2 starts with the typed value where the existing guest has none', () => {
    const picks = defaultPicks(saved({ email: null, household_id: null }));
    expect(picks.email).toBe('typed');
    expect(picks.household_id).toBe('typed');
  });
});

describe('mergedValues (FR-12-AC2)', () => {
  it('FR-12-AC2 Merge keeps the picked value of each detail, and both sets of events', () => {
    // Arrange: the saved guest is invited to the wedding; the typed one has an email and is
    // invited to the homecoming.
    const existing = saved({ event_ids: ['wedding'] });
    const fresh = typed({
      full_name: 'Nimal Perera Snr',
      email: 'nimal@example.test',
      event_ids: ['homecoming'],
    });

    // Act: the starting picks.
    const values = mergedValues(existing, fresh, defaultPicks(existing), false);

    // Assert: the existing name, the typed email (the existing one was empty), both events.
    expect(values).toEqual({
      full_name: 'Nimal Perera',
      phone: '+94771234567',
      email: 'nimal@example.test',
      event_ids: ['wedding', 'homecoming'],
      household_id: null,
      greeting: 'you',
      greeting_is_override: false,
    });
  });

  it('FR-12-AC2 Replace with new takes every typed value', () => {
    const existing = saved({ email: 'old@example.test', event_ids: ['wedding'] });
    const fresh = typed({ full_name: 'Nimal P', email: null, event_ids: ['homecoming'] });

    const values = mergedValues(existing, fresh, REPLACE_PICKS, false);

    expect(values).toMatchObject({
      full_name: 'Nimal P',
      email: null,
      event_ids: ['homecoming'],
      household_id: null,
    });
  });

  it('FR-12-AC2 a main contact stays in their household, and keeps "Whole family"', () => {
    // Arrange: the existing guest is the main contact of h1; the typed one has no household.
    const existing = saved({ household_id: 'h1', greeting: 'family' });

    // Act: Replace with new.
    const values = mergedValues(existing, typed(), REPLACE_PICKS, true);

    // Assert: still in h1, and the automatic greeting follows the household.
    expect(values.household_id).toBe('h1');
    expect(values.greeting).toBe('family');
    expect(values.greeting_is_override).toBe(false);
  });

  it('FR-11-AC5 an automatic greeting follows the household picked', () => {
    // Arrange: the typed guest chose household h2; the saved one is in none.
    const values = mergedValues(
      saved(),
      typed({ household_id: 'h2', greeting: 'family' }),
      { ...defaultPicks(saved()), household_id: 'typed' },
      false,
    );
    expect(values).toMatchObject({ household_id: 'h2', greeting: 'family' });
  });

  it('FR-11-AC2 an own greeting picked is kept even in a household', () => {
    const existing = saved({ household_id: 'h1', greeting: 'both', greeting_is_override: true });
    const values = mergedValues(existing, typed(), defaultPicks(existing), false);
    expect(values).toMatchObject({ greeting: 'both', greeting_is_override: true });
  });
});
