// phone.ts: turn a phone number typed by a couple into ONE standard form, or say it's invalid
// (FR-08-AC3, FR-08-AC4).
//
// Why one standard form: "077 123 4567", "0771234567" and "+94771234567" are the same phone.
// Stored the same way, duplicates can be found (FR-12) and WhatsApp links work (FR-25).
// The standard form is "E.164": a plus sign, the country code, then the number, no spaces
// (e.g. +94771234567).
//
// Which numbers are accepted (owner decision 2026-12-22):
//   - Sri Lankan MOBILE numbers only (07X...). Landlines (011..., 081...) can't receive WhatsApp,
//     the main way invitations are sent, so they are refused with a clear message.
//     Accepted ways of writing one:
//        0771234567   077 123 4567   077-123-4567   (the usual way)
//        771234567                                  (Excel drops the leading 0 from numbers)
//        94771234567  +94771234567   0094771234567  (with the country code)
//   - Overseas numbers (relatives abroad) must start with "+" (or "00") and the country code,
//     e.g. +61 491 570 006. They are checked with libphonenumber-js, a library that knows the
//     correct length of numbers in every country, and kept as typed (spaces removed).
//
// The database repeats the shape check (supabase/migrations/..._create_guests.sql), so a number
// that skipped this file can't be saved in another form.

import { parsePhoneNumberFromString } from 'libphonenumber-js';

/** The result of reading a phone number. */
export type PhoneResult =
  /** Nothing was typed: the guest simply has no phone number (allowed, FR-08-AC1). */
  | { kind: 'empty' }
  /** A valid number, in the standard form, e.g. "+94771234567". */
  | { kind: 'ok'; e164: string }
  /** Something was typed, but it is not a number we accept (FR-08-AC4). */
  | { kind: 'invalid' };

// Sri Lanka's country code.
const SRI_LANKA = '94';

// A Sri Lankan mobile number without its leading 0 or country code: "7" then 8 more digits.
const SL_MOBILE = String.raw`7\d{8}`;

// The accepted ways of writing a Sri Lankan mobile number (after spaces etc. are removed).
// Each one captures the 9-digit part (771234567).
const SL_MOBILE_FORMS = [
  new RegExp(`^0(${SL_MOBILE})$`), // 0771234567
  new RegExp(`^(${SL_MOBILE})$`), // 771234567 (leading 0 lost, e.g. by Excel)
  new RegExp(`^\\+?${SRI_LANKA}(${SL_MOBILE})$`), // 94771234567 or +94771234567
];

/**
 * Read a typed phone number.
 * In:  the text from the phone box, e.g. "077 123 4567".
 * Out: { kind: 'empty' } when nothing was typed,
 *      { kind: 'ok', e164: '+94771234567' } for an accepted number,
 *      { kind: 'invalid' } for anything else (letters, wrong length, landlines...).
 */
export function normalisePhone(typed: string): PhoneResult {
  // Step 1: remove the characters people use to make numbers readable: spaces (including the
  // "non-breaking" space phones sometimes paste), hyphens, dots and brackets.
  let number = typed.replace(/[\s\-.()]/g, '');

  // Step 2: nothing left → the guest has no phone number. That's allowed.
  if (number === '') return { kind: 'empty' };

  // Step 3: "00" at the start means the same as "+" (the international prefix dialled from
  // Sri Lanka), so 0094771234567 becomes +94771234567.
  if (number.startsWith('00')) number = `+${number.slice(2)}`;

  // Step 4: what's left must be digits only, with at most one "+" at the very start.
  // Letters or other symbols → invalid (FR-08-AC4).
  if (!/^\+?\d+$/.test(number)) return { kind: 'invalid' };

  // Step 5: a Sri Lankan mobile number in any of the accepted forms → +94 and the 9 digits.
  for (const form of SL_MOBILE_FORMS) {
    const match = form.exec(number);
    if (match) return { kind: 'ok', e164: `+${SRI_LANKA}${match[1]}` };
  }

  // Step 6: any other number with Sri Lanka's country code is a landline or has the wrong
  // length: refused (owner decision: Sri Lankan numbers must be mobiles).
  if (number.startsWith(`+${SRI_LANKA}`)) return { kind: 'invalid' };

  // Step 7: an overseas number must start with "+". The library reads it and checks that the
  // length and the first digits are right for that country; a valid one gives the standard form.
  // ("?." = if the library couldn't read it at all, it's simply not valid.)
  const overseas = number.startsWith('+') ? parsePhoneNumberFromString(number) : undefined;
  if (overseas?.isValid()) return { kind: 'ok', e164: overseas.number };

  // Step 8: anything else (e.g. a landline "0112345678", or "12345") is refused.
  return { kind: 'invalid' };
}
