// households.test.ts: unit tests for the make / edit household form rules (FR-09).
//
// Each test gives the rules some values (like a user filling in the form) and checks either the
// clean values that would be saved, or the error message key that would be shown.
// All names and ids are made up (test strategy section 7).

import { describe, expect, it } from 'vitest';
import { HOUSEHOLD_LIMITS, householdFormSchema, type HouseholdFormInput } from './households';

// Three made-up guest ids (the shape the database gives: random "version 4" ids).
const SUNIL_ID = '3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f';
const KAMALA_ID = '7a1d2e3f-4b5c-4d6e-9f80-a1b2c3d4e5f6';
const NIMAL_ID = 'c4d5e6f7-1a2b-4c3d-8e9f-0a1b2c3d4e5f';

/** A complete, valid set of values. Tests change only the field they are about. */
function typed(changes: Partial<HouseholdFormInput> = {}): HouseholdFormInput {
  return {
    name: 'Perera family',
    member_ids: [SUNIL_ID, KAMALA_ID],
    main_contact_id: SUNIL_ID,
    ...changes,
  };
}

/** The error message keys per field, or an empty object when everything is valid. */
function errorsOf(input: HouseholdFormInput): Record<string, string | undefined> {
  const result = householdFormSchema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path[0], issue.message]));
}

describe('householdFormSchema', () => {
  it('FR-09-AC1 a name, members and a main contact give clean values ready to save', () => {
    // Act: spaces around the name, and one member ticked twice.
    const result = householdFormSchema.parse(
      typed({ name: '  Perera family  ', member_ids: [SUNIL_ID, KAMALA_ID, SUNIL_ID] }),
    );

    // Assert: the name is trimmed, the repeat removed, the main contact kept.
    expect(result).toEqual({
      name: 'Perera family',
      member_ids: [SUNIL_ID, KAMALA_ID],
      main_contact_id: SUNIL_ID,
    });
  });

  it('FR-09-AC1 Sinhala and Tamil names are kept exactly', () => {
    // Arrange: "Perera family" in Sinhala and "Kumar family" in Tamil.
    const sinhala = 'පෙරේරා පවුල';
    const tamil = 'குமார் குடும்பம்';

    // Act + Assert
    expect(householdFormSchema.parse(typed({ name: sinhala })).name).toBe(sinhala);
    expect(householdFormSchema.parse(typed({ name: tamil })).name).toBe(tamil);
  });

  it('Q14 the name is required: empty or only spaces is refused', () => {
    // Act + Assert
    expect(errorsOf(typed({ name: '' }))).toEqual({ name: 'validation.required' });
    expect(errorsOf(typed({ name: '   ' }))).toEqual({ name: 'validation.required' });
  });

  it('Q14 a name of 100 characters is accepted, 101 is refused', () => {
    // Arrange
    const longest = 'a'.repeat(HOUSEHOLD_LIMITS.name);

    // Act + Assert
    expect(errorsOf(typed({ name: longest }))).toEqual({});
    expect(errorsOf(typed({ name: `${longest}a` }))).toEqual({ name: 'validation.tooLong' });
  });

  it('FR-09-AC1 a household with no members ticked is refused', () => {
    // Act: nothing ticked (the form gives an empty list, or nothing at all).
    const emptyList = errorsOf(typed({ member_ids: [] }));
    const nothing = errorsOf(typed({ member_ids: undefined }));

    // Assert: "tick at least one guest" (and the main contact can't be a member either).
    expect(emptyList).toEqual({
      member_ids: 'households.errors.noMembers',
      main_contact_id: 'households.errors.chooseMainContact',
    });
    expect(nothing).toEqual(emptyList);
  });

  it('FR-09-AC1 a main contact must be chosen', () => {
    // Act + Assert: nothing chosen yet.
    expect(errorsOf(typed({ main_contact_id: '' }))).toEqual({
      main_contact_id: 'households.errors.chooseMainContact',
    });
  });

  it('FR-09-AC4 unticking the main contact means a new main contact must be chosen', () => {
    // Act: Sunil (the main contact) is unticked, only Kamala stays.
    const errors = errorsOf(typed({ member_ids: [KAMALA_ID], main_contact_id: SUNIL_ID }));

    // Assert
    expect(errors).toEqual({ main_contact_id: 'households.errors.chooseMainContact' });
  });

  it('FR-09-AC4 choosing a ticked member as the new main contact is accepted', () => {
    // Act
    const result = householdFormSchema.parse(
      typed({ member_ids: [KAMALA_ID, NIMAL_ID], main_contact_id: NIMAL_ID }),
    );

    // Assert
    expect(result.main_contact_id).toBe(NIMAL_ID);
  });

  it('shows every problem at once (empty name AND no main contact)', () => {
    // Act
    const errors = errorsOf(typed({ name: '', main_contact_id: '' }));

    // Assert: both messages, so the couple can fix everything in one go.
    expect(errors).toEqual({
      name: 'validation.required',
      main_contact_id: 'households.errors.chooseMainContact',
    });
  });
});
