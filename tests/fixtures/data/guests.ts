// data/guests.ts: made-up guest data for tests (synthetic only, test strategy section 7).
//
// guestRow() gives a complete, valid guest as the database expects it (phone already in the
// standard form). Tests change only the field they are about, e.g. guestRow({ email: null }).
// Every name gets a short random ending, so tests running at the same time never mix up guests.
//
// saveGuestArgs() gives the inputs of the save_guest() database function (the app's way of
// saving a guest and their events in one step).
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

/** The inputs of save_guest() (see supabase/migrations/..._create_guests.sql). */
export type SaveGuestArgs = {
  p_guest_id: string | null;
  p_full_name: string;
  p_phone_e164: string | null;
  p_email: string | null;
  p_event_ids: string[];
};

/**
 * Inputs for save_guest(): a NEW guest (p_guest_id null) invited to no events, unless changed.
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
