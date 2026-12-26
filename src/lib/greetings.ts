// greetings.ts: the three ways a guest can be addressed on their card and message (FR-11).
//
//   'you'    : one person                 ("You")
//   'both'   : a couple                   ("Both of you")
//   'family' : a household / whole family ("Whole family")
//   (English labels, owner decision 2026-12-24; the screens show them in the user's language.)
//
// The database stores the same three words (guests.greeting) and applies the same automatic rule
// itself (trigger guest_greeting_follows_household in supabase/migrations/..._households_and_
// greetings.sql). This file lets the screens show that rule BEFORE saving, e.g. a new guest picked
// into a household shows "Whole family" straight away. Keep the two in step.

/** The greeting choices, in the order the screens list them. */
export const GREETINGS = ['you', 'both', 'family'] as const;

/** One greeting choice. */
export type Greeting = (typeof GREETINGS)[number];

/**
 * The automatic greeting (FR-11-AC5): what a guest gets when the couple has NOT chosen one
 * themselves.
 * In:  whether the guest is in a household.
 * Out: 'family' for a household member, otherwise 'you'.
 */
export function automaticGreeting(inHousehold: boolean): Greeting {
  return inHousehold ? 'family' : 'you';
}

/**
 * The greeting a guest will have after joining or leaving a household (owner decision
 * 2026-12-24), exactly as the database does it:
 *   - a guest with their OWN greeting (chosen on their own form) keeps it;
 *   - otherwise joining gives 'family' and leaving gives 'you'.
 * In:  the guest's current greeting, whether it is their own, and whether they will be in a
 *      household afterwards.
 * Out: the greeting after the change.
 */
export function greetingAfterHouseholdChange(
  current: Greeting,
  isOwnGreeting: boolean,
  inHouseholdAfter: boolean,
): Greeting {
  return isOwnGreeting ? current : automaticGreeting(inHouseholdAfter);
}
