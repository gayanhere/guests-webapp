// households.ts (validation): the rules for the "make / edit household" form (FR-09).
//
// Written with Zod, like the guest form (lib/validation/guests.ts). Each error message is a
// translation key; the form shows the text in the user's language.
//
// What the form produces (ready to save with save_household()):
//   name            : the household's name, spaces at both ends removed (Sinhala, Tamil and
//                     English kept exactly). Required, at most 100 characters (Q14).
//   member_ids      : the guests who will be in the household after saving (at least one)
//   main_contact_id : the main contact, who must be one of member_ids (FR-09-AC1, AC4)
//
// The SAME rules are enforced again by the database (supabase/migrations/..._households_and_
// greetings.sql: the name check, and save_household() refuses a main contact who is not a
// member), so skipping the form can't get around them (architecture AD-10). If you change a limit
// here, change it there too.

import { z } from 'zod';

/** Maximum number of characters of a household's name. Must match the database check. */
export const HOUSEHOLD_LIMITS = {
  // Q14 (proposed 2026-12-24): the same limit as a guest's name (FR-08-AC7).
  name: 100,
} as const;

/** The household's name: required, 1 to 100 characters after removing spaces at both ends. */
const name = z
  .string()
  .trim()
  .min(1, { error: 'validation.required' })
  .max(HOUSEHOLD_LIMITS.name, { error: 'validation.tooLong' });

/**
 * The members (guest ids). The tick boxes give a list; anything else (nothing ticked) becomes an
 * empty list, which is then refused: a household needs at least one member.
 */
const memberIds = z.preprocess(
  (ticked) => (Array.isArray(ticked) ? ticked : []),
  z
    .array(z.uuid())
    .min(1, { error: 'households.errors.noMembers' })
    .transform((ids) => [...new Set(ids)]),
);

/**
 * The household form.
 * In:  the raw values from the form (name box, member tick boxes, main contact choice).
 * Out: values ready to save (see the top of this file).
 * The last step checks the main contact is one of the TICKED members (FR-09-AC4): unticking the
 * main contact means a new one must be chosen before saving.
 */
export const householdFormSchema = z
  .object({
    name,
    member_ids: memberIds,
    // '' (nothing chosen yet) is refused with the same message as "not a member".
    main_contact_id: z.string(),
  })
  .refine((values) => values.member_ids.includes(values.main_contact_id), {
    path: ['main_contact_id'],
    error: 'households.errors.chooseMainContact',
    // Check this even when another box has a problem (e.g. the name is empty), so all the
    // problems are shown at once. Skipped only if the members list itself couldn't be read.
    when: (payload) => {
      const value = payload.value as { member_ids?: unknown } | undefined;
      return Array.isArray(value?.member_ids);
    },
  });

/** What the form holds (before checking). */
export type HouseholdFormInput = z.input<typeof householdFormSchema>;
/** What the form produces after checking: ready to save. */
export type HouseholdFormValues = z.output<typeof householdFormSchema>;
