// data/guests.ts: made-up guest data for tests (synthetic only, test strategy section 7).
//
// guestRow() gives a complete, valid guest as the database expects it (phone already in the
// standard form). Tests change only the field they are about, e.g. guestRow({ email: null }).
// Every name gets a short random ending, so tests running at the same time never mix up guests.
//
// saveGuestArgs() gives the inputs of the save_guest() database function (the app's way of
// saving a guest, their household, greeting and events in one step).
//
// saveHouseholdArgs() gives the inputs of save_household() (create or change a household).
//
// The phone numbers look real but are only ever stored: automated tests never open WhatsApp
// (CLAUDE.md WhatsApp safety rule).

import { uniqueTag } from './events';

/** A guest row as sent to the database API (column names). */
export type GuestRowData = {
  full_name: string;
  phone_e164: string | null;
  email: string | null;
};

/** A complete, valid guest. Pass changes to override any field. */
export function guestRow(changes: Partial<GuestRowData> = {}): GuestRowData {
  const tag = uniqueTag();
  return {
    full_name: `Sunil Perera ${tag}`,
    phone_e164: '+94771234567',
    email: `sunil-${tag}@example.test`,
    ...changes,
  };
}

/** The three greeting choices (FR-11), as the database stores them. */
export type Greeting = 'you' | 'both' | 'family';

/** The inputs of save_guest() (see supabase/migrations/..._households_and_greetings.sql). */
export type SaveGuestArgs = {
  p_guest_id: string | null;
  p_full_name: string;
  p_phone_e164: string | null;
  p_email: string | null;
  p_event_ids: string[];
  p_household_id: string | null;
  p_greeting: Greeting;
  p_greeting_is_override: boolean;
};

/**
 * Inputs for save_guest(): a NEW guest (p_guest_id null) invited to no events, in no household,
 * with the default greeting "you" (not chosen by the couple), unless changed.
 * Example: saveGuestArgs({ p_event_ids: [weddingId] }).
 */
export function saveGuestArgs(changes: Partial<SaveGuestArgs> = {}): SaveGuestArgs {
  const row = guestRow();
  return {
    p_guest_id: null,
    p_full_name: row.full_name,
    p_phone_e164: row.phone_e164,
    p_email: row.email,
    p_event_ids: [],
    p_household_id: null,
    p_greeting: 'you',
    p_greeting_is_override: false,
    ...changes,
  };
}

/** The inputs of save_household() (see supabase/migrations/..._households_and_greetings.sql). */
export type SaveHouseholdArgs = {
  p_household_id: string | null;
  p_name: string;
  p_member_ids: string[];
  p_main_contact_id: string | null;
};

/**
 * Inputs for save_household(): a NEW household with a unique made-up name, unless changed.
 * In: its members (the first one is the main contact unless p_main_contact_id is given).
 * Example: saveHouseholdArgs([sunil.id, kamala.id]).
 */
export function saveHouseholdArgs(
  memberIds: string[],
  changes: Partial<SaveHouseholdArgs> = {},
): SaveHouseholdArgs {
  return {
    p_household_id: null,
    p_name: `Perera family ${uniqueTag()}`,
    p_member_ids: memberIds,
    p_main_contact_id: memberIds[0] ?? null,
    ...changes,
  };
}

/**
 * Sinhala and Tamil names from the requirement (FR-08-AC2), plus a Sinhala name with
 * "joined letters" (ශ්‍රී) that use an invisible zero-width joiner: a good test that text is
 * kept exactly.
 */
export const GUEST_NAMES = {
  sinhala: 'සුනිල් පෙරේරා',
  sinhalaJoined: 'ශ්‍රී ප්‍රියන්ත ජයසිංහ',
  tamil: 'சுரேஷ் குமார்',
};

/** Household names in Sinhala ("Perera family") and Tamil ("Kumar family"), for FR-09 tests. */
export const HOUSEHOLD_NAMES = {
  sinhala: 'පෙරේරා පවුල',
  tamil: 'குமார் குடும்பம்',
};
