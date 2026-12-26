// households-api.ts: everything the app does with the "households" table (FR-09).
//
// Two layers, like guests-api.ts:
//   1. Plain functions that call Supabase: fetchHouseholds, saveHousehold, deleteHousehold.
//      They run AS the logged-in user, so Row Level Security only ever lets them see and change
//      that user's own households.
//   2. React "hooks" (useHouseholds, useSaveHousehold, useDeleteHousehold) that screens use,
//      with loading states, caching and automatic reloading after a change (TanStack Query).
//
// A household's MEMBERS are not stored here: each guest has a household_id (guests-api.ts reads
// it). Saving a household goes through the save_household() database function, which saves the
// name, the members and the main contact together, all or nothing (see the migration
// ..._households_and_greetings.sql).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth/auth-context';
import type { HouseholdFormValues } from '../../lib/validation/households';
import { isMainContactRuleError } from './household-rules';

/** One household: its name and its main contact (one of its members). */
export interface HouseholdRow {
  id: string;
  name: string;
  /** The member who will get the household's card and RSVP link (FR-09-AC2, in F6). */
  main_contact_guest_id: string;
}

/** Thrown when a household can't be found (wrong id, deleted meanwhile, or another user's). */
export class HouseholdNotFoundError extends Error {
  constructor() {
    super('Household not found');
    this.name = 'HouseholdNotFoundError';
  }
}

/**
 * Thrown when the save would take the main contact of ANOTHER household out of it while that
 * household keeps other members (the form checks this first; this is for changes made on another
 * phone meanwhile).
 */
export class MainContactRuleError extends Error {
  constructor() {
    super('A main contact would leave their household');
    this.name = 'MainContactRuleError';
  }
}

// The columns to read. (One piece of text on purpose: Supabase works out the row's type from it.)
const HOUSEHOLD_COLUMNS = 'id, name, main_contact_guest_id';

// Like the guest list, households are read in batches of this size (Supabase sends at most
// 1,000 rows per request).
const PAGE_SIZE = 1000;

// save_household()'s error code for "that household is not one of yours / no longer exists".
const HOUSEHOLD_NOT_FOUND_CODE = 'P0002';

// ---------------------------------------------------------------------------------------
// Layer 1: plain calls to Supabase
// ---------------------------------------------------------------------------------------

/**
 * All of the logged-in user's households.
 * Out: every household (in a fixed order; the screens sort them by name in the current language).
 * Throws if the database can't be reached.
 * Batches work like fetchGuests() in guests-api.ts: keep reading until we have the total.
 */
export async function fetchHouseholds(): Promise<HouseholdRow[]> {
  const households: HouseholdRow[] = [];
  for (;;) {
    const from = households.length;
    const { data, error, count } = await supabase
      .from('households')
      .select(HOUSEHOLD_COLUMNS, { count: 'exact' })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const batch = data as HouseholdRow[];
    households.push(...batch);
    if (batch.length === 0 || households.length >= (count ?? 0)) return households;
  }
}

/**
 * Make a household (id = null) or save changes to one, with its members and main contact, in ONE
 * database call (all of it, or nothing).
 * In:  the household's id or null, and the checked form values (lib/validation/households.ts).
 * Out: the household's id.
 * Throws HouseholdNotFoundError when an edited household no longer exists, and
 * MainContactRuleError when a ticked guest is still the main contact of another household.
 *
 * What the database does with the members (FR-09-AC5): ticked guests join (moving out of any
 * other household, which is deleted if that leaves it empty), unticked members leave, and their
 * greetings follow (Whole family / You) unless they are their own.
 */
export async function saveHousehold(
  id: string | null,
  values: HouseholdFormValues,
): Promise<string> {
  const { data, error } = await supabase.rpc('save_household', {
    p_household_id: id,
    p_name: values.name,
    p_member_ids: values.member_ids,
    p_main_contact_id: values.main_contact_id,
  });
  if (error) {
    // The reason is not logged (it could contain guest details, security rule 7).
    if (error.code === HOUSEHOLD_NOT_FOUND_CODE) throw new HouseholdNotFoundError();
    if (isMainContactRuleError(error)) throw new MainContactRuleError();
    throw error;
  }
  return data as string;
}

/**
 * Delete a household. Its guests stay on the list: the database only empties their household,
 * and their greeting goes back to "You" unless it is their own.
 */
export async function deleteHousehold(id: string): Promise<void> {
  const { error } = await supabase.from('households').delete().eq('id', id);
  if (error) throw error;
}

// ---------------------------------------------------------------------------------------
// Layer 2: hooks for screens
// ---------------------------------------------------------------------------------------

// Cache label ("query key"), with the user's id so one user's cache is never shown to another.
const householdKeys = {
  all: (userId: string | undefined) => ['households', userId] as const,
};

/** The logged-in user's households, with loading / error states. */
export function useHouseholds() {
  const { user } = useAuth();
  return useQuery({
    queryKey: householdKeys.all(user?.id),
    queryFn: fetchHouseholds,
    enabled: Boolean(user),
  });
}

/**
 * Shared step after a household change: mark cached households AND guests as out of date, so
 * screens reload them (guests too, because their household and greeting may have changed).
 */
function useReloadAfterHouseholdChange() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['households'] }),
      queryClient.invalidateQueries({ queryKey: ['guests'] }),
    ]);
}

/** Make or save a household (used by the household form). */
export function useSaveHousehold(id: string | null) {
  const reload = useReloadAfterHouseholdChange();
  return useMutation({
    mutationFn: (values: HouseholdFormValues) => saveHousehold(id, values),
    onSuccess: reload,
  });
}

/** Delete a household (used by the "Delete household" dialog). */
export function useDeleteHousehold() {
  const reload = useReloadAfterHouseholdChange();
  return useMutation({ mutationFn: deleteHousehold, onSuccess: reload });
}
