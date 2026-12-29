// duplicate-rules.ts: the rules behind the duplicate warnings on the guest form (F3c, FR-12).
//
// Plain functions with no screen code, so unit tests (Vitest) can check every rule directly:
//   - findPhoneMatches : the guests that already have this phone number (FR-12-AC1). Numbers are
//                        compared in their standard form (+94771234567), so "077 123 4567" and
//                        "+94771234567" match. A guest with no number never matches (FR-12-AC3).
//   - findSimilarNames : guests whose name looks like the typed one, for the hint under the name
//                        box (FR-12-AC3, owner decision 2026-12-27).
//   - mergeFields, defaultPicks, mergedValues : the "Merge" and "Replace with new" choices
//                        (FR-12-AC2, owner decision 2026-12-27).
//
// Everything is worked out in the browser from the guest list it already has (owner decision
// 2026-12-27): asking the server "who has +9477...?" would put the number in a web address, and
// web addresses are kept in the server's request logs (CLAUDE.md security rule 7).

import { automaticGreeting, type Greeting } from '../../lib/greetings';
import type { GuestFormValues } from '../../lib/validation/guests';

/** The parts of a saved guest these rules look at. */
export interface ComparableGuest {
  id: string;
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  event_ids: string[];
  household_id: string | null;
  greeting: Greeting;
  greeting_is_override: boolean;
}

// ---------------------------------------------------------------------------------------
// Same phone number (FR-12-AC1, AC3)
// ---------------------------------------------------------------------------------------

/**
 * The guests who already have this phone number.
 * In:  the guest list, the number in its standard form (or null), and optionally the id of the
 *      guest being edited (they don't count as their own duplicate).
 * Out: the matching guests, in list order. Empty when the number is null (no phone, no check).
 */
export function findPhoneMatches<T extends Pick<ComparableGuest, 'id' | 'phone_e164'>>(
  guests: readonly T[],
  phone: string | null,
  excludeId?: string,
): T[] {
  if (!phone) return [];
  return guests.filter((guest) => guest.id !== excludeId && guest.phone_e164 === phone);
}

// ---------------------------------------------------------------------------------------
// Similar names (FR-12-AC3)
// ---------------------------------------------------------------------------------------

// Invisible "joiner" characters. Sinhala uses one inside joined letters (ශ්‍රී), but people
// often type the same name without it, so it is ignored when comparing.
const JOINERS = /[\u200c\u200d]/g;
// Punctuation and symbols (dots in "A. B. Perera", commas, hyphens, "&"...) count as spaces.
const PUNCTUATION = /[\p{P}\p{S}]/gu;
// Names this short (counted without spaces) must match exactly: "Nimal" and "Kamal" are two
// letters apart but clearly different people.
const MIN_LETTERS_FOR_TYPOS = 6;
// At most this many letters may differ for two names to count as similar.
const MAX_LETTERS_DIFFERENT = 2;

/**
 * A name turned into a form that can be compared: the same letters, no capitals, no joiners,
 * punctuation turned into spaces, and the words sorted, so "Perera, Nimal" and "nimal perera"
 * become the same "nimal perera".
 */
export function nameKey(name: string): string {
  return (
    name
      .normalize('NFC')
      .replace(JOINERS, '')
      .replace(PUNCTUATION, ' ')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      // Sort the words with a language-aware comparison. One fixed locale ('en') gives the same
      // order on every phone, whatever language the browser is set to. The order only has to be
      // the same each time, so both copies of a name end up with the same key.
      .sort((a, b) => a.localeCompare(b, 'en'))
      .join(' ')
  );
}

/**
 * How many single letters must be added, removed or changed to turn one text into the other
 * (the "edit distance"). Counts whole characters, so Sinhala and Tamil work too.
 * Stops early and gives back limit + 1 as soon as the answer must be bigger than "limit".
 */
export function editDistance(a: string, b: string, limit: number): number {
  const first = Array.from(a);
  const second = Array.from(b);
  // Step 1: if the lengths alone differ by more than the limit, no need to compare letters.
  if (Math.abs(first.length - second.length) > limit) return limit + 1;

  // Step 2: the classic table, one row at a time. previous[j] = the distance between the
  // first i-1 letters of "a" and the first j letters of "b".
  let previous = Array.from({ length: second.length + 1 }, (_, j) => j);
  for (let i = 1; i <= first.length; i++) {
    const current = [i];
    let smallestInRow = i;
    for (let j = 1; j <= second.length; j++) {
      const change = first[i - 1] === second[j - 1] ? 0 : 1;
      const value = Math.min(
        (previous[j] ?? 0) + 1, // remove a letter
        (current[j - 1] ?? 0) + 1, // add a letter
        (previous[j - 1] ?? 0) + change, // keep or change a letter
      );
      current.push(value);
      smallestInRow = Math.min(smallestInRow, value);
    }
    // Step 3: every later row can only be as small as this row's smallest value.
    if (smallestInRow > limit) return limit + 1;
    previous = current;
  }
  return previous[second.length] ?? 0;
}

/**
 * Do two names count as similar? (owner decision 2026-12-27)
 *   - the same words, ignoring capitals, extra spaces, dots and word order, or
 *   - at most 2 letters different, when both names have at least 6 letters.
 */
export function isSimilarName(a: string, b: string): boolean {
  const keyA = nameKey(a);
  const keyB = nameKey(b);
  // An empty name (nothing typed yet) is never similar to anything.
  if (keyA === '' || keyB === '') return false;
  if (keyA === keyB) return true;
  const lettersA = Array.from(keyA.replaceAll(' ', '')).length;
  const lettersB = Array.from(keyB.replaceAll(' ', '')).length;
  if (Math.min(lettersA, lettersB) < MIN_LETTERS_FOR_TYPOS) return false;
  return editDistance(keyA, keyB, MAX_LETTERS_DIFFERENT) <= MAX_LETTERS_DIFFERENT;
}

/**
 * The guests whose names look like the typed name (for the hint under the name box).
 * In:  the typed name, the guest list, optionally the id of the guest being edited (left out),
 *      and how many to give back at most (3 by default, so the hint stays short).
 * Out: up to "limit" guests, in list order.
 */
export function findSimilarNames<T extends Pick<ComparableGuest, 'id' | 'full_name'>>(
  typedName: string,
  guests: readonly T[],
  excludeId?: string,
  limit = 3,
): T[] {
  const found: T[] = [];
  if (nameKey(typedName) === '') return found;
  for (const guest of guests) {
    if (guest.id !== excludeId && isSimilarName(typedName, guest.full_name)) {
      found.push(guest);
      if (found.length >= limit) break;
    }
  }
  return found;
}

// ---------------------------------------------------------------------------------------
// Merge and Replace (FR-12-AC2)
// ---------------------------------------------------------------------------------------

/**
 * The four answers to "This phone number is already on your list" (FR-12-AC2), in the order
 * the pop-up shows them: keep the guest on the list, replace their details, merge, keep both.
 */
export const DUPLICATE_CHOICES = ['keepExisting', 'replace', 'merge', 'keepBoth'] as const;
export type DuplicateChoice = (typeof DUPLICATE_CHOICES)[number];

/** The details the couple can choose between when merging. (The phone number is the same.) */
export type MergeField = 'full_name' | 'email' | 'event_ids' | 'household_id' | 'greeting';

/**
 * Which value to keep for one detail: the guest already on the list ("existing"), what was
 * just typed ("typed"), or, for the events only, both together ("both").
 */
export type MergePick = 'existing' | 'typed' | 'both';

export type MergePicks = Record<MergeField, MergePick>;

/** Every detail taken from what was just typed: this is "Replace with new". */
export const REPLACE_PICKS: MergePicks = {
  full_name: 'typed',
  email: 'typed',
  event_ids: 'typed',
  household_id: 'typed',
  greeting: 'typed',
};

/** Do two lists of event ids hold the same events (in any order)? */
function sameEvents(a: readonly string[], b: readonly string[]): boolean {
  const setA = new Set(a);
  const setB = new Set(b);
  return setA.size === setB.size && [...setA].every((id) => setB.has(id));
}

/**
 * The details that differ between the guest on the list and what was typed, in the order the
 * merge screen shows them. Left out:
 *   - the household when the existing guest is a household's main contact (they can't leave
 *     it, FR-09-AC4; they stay where they are),
 *   - the greeting when neither side is an "own greeting": an automatic greeting simply follows
 *     the household chosen (FR-11-AC5), so there is nothing to choose.
 */
export function mergeFields(
  existing: ComparableGuest,
  typed: GuestFormValues,
  existingIsMainContact: boolean,
): MergeField[] {
  const fields: MergeField[] = [];
  if (existing.full_name !== typed.full_name) fields.push('full_name');
  if (existing.email !== typed.email) fields.push('email');
  if (!sameEvents(existing.event_ids, typed.event_ids)) fields.push('event_ids');
  if (!existingIsMainContact && existing.household_id !== typed.household_id) {
    fields.push('household_id');
  }
  const greetingDiffers =
    existing.greeting !== typed.greeting ||
    existing.greeting_is_override !== typed.greeting_is_override;
  const eitherIsOwn = existing.greeting_is_override || typed.greeting_is_override;
  if (greetingDiffers && eitherIsOwn) fields.push('greeting');
  return fields;
}

/**
 * The choices the merge screen starts with (owner decision 2026-12-27): the existing guest's
 * value, or the typed value where the existing guest has none; for the events, "both", so no
 * one loses an invitation. The couple can change any of them.
 */
export function defaultPicks(existing: ComparableGuest): MergePicks {
  return {
    full_name: 'existing',
    email: existing.email === null ? 'typed' : 'existing',
    event_ids: 'both',
    household_id: existing.household_id === null ? 'typed' : 'existing',
    greeting: 'existing',
  };
}

/**
 * The values to save on the EXISTING guest after "Merge" (with the couple's picks) or
 * "Replace with new" (with REPLACE_PICKS). No second guest is made.
 * In:  the guest on the list, the typed values, the picks, and whether the existing guest is a
 *      household's main contact.
 * Out: form values ready for saveGuest(existing.id, ...).
 */
export function mergedValues(
  existing: ComparableGuest,
  typed: GuestFormValues,
  picks: MergePicks,
  existingIsMainContact: boolean,
): GuestFormValues {
  // Step 1: one value per detail, from the side the couple picked.
  const fromTyped = (field: MergeField) => picks[field] === 'typed';
  let eventIds = fromTyped('event_ids') ? typed.event_ids : existing.event_ids;
  if (picks.event_ids === 'both') {
    // Both sets together, each event once (the existing ones first).
    eventIds = [...new Set([...existing.event_ids, ...typed.event_ids])];
  }

  // Step 2: a main contact stays in their household (FR-09-AC4), whatever was typed.
  const householdId =
    existingIsMainContact || !fromTyped('household_id')
      ? existing.household_id
      : typed.household_id;

  // Step 3: the greeting. An "own greeting" is kept as it is; an automatic one follows the
  // household chosen in step 2 (FR-11-AC5; the database applies the same rule when saving).
  const greetingSide = fromTyped('greeting') ? typed : existing;
  const greeting = greetingSide.greeting_is_override
    ? greetingSide.greeting
    : automaticGreeting(householdId !== null);

  return {
    full_name: fromTyped('full_name') ? typed.full_name : existing.full_name,
    // The number is the same on both sides (that is why they match); keep the saved one.
    phone: existing.phone_e164 ?? typed.phone,
    email: fromTyped('email') ? typed.email : existing.email,
    event_ids: eventIds,
    household_id: householdId,
    greeting,
    greeting_is_override: greetingSide.greeting_is_override,
  };
}
