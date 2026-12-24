// guests.ts (validation): the rules for the "add / edit guest" form (FR-08, FR-10).
//
// Written with Zod, like the event form (lib/validation/events.ts). Each error message is a
// translation key; the form shows the text in the user's language. 'validation.tooLong' takes the
// limit as {{max}} (see GUEST_LIMITS).
//
// What the form produces (ready to save):
//   full_name : the name, spaces at both ends removed (Sinhala, Tamil and English kept exactly)
//   phone     : the phone number in the standard form (+94771234567), or null when none was typed
//   email     : the email address, or null when none was typed
//   event_ids : the ids of the events the guest is invited to (the "tags", FR-10)
//
// The SAME rules are enforced again by the database (check constraints in
// supabase/migrations/..._create_guests.sql), so skipping the form can't get around them
// (architecture AD-10). If you change a limit here, change it there too.

import { z } from 'zod';
import { normalisePhone } from '../phone';

/** Maximum number of characters per text field. Must match the database checks. */
export const GUEST_LIMITS = {
  // FR-08-AC7: names up to 100 characters are accepted, longer ones refused.
  full_name: 100,
  // The longest email address the email standard allows.
  email: 254,
} as const;

/** Turn an empty box into "nothing" (null), so the database stores "not given", not "". */
const emptyToNull = (value: string): string | null => (value === '' ? null : value);

// ---------------------------------------------------------------------------------------
// Field rules
// ---------------------------------------------------------------------------------------

/** The guest's name: required, 1 to 100 characters after removing spaces at both ends. */
const fullName = z
  .string()
  .trim()
  .min(1, { error: 'validation.required' })
  .max(GUEST_LIMITS.full_name, { error: 'validation.tooLong' });

/**
 * The phone number (optional). The typed text is read by normalisePhone (lib/phone.ts):
 *   nothing typed      → null
 *   an accepted number → its standard form, e.g. "+94771234567" (FR-08-AC3)
 *   anything else      → "Enter a Sri Lankan mobile number..." and nothing is saved (FR-08-AC4)
 */
const phone = z.string().transform((typed, context) => {
  const result = normalisePhone(typed);
  if (result.kind === 'invalid') {
    context.addIssue({ code: 'custom', message: 'guests.errors.phoneInvalid' });
    // z.NEVER: "this value is not usable"; the form shows the message instead of saving.
    return z.NEVER;
  }
  return result.kind === 'ok' ? result.e164 : null;
});

/**
 * The email address (optional): spaces removed, at most 254 characters, and shaped like
 * name@example.com (FR-08-AC5). Nothing typed → null.
 */
const email = z
  .string()
  .trim()
  .max(GUEST_LIMITS.email, { error: 'validation.tooLong' })
  .refine((value) => value === '' || z.email().safeParse(value).success, {
    error: 'validation.emailInvalid',
  })
  .transform(emptyToNull);

/**
 * The events the guest is invited to (FR-10): a list of event ids.
 * The form's tick boxes don't always give a list: with NO boxes ticked the form library gives
 * `false`, and with only ONE box on the page it gives just that box's value. Step 1 turns all of
 * these into a list; step 2 checks every item is an event id; step 3 removes repeats.
 */
const eventIds = z
  .preprocess(
    (ticked) => {
      if (Array.isArray(ticked)) return ticked;
      if (typeof ticked === 'string') return [ticked];
      return [];
    },
    z.array(z.uuid({ error: 'validation.chooseOne' })),
  )
  .transform((ids) => [...new Set(ids)]);

// ---------------------------------------------------------------------------------------
// The whole form
// ---------------------------------------------------------------------------------------

/**
 * Add / edit guest form.
 * In:  the raw values from the form boxes.
 * Out: values ready to save (see the top of this file).
 * Required (FR-08-AC1): only the name.
 */
export const guestFormSchema = z.object({
  full_name: fullName,
  phone,
  email,
  event_ids: eventIds,
});

/** What the form boxes hold (before checking). */
export type GuestFormInput = z.input<typeof guestFormSchema>;
/** What the form produces after checking: ready to save. */
export type GuestFormValues = z.output<typeof guestFormSchema>;

/** The saved guest fields the edit form needs. */
interface SavedGuestFields {
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  /** The ids of the events the guest is invited to. */
  event_ids: string[];
}

/**
 * Turn a saved guest into starting values for the edit form (FR-08-AC6).
 * In: the guest from the database. Out: text for each box ("not given" becomes an empty box).
 */
export function guestToFormInput(guest: SavedGuestFields): GuestFormInput {
  return {
    full_name: guest.full_name,
    phone: guest.phone_e164 ?? '',
    email: guest.email ?? '',
    event_ids: guest.event_ids,
  };
}
