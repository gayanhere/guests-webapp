// guests-api.ts: everything the app does with the "guests" and "invitations" tables
// (FR-08, FR-10).
//
// Two layers, like events-api.ts:
//   1. Plain functions that call Supabase: fetchGuests, fetchGuest, saveGuest, deleteGuest.
//      They run AS the logged-in user, so Row Level Security only ever lets them see and change
//      that user's own guests.
//   2. React "hooks" (useGuests, useSaveGuest...) that screens use, with loading states,
//      caching and automatic reloading after a change (TanStack Query).
//
// A guest's event tags live in the "invitations" table (one row per guest + event). Reading a
// guest brings their tags along; saving a guest goes through the save_guest() database function,
// which saves the guest and their tags together, all or nothing (see the migration).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth/auth-context';
import type { GuestFormValues } from '../../lib/validation/guests';

/** One guest, with the ids of the events they are invited to. */
export interface GuestRow {
  id: string;
  owner_id: string;
  full_name: string;
  /** Standard form, e.g. +94771234567, or null when no phone was given. */
  phone_e164: string | null;
  email: string | null;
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
const GUEST_COLUMNS =
  'id, owner_id, full_name, phone_e164, email, created_at, updated_at, invitations(event_id)';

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
 * Out: the guest's id. Throws GuestNotFoundError when an edited guest no longer exists.
 */
export async function saveGuest(id: string | null, values: GuestFormValues): Promise<string> {
  // One call to the save_guest() database function: the guest and their tags are saved
  // together, or not at all.
  const { data, error } = await supabase.rpc('save_guest', {
    p_guest_id: id,
    p_full_name: values.full_name,
    p_phone_e164: values.phone,
    p_email: values.email,
    p_event_ids: values.event_ids,
  });
  if (error) {
    if (error.code === GUEST_NOT_FOUND_CODE) throw new GuestNotFoundError();
    throw error;
  }
  return data as string;
}

/** Delete a guest. The database removes their event tags with them ("on delete cascade"). */
export async function deleteGuest(id: string): Promise<void> {
  const { error } = await supabase.from('guests').delete().eq('id', id);
  if (error) throw error;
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
 * Shared step after any change: mark cached guests AND events as out of date, so screens reload
 * them. (Events too, because "My events" shows how many guests each event has.)
 */
function useReloadGuestsAfterChange() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['guests'] }),
      queryClient.invalidateQueries({ queryKey: ['events'] }),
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

/** Delete a guest (used by the confirmation dialog on the guest list). */
export function useDeleteGuest() {
  const reload = useReloadGuestsAfterChange();
  return useMutation({ mutationFn: deleteGuest, onSuccess: reload });
}
