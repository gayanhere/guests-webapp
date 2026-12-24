// events-api.ts: everything the app does with the "events" table (FR-05, FR-06, FR-07).
//
// Two layers:
//   1. Plain functions that call Supabase: fetchEvents, fetchEvent, createEvent, updateEvent,
//      deleteEvent. They run AS the logged-in user, so the database's Row Level Security only
//      ever lets them see and change that user's own events.
//   2. React "hooks" (useEvents, useCreateEvent...) that screens use. They add loading states,
//      caching and automatic reloading after a change (TanStack Query, see lib/query-client.ts).
//
// Selenium/Java comparison: layer 1 is like a small DAO/repository class; layer 2 is glue for
// the screens.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth/auth-context';
import type { EventFormValues, EventLanguage, EventType } from '../../lib/validation/events';

/** One event, exactly as the database returns it. */
export interface EventRow {
  id: string;
  owner_id: string;
  type: EventType;
  title: string;
  couple_names: string | null;
  /** YYYY-MM-DD (Sri Lankan date). */
  event_date: string;
  /** HH:MM:SS (Sri Lankan time), or null when not given. */
  start_time: string | null;
  venue_name: string;
  venue_address: string | null;
  map_url: string | null;
  /** YYYY-MM-DD, or null when not given. */
  rsvp_deadline: string | null;
  language: EventLanguage;
  created_at: string;
  updated_at: string;
}

/**
 * One event in the "My events" list: the event plus how many guests are invited to it
 * (shown in the "Delete this event?" dialog, FR-07-AC1).
 */
export interface EventListItem extends EventRow {
  invited_count: number;
}

/** Thrown when an event can't be found (wrong id, already deleted, or another user's event). */
export class EventNotFoundError extends Error {
  constructor() {
    super('Event not found');
    this.name = 'EventNotFoundError';
  }
}

// Event ids are UUIDs (e.g. 3f2b8c1e-...). Anything else in the address can't be an event,
// so we don't even ask the database (it would answer with an error instead of "not found").
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------------------------------------------------------------------------------------
// Layer 1: plain calls to Supabase
// ---------------------------------------------------------------------------------------

/**
 * All of the logged-in user's events, soonest first, each with its number of invited guests.
 * Out: a list of events (empty when there are none). Throws if the database can't be reached.
 */
export async function fetchEvents(): Promise<EventListItem[]> {
  // No "owner_id = me" filter is needed: Row Level Security already hides other users' events.
  // "invitations(count)" asks the database to count each event's invitations in the same
  // request (RLS applies there too, so only the user's own invitations are counted).
  const { data, error } = await supabase
    .from('events')
    .select('*, invitations(count)')
    // Sort: by date, then by start time (events without a time first), then oldest-created first.
    .order('event_date', { ascending: true })
    .order('start_time', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true });
  if (error) throw error;
  // The count arrives as invitations: [{ count: 3 }]; turn it into a plain number.
  const rows = data as (EventRow & { invitations: { count: number }[] })[];
  return rows.map(({ invitations, ...event }) => ({
    ...event,
    invited_count: invitations[0]?.count ?? 0,
  }));
}

/**
 * One event by its id.
 * Out: the event, or null when it doesn't exist or belongs to someone else (RLS hides it, so
 * the two cases look the same: nobody can tell whether another user's event exists).
 */
export async function fetchEvent(id: string): Promise<EventRow | null> {
  if (!UUID_PATTERN.test(id)) return null;
  const { data, error } = await supabase.from('events').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return data as EventRow | null;
}

/**
 * Save a new event.
 * In: checked form values (see lib/validation/events.ts). owner_id is NOT sent: the database
 * fills it in from the login. Out: the saved event.
 */
export async function createEvent(values: EventFormValues): Promise<EventRow> {
  const { data, error } = await supabase.from('events').insert(values).select('*').single();
  if (error) throw error;
  return data as EventRow;
}

/**
 * Save changes to an existing event.
 * In: the event id and the checked form values. Out: the updated event.
 * Throws EventNotFoundError when nothing was changed (deleted meanwhile, or not the user's).
 */
export async function updateEvent(id: string, values: EventFormValues): Promise<EventRow> {
  const { data, error } = await supabase
    .from('events')
    .update(values)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new EventNotFoundError();
  return data as EventRow;
}

/**
 * Delete an event. The database deletes its invitations with it ("on delete cascade"); the
 * guests themselves stay in the list without this event (FR-07-AC2). Later features' RSVPs,
 * cards and send history will go the same way.
 */
export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('events').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------------------------------
// Layer 2: hooks for screens
// ---------------------------------------------------------------------------------------

// Cache labels ("query keys"). They include the user's id, so one user's cached events can
// never be shown to another user, even for a moment.
const eventKeys = {
  all: (userId: string | undefined) => ['events', userId] as const,
  one: (userId: string | undefined, id: string) => ['events', userId, id] as const,
};

/** The logged-in user's events, with loading / error states. */
export function useEvents() {
  const { user } = useAuth();
  return useQuery({
    queryKey: eventKeys.all(user?.id),
    queryFn: fetchEvents,
    // Only load when someone is logged in.
    enabled: Boolean(user),
  });
}

/** One event by id (null = not found), with loading / error states. */
export function useEvent(id: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: eventKeys.one(user?.id, id),
    queryFn: () => fetchEvent(id),
    enabled: Boolean(user),
  });
}

/**
 * Shared step after any change: mark every cached event list and event as out of date, so
 * screens reload them from the database. The guest list is marked too, because each guest
 * shows the events they are invited to (deleting an event removes it from its guests).
 */
function useReloadEventsAfterChange() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['events'] }),
      queryClient.invalidateQueries({ queryKey: ['guests'] }),
    ]);
}

/** Create an event (used by the "Create event" form). */
export function useCreateEvent() {
  const reload = useReloadEventsAfterChange();
  return useMutation({ mutationFn: createEvent, onSuccess: reload });
}

/** Save changes to one event (used by the "Edit event" form). */
export function useUpdateEvent(id: string) {
  const reload = useReloadEventsAfterChange();
  return useMutation({
    mutationFn: (values: EventFormValues) => updateEvent(id, values),
    onSuccess: reload,
  });
}

/** Delete an event (used by the confirmation dialog on "My events"). */
export function useDeleteEvent() {
  const reload = useReloadEventsAfterChange();
  return useMutation({ mutationFn: deleteEvent, onSuccess: reload });
}
