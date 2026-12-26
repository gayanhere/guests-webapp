// guests.test.ts: unit tests for the add / edit guest form rules (FR-08, FR-09, FR-10, FR-11).
//
// Each test gives the rules some typed values (like a user filling in the form) and checks
// either the clean values that would be saved, or the error message key that would be shown.
// All names, numbers and addresses are made up (test strategy section 7).

import { describe, expect, it } from 'vitest';
import {
  GUEST_LIMITS,
  guestFormSchema,
  guestToFormInput,
  newGuestFormInput,
  type GuestFormInput,
} from './guests';

// Two made-up event ids (the shape the database gives: random "version 4" ids).
const WEDDING_ID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';
const HOMECOMING_ID = '7a1d2e3f-4b5c-4d6e-9f80-a1b2c3d4e5f6';
// A made-up household id.
const HOUSEHOLD_ID = 'c4d5e6f7-1a2b-4c3d-8e9f-0a1b2c3d4e5f';

// What every guest in these tests has unless a test changes it: no household, greeted as "you",
// greeting not chosen by the couple.
const NO_HOUSEHOLD = { household_id: null, greeting: 'you', greeting_is_override: false } as const;

/** A complete, valid set of typed values. Tests change only the field they are about. */
function typed(changes: Partial<GuestFormInput> = {}): GuestFormInput {
  return {
    full_name: 'Sunil Perera',
    phone: '077 123 4567',
    email: 'sunil@example.test',
    event_ids: [WEDDING_ID],
    ...NO_HOUSEHOLD,
    ...changes,
  };
}

/** The error message keys per field, or an empty object when everything is valid. */
function errorsOf(input: GuestFormInput): Record<string, string | undefined> {
  const result = guestFormSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
}

describe('guestFormSchema', () => {
  // ---- FR-08-AC1: a guest with a name and optional details ----
  it('FR-08-AC1 a complete guest gives clean values ready to save', () => {
    // Act
    const result = guestFormSchema.parse(typed({ email: '  sunil@example.test  ' }));

    // Assert: phone in the standard form, spaces around the email removed.
    expect(result).toEqual({
      full_name: 'Sunil Perera',
      phone: '+94771234567',
      email: 'sunil@example.test',
      event_ids: [WEDDING_ID],
      ...NO_HOUSEHOLD,
    });
  });

  it('FR-08-AC1 only the name is required: empty phone and email are saved as "not given"', () => {
    // Act
    const result = guestFormSchema.parse(typed({ phone: '', email: '   ', event_ids: [] }));

    // Assert
    expect(result).toEqual({
      full_name: 'Sunil Perera',
      phone: null,
      email: null,
      event_ids: [],
      ...NO_HOUSEHOLD,
    });
  });

  it.each([[''], ['    ']])('FR-08-AC1 a name of "%s" is required', (name) => {
    // Act + Assert
    expect(errorsOf(typed({ full_name: name }))).toEqual({ full_name: 'validation.required' });
  });

  // ---- FR-08-AC2: Sinhala, Tamil and English names kept exactly ----
  it.each([
    ['සුනිල් පෙරේරා', 'Sinhala'],
    ['ශ්‍රී ප්‍රියන්ත', 'Sinhala with joined letters (zero-width joiner)'],
    ['சுரேஷ் குமார்', 'Tamil'],
    ["Mr & Mrs O'Brien-Perera", 'English with symbols'],
  ])('FR-08-AC2 the name "%s" (%s) is kept exactly', (name) => {
    // Act + Assert: the saved name is the typed one, character for character.
    expect(guestFormSchema.parse(typed({ full_name: name })).full_name).toBe(name);
  });

  // ---- FR-08-AC3 / AC4: phone numbers (the detailed cases are in lib/phone.test.ts) ----
  it('FR-08-AC3 a phone number is saved in the standard form', () => {
    // Act + Assert
    expect(guestFormSchema.parse(typed({ phone: '94771234567' })).phone).toBe('+94771234567');
  });

  it.each([['077123456'], ['0112345678'], ['077 abc 4567']])(
    'FR-08-AC4 the phone number "%s" is refused with a clear message',
    (number) => {
      // Act + Assert
      expect(errorsOf(typed({ phone: number }))).toEqual({ phone: 'guests.errors.phoneInvalid' });
    },
  );

  // ---- FR-08-AC5: email format ----
  it.each([['sunil'], ['sunil@'], ['sunil@example'], ['sunil perera@example.test']])(
    'FR-08-AC5 the email "%s" is refused with a clear message',
    (address) => {
      // Act + Assert
      expect(errorsOf(typed({ email: address }))).toEqual({ email: 'validation.emailInvalid' });
    },
  );

  it('FR-08-AC5 an email longer than 254 characters is refused', () => {
    // Arrange: 249 letters + "@x.lk" = 254 characters (allowed); one more letter = 255.
    const longest = `${'a'.repeat(GUEST_LIMITS.email - 5)}@x.lk`;

    // Act + Assert
    expect(longest).toHaveLength(254);
    expect(errorsOf(typed({ email: `a${longest}` }))).toEqual({ email: 'validation.tooLong' });
  });

  // ---- FR-08-AC7: name length ----
  it('FR-08-AC7 a name of exactly 100 characters is accepted; 101 is refused', () => {
    // Arrange: 100 Sinhala letters, then 101.
    const hundred = 'ස'.repeat(GUEST_LIMITS.full_name);

    // Act + Assert
    expect(guestFormSchema.parse(typed({ full_name: hundred })).full_name).toBe(hundred);
    expect(errorsOf(typed({ full_name: `${hundred}ස` }))).toEqual({
      full_name: 'validation.tooLong',
    });
  });

  // ---- FR-10: the events the guest is invited to ----
  // Each row: what the form gives, what should be saved, and why the case matters.
  const tickedCases: [unknown, string[], string][] = [
    [[WEDDING_ID, HOMECOMING_ID], [WEDDING_ID, HOMECOMING_ID], 'two boxes ticked'],
    [[WEDDING_ID, WEDDING_ID], [WEDDING_ID], 'the same event twice'],
    [WEDDING_ID, [WEDDING_ID], 'the only box on the page, ticked (a single value)'],
    [false, [], 'no box ticked (the form library gives false)'],
    [undefined, [], 'no events on the page at all'],
  ];
  it.each(tickedCases)('FR-10 ticked events %j become %j (%s)', (ticked, expected) => {
    // Act + Assert
    expect(
      guestFormSchema.parse(typed({ event_ids: ticked as GuestFormInput['event_ids'] })).event_ids,
    ).toEqual(expected);
  });

  it('FR-10 something that is not an event id is refused', () => {
    // Act + Assert
    expect(errorsOf(typed({ event_ids: ['not-an-id'] }))).toEqual({
      event_ids: 'validation.chooseOne',
    });
  });
});

describe('guestFormSchema: household and greeting (F3b)', () => {
  // The form has no boxes for these yet (F3b steps 2 and 3); it carries the saved values through.
  // Each row: what the form gives, what is saved, and a description.
  const householdCases: [string | null, string | null, string][] = [
    [null, null, 'no household'],
    ['', null, 'the "no household" choice of a list'],
    [HOUSEHOLD_ID, HOUSEHOLD_ID, 'a household'],
  ];
  it.each(householdCases)('FR-09 household %j is saved as %j (%s)', (chosen, expected) => {
    // Act + Assert
    expect(guestFormSchema.parse(typed({ household_id: chosen })).household_id).toBe(expected);
  });

  it('FR-09 something that is not a household id is refused', () => {
    // Act + Assert
    expect(errorsOf(typed({ household_id: 'not-an-id' }))).toEqual({
      household_id: 'validation.chooseOne',
    });
  });

  it.each(['you', 'both', 'family'] as const)('FR-11 greeting "%s" is accepted', (greeting) => {
    // Act + Assert
    expect(guestFormSchema.parse(typed({ greeting })).greeting).toBe(greeting);
  });

  it('FR-11 a greeting that is not one of the three choices is refused', () => {
    // Act + Assert: e.g. a tampered form value.
    expect(errorsOf(typed({ greeting: 'sir' as unknown as GuestFormInput['greeting'] }))).toEqual({
      greeting: 'validation.chooseOne',
    });
  });

  it('FR-11-AC3 "chosen by the couple" is kept as given', () => {
    // Act + Assert
    expect(
      guestFormSchema.parse(typed({ greeting: 'both', greeting_is_override: true })),
    ).toMatchObject({ greeting: 'both', greeting_is_override: true });
  });
});

describe('newGuestFormInput', () => {
  it('FR-11-AC5 a new guest starts empty, in no household, greeted as "you" by default', () => {
    // Act
    const input = newGuestFormInput();

    // Assert: empty boxes, and the default greeting (not chosen by the couple).
    expect(input).toEqual({
      full_name: '',
      phone: '',
      email: '',
      event_ids: [],
      ...NO_HOUSEHOLD,
    });
  });
});

describe('guestToFormInput', () => {
  it('FR-08-AC6 a saved guest fills the edit form; "not given" becomes an empty box', () => {
    // Act
    const input = guestToFormInput({
      full_name: 'சுரேஷ் குமார்',
      phone_e164: null,
      email: null,
      event_ids: [HOMECOMING_ID],
      household_id: HOUSEHOLD_ID,
      greeting: 'both',
      greeting_is_override: true,
    });

    // Assert: the household and greeting are carried through unchanged (so saving keeps them).
    expect(input).toEqual({
      full_name: 'சுரேஷ் குமார்',
      phone: '',
      email: '',
      event_ids: [HOMECOMING_ID],
      household_id: HOUSEHOLD_ID,
      greeting: 'both',
      greeting_is_override: true,
    });
  });

  it('FR-08-AC6 a saved phone and email are shown as saved', () => {
    // Act + Assert
    expect(
      guestToFormInput({
        full_name: 'Sunil Perera',
        phone_e164: '+94771234567',
        email: 'sunil@example.test',
        event_ids: [],
        ...NO_HOUSEHOLD,
      }),
    ).toMatchObject({ phone: '+94771234567', email: 'sunil@example.test' });
  });
});
