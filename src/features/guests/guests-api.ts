// guests-api.ts: everything the app does with the "guests" and "invitations" tables
// (FR-08, FR-09, FR-10, FR-11, FR-12, and the F4 import).
//
// Two layers, like events-api.ts:
//   1. Plain functions that call Supabase: fetchGuests, fetchGuest, saveGuest, deleteGuest,
//      changeGuests (one change to many guests at once) and importGuests (a whole import).
//      They run AS the logged-in user, so Row Level Security only ever lets them see and change
//      that user's own guests.
//   2. React "hooks" (useGuests, useSaveGuest...) that screens use, with loading states,
//      caching and automatic reloading after a change (TanStack Query).
//
// A guest's event tags live in the "invitations" table (one row per guest + event). Reading a
// guest brings their tags along; saving a guest goes through the save_guest() database function,
// which saves the guest, their household, greeting and tags together, all or nothing (see the
// migrations ..._create_guests.sql and ..._households_and_greetings.sql).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth/auth-context';
import type { GuestFormValues } from '../../lib/validation/guests';
import type { Greeting } from '../../lib/greetings';
import { isMainContactRuleError } from '../households/household-rules';
import { MainContactRuleError } from '../households/households-api';

/** One guest, with the ids of the events they are invited to. */
export interface GuestRow {
  id: string;
  owner_id: string;
  full_name: string;
  /** Standard form, e.g. +94771234567, or null when no phone was given. */
  phone_e164: string | null;
  email: string | null;
  /** The household the guest belongs to, or null for none (FR-09). */
  household_id: string | null;
  /** How the guest is addressed: 'you', 'both' or 'family' (FR-11). */
  greeting: Greeting;
  /** true when the couple chose this greeting on the guest's own form (FR-11-AC3). */
  greeting_is_override: boolean;
  created_at: string;
  updated_at: string;
  /** The events this guest is invited to (their "tags", FR-10). */
  event_ids: string[];
}

/** Thrown when a guest can't be found (wrong id, deleted meanwhile, or another user's guest). */
export class GuestNotFoundError extends Error {
  constructor() {
    super('Guest not found');
    this.name = 'GuestNotFoundError';
  }
}

// The columns to read, plus each guest's invitations (only the event id is needed).
// (One piece of text on purpose: Supabase works out the row's type from it.)
const GUEST_COLUMNS =
  'id, owner_id, full_name, phone_e164, email, household_id, greeting, greeting_is_override, created_at, updated_at, invitations(event_id)';

// The shape the database sends back for GUEST_COLUMNS.
type GuestFromDatabase = Omit<GuestRow, 'event_ids'> & { invitations: { event_id: string }[] };

/** Turn the database's shape into GuestRow (a plain list of event ids). */
function toGuestRow({ invitations, ...guest }: GuestFromDatabase): GuestRow {
  return { ...guest, event_ids: invitations.map((invitation) => invitation.event_id) };
}

// Guest ids are UUIDs. Anything else in the address can't be a guest, so we don't even ask.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The database sends at most 1,000 rows per request (Supabase's "max rows" setting), but a
// couple may have 2,000 guests (NFR-09). So the list is read in batches ("pages") of this size.
const PAGE_SIZE = 1000;

// save_guest's error code for "that guest is not one of yours / no longer exists".
const GUEST_NOT_FOUND_CODE = 'P0002';

// ---------------------------------------------------------------------------------------
// Layer 1: plain calls to Supabase
// ---------------------------------------------------------------------------------------

/**
 * All of the logged-in user's guests, with their event tags.
 * Out: every guest (in the order they were added; the screen sorts them by name).
 * Throws if the database can't be reached.
 *
 * How the batches work:
 *   Step 1: ask for guests 0-999, and ask the database how many there are in total.
 *   Step 2: keep asking for the next batch (1000-1999, ...) until we have them all.
 * The order (when added, then id) never changes between batches, so no guest is skipped or
 * read twice. Using the total, not "a batch came back short", also works if a server sends
 * smaller batches than we asked for.
 */
export async function fetchGuests(): Promise<GuestRow[]> {
  const guests: GuestRow[] = [];
  for (;;) {
    const from = guests.length;
    const { data, error, count } = await supabase
      .from('guests')
      .select(GUEST_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const batch = data as GuestFromDatabase[];
    guests.push(...batch.map(toGuestRow));
    // Stop when we have them all, or when a batch is empty (nothing more to read).
    if (batch.length === 0 || guests.length >= (count ?? 0)) return guests;
  }
}

/**
 * One guest by id, with their event tags.
 * Out: the guest, or null when it doesn't exist or belongs to someone else (RLS hides it, so
 * the two cases look the same).
 */
export async function fetchGuest(id: string): Promise<GuestRow | null> {
  if (!UUID_PATTERN.test(id)) return null;
  const { data, error } = await supabase
    .from('guests')
    .select(GUEST_COLUMNS)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? toGuestRow(data as GuestFromDatabase) : null;
}

/**
 * Add a guest (id = null) or save changes to one, together with the events they are invited to.
 * In: the guest's id or null, and the checked form values (lib/validation/guests.ts).
 * Out: the guest's id. Throws GuestNotFoundError when an edited guest no longer exists, and
 * MainContactRuleError when the change would take a household's main contact out of it (FR-09-AC4;
 * the form prevents this, so it only happens after a change on another phone meanwhile).
 */
export async function saveGuest(id: string | null, values: GuestFormValues): Promise<string> {
  // One call to the save_guest() database function: the guest, their household, greeting and
  // tags are saved together, or not at all.
  const { data, error } = await supabase.rpc('save_guest', {
    p_guest_id: id,
    p_full_name: values.full_name,
    p_phone_e164: values.phone,
    p_email: values.email,
    p_event_ids: values.event_ids,
    p_household_id: values.household_id,
    p_greeting: values.greeting,
    p_greeting_is_override: values.greeting_is_override,
  });
  if (error) {
    if (error.code === GUEST_NOT_FOUND_CODE) throw new GuestNotFoundError();
    if (isMainContactRuleError(error)) throw new MainContactRuleError();
    throw error;
  }
  return data as string;
}

/**
 * Delete a guest. The database removes their event tags with them ("on delete cascade"), and
 * their household too if they were its only member.
 * Throws MainContactRuleError when the guest is the main contact of a household with other
 * members (owner decision 2026-12-24; the list's dialog says so first, so this only happens after
 * a change on another phone meanwhile).
 */
export async function deleteGuest(id: string): Promise<void> {
  const { error } = await supabase.from('guests').delete().eq('id', id);
  if (error) {
    if (isMainContactRuleError(error)) throw new MainContactRuleError();
    throw error;
  }
}

/**
 * One change to apply to many guests at once (the guest list's "Select" mode):
 *   invite   : invite them all to one event (FR-10-AC2)
 *   uninvite : remove them all from one event (FR-10-AC2)
 *   greeting : give them all one greeting (FR-11-AC1)
 */
export type BulkGuestChange =
  | { kind: 'invite'; eventId: string }
  | { kind: 'uninvite'; eventId: string }
  | { kind: 'greeting'; greeting: Greeting };

/**
 * Apply one change to many guests, in ONE database call (all of them, or none if it fails).
 * In:  the guests' ids and the change.
 * Out: how many guests the database actually changed (e.g. a guest already invited to the event
 *      isn't counted again).
 *
 * Security: the three database functions run AS the logged-in user, so Row Level Security
 * quietly skips any id that isn't one of this user's guests, and an event that isn't theirs is
 * refused (see the migration ..._households_and_greetings.sql and tests/access/).
 */
export async function changeGuests(guestIds: string[], change: BulkGuestChange): Promise<number> {
  // Step 1: pick the database function and its inputs for this kind of change.
  const call =
    change.kind === 'greeting'
      ? supabase.rpc('set_guests_greeting', {
          p_guest_ids: guestIds,
          p_greeting: change.greeting,
        })
      : supabase.rpc(change.kind === 'invite' ? 'invite_guests' : 'uninvite_guests', {
          p_guest_ids: guestIds,
          p_event_id: change.eventId,
        });

  // Step 2: run it. The reason of a failure is not logged (it could contain guest details).
  const { data, error } = await call;
  if (error) throw error;
  return data as number;
}

/** One whole import, as the preview worked it out (features/import/import-rules.ts). */
export interface GuestImport {
  /**
   * New guests to add: name, phone in the standard form (or null), email (or null), and from a
   * file (F4b) the household name to join or make (or null) and the row's own events.
   */
  toAdd: {
    full_name: string;
    phone_e164: string | null;
    email: string | null;
    household_name: string | null;
    event_ids: string[];
  }[];
  /** Merges into guests already on the list: the guest, the imported email (or null), its events. */
  toMerge: { guest_id: string; email: string | null; event_ids: string[] }[];
  /** The events every imported guest (new and merged) is invited to (AC-IMP-4). */
  eventIds: string[];
  /** The greeting for every NEW guest (AC-IMP-4). */
  greeting: Greeting;
}

/**
 * Save a whole import in ONE database call: all of it, or nothing (AC-IMP-2, NFR-13).
 * In:  the import (see GuestImport).
 * Out: how many guests were added and how many merges were made (for the summary, AC-IMP-3).
 * Throws GuestNotFoundError when a merge names a guest deleted since the preview was made.
 *
 * Security: import_guests() runs AS the logged-in user, so Row Level Security only lets it
 * merge into this user's own guests, and an event that isn't theirs is refused (see the migration
 * ..._import_guests.sql and tests/access/).
 */
export async function importGuests(
  guestImport: GuestImport,
): Promise<{ added: number; merged: number }> {
  const { data, error } = await supabase.rpc('import_guests', {
    p_new_guests: guestImport.toAdd,
    p_merges: guestImport.toMerge,
    p_event_ids: guestImport.eventIds,
    p_greeting: guestImport.greeting,
  });
  // The reason of a failure is not logged (it could contain guest details, security rule 7).
  if (error) {
    if (error.code === GUEST_NOT_FOUND_CODE) throw new GuestNotFoundError();
    throw error;
  }
  return data as { added: number; merged: number };
}

// ---------------------------------------------------------------------------------------
// Layer 2: hooks for screens
// ---------------------------------------------------------------------------------------

// Cache labels ("query keys"). They include the user's id, so one user's cached guests can
// never be shown to another user, even for a moment.
const guestKeys = {
  all: (userId: string | undefined) => ['guests', userId] as const,
  one: (userId: string | undefined, id: string) => ['guests', userId, id] as const,
};

/** The logged-in user's guests, with loading / error states. */
export function useGuests() {
  const { user } = useAuth();
  return useQuery({
    queryKey: guestKeys.all(user?.id),
    queryFn: fetchGuests,
    enabled: Boolean(user),
  });
}

/**
 * A function that reads the guest list fresh from the database (not from the cache) and gives
 * it back. Used when Save is pressed on the guest form, so the duplicate check (FR-12) also sees
 * guests added a moment ago on another phone. The fresh list also replaces the cached one.
 */
export function useFetchLatestGuests() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return () =>
    queryClient.fetchQuery({
      queryKey: guestKeys.all(user?.id),
      queryFn: fetchGuests,
      // 0 = "whatever is cached is already out of date": always ask the database.
      staleTime: 0,
    });
}

/** One guest by id (null = not found), with loading / error states. */
export function useGuest(id: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: guestKeys.one(user?.id, id),
    queryFn: () => fetchGuest(id),
    enabled: Boolean(user),
  });
}

/**
 * Shared step after any change: mark cached guests, events AND households as out of date, so
 * screens reload them. (Events too, because "My events" shows how many guests each event has;
 * households too, because a household disappears with its last member.)
 */
function useReloadGuestsAfterChange() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['guests'] }),
      queryClient.invalidateQueries({ queryKey: ['events'] }),
      queryClient.invalidateQueries({ queryKey: ['households'] }),
    ]);
}

/** Add a guest (used by the "Add a guest" form). */
export function useAddGuest() {
  const reload = useReloadGuestsAfterChange();
  return useMutation({
    mutationFn: (values: GuestFormValues) => saveGuest(null, values),
    onSuccess: reload,
  });
}

/** Save changes to one guest (used by the "Edit guest" form). */
export function useUpdateGuest(id: string) {
  const reload = useReloadGuestsAfterChange();
  return useMutation({
    mutationFn: (values: GuestFormValues) => saveGuest(id, values),
    onSuccess: reload,
  });
}

/**
 * Save new values onto a guest chosen at the time of saving (not known when the screen opens):
 * used by "Replace with new" and "Merge" when the number typed is already on the list (FR-12-AC2).
 */
export function useSaveOntoGuest() {
  const reload = useReloadGuestsAfterChange();
  return useMutation({
    mutationFn: ({ id, values }: { id: string; values: GuestFormValues }) => saveGuest(id, values),
    onSuccess: reload,
  });
}

/** Delete a guest (used by the confirmation dialog on the guest list). */
export function useDeleteGuest() {
  const reload = useReloadGuestsAfterChange();
  return useMutation({ mutationFn: deleteGuest, onSuccess: reload });
}

/** Change many guests at once (used by the guest list's "Select" mode). */
export function useChangeGuests() {
  const reload = useReloadGuestsAfterChange();
  return useMutation({
    mutationFn: ({ guestIds, change }: { guestIds: string[]; change: BulkGuestChange }) =>
      changeGuests(guestIds, change),
    onSuccess: reload,
  });
}

/** Save a whole import (used by the "Import guests" preview, F4). */
export function useImportGuests() {
  const reload = useReloadGuestsAfterChange();
  return useMutation({ mutationFn: importGuests, onSuccess: reload });
}
