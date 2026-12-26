// household-rules.ts: the household rules the screens need BEFORE saving (FR-09), kept apart
// from the screens so they can be unit-tested.
//
//   1. groupGuestList: the guest list shows a household's members together under the household's
//      name, main contact first (FR-09-AC1).
//   2. deleteGuestCheck: may this guest be deleted? A main contact of a household with other
//      members can't be, until a new main contact is chosen; the only member takes the household
//      with them (owner decision 2026-12-24).
//   3. blockedMovers: making or changing a household moves its ticked guests out of any other
//      household (a guest is in at most one, FR-09-AC5). That is refused for the main contact of
//      another household that keeps other members, so the form says so up front.
//
// The database enforces the same rules itself (supabase/migrations/..._households_and_
// greetings.sql); these functions only let the screens explain them before the couple saves.

/** The little of a guest these rules need. */
export interface HouseholdGuest {
  id: string;
  full_name: string;
  household_id: string | null;
}

/** The little of a household these rules need. */
export interface HouseholdSummary {
  id: string;
  name: string;
  main_contact_guest_id: string;
}

/** One entry of the guest list: a guest on their own, or a household with its shown members. */
export type GuestListEntry<G extends HouseholdGuest, H extends HouseholdSummary> =
  { kind: 'guest'; guest: G } | { kind: 'household'; household: H; members: G[] };

/**
 * Rule 1: group the shown guests by household (FR-09-AC1).
 * In:  the guests to show (already filtered and sorted by name), all households, and the
 *      name-sorting rules of the current language.
 * Out: the list entries, sorted by name: a guest by their own name, a household by its name.
 *      Inside a household, the main contact comes first, then the others in the given order.
 *      A household with none of its members shown (e.g. hidden by the "Show" filter) is left out.
 *      A guest whose household isn't known (e.g. deleted a moment ago) is shown on their own.
 */
export function groupGuestList<G extends HouseholdGuest, H extends HouseholdSummary>(
  shownGuests: readonly G[],
  households: readonly H[],
  collator: Intl.Collator,
): GuestListEntry<G, H>[] {
  // Step 1: a quick "household id → household" lookup.
  const householdById = new Map(households.map((household) => [household.id, household]));

  // Step 2: walk the guests once, collecting each household's members as they come.
  const entries: GuestListEntry<G, H>[] = [];
  const membersByHousehold = new Map<string, G[]>();
  for (const guest of shownGuests) {
    const household = guest.household_id ? householdById.get(guest.household_id) : undefined;
    if (!household) {
      entries.push({ kind: 'guest', guest });
      continue;
    }
    let members = membersByHousehold.get(household.id);
    if (!members) {
      members = [];
      membersByHousehold.set(household.id, members);
      entries.push({ kind: 'household', household, members });
    }
    members.push(guest);
  }

  // Step 3: the main contact first inside each household (the others keep their order).
  for (const entry of entries) {
    if (entry.kind === 'household') {
      const mainId = entry.household.main_contact_guest_id;
      entry.members.sort((a, b) => Number(b.id === mainId) - Number(a.id === mainId));
    }
  }

  // Step 4: sort the entries by the name shown at their top. (Sorting keeps equal names in
  // their earlier order.)
  const label = (entry: GuestListEntry<G, H>) =>
    entry.kind === 'guest' ? entry.guest.full_name : entry.household.name;
  return entries.sort((a, b) => collator.compare(label(a), label(b)));
}

/**
 * The households sorted by name, with the rules of a language (for the guest form's list).
 * In:  the households and the language code (e.g. 'si'). Out: a new, sorted list.
 */
export function sortedByName<H extends Pick<HouseholdSummary, 'name'>>(
  households: readonly H[],
  language: string | undefined,
): H[] {
  const collator = new Intl.Collator(language);
  return [...households].sort((a, b) => collator.compare(a.name, b.name));
}

/** What deleting a guest would do (rule 2). */
export type DeleteGuestCheck<H extends HouseholdSummary> =
  { kind: 'normal' } | { kind: 'lastMember'; household: H } | { kind: 'blocked'; household: H };

/**
 * Rule 2: may this guest be deleted, and what happens to their household?
 * In:  the guest, all households, and all guests (to count the household's members).
 * Out: 'blocked'    : they are the main contact and others remain (choose a new one first);
 *      'lastMember' : they are the household's only member (it is deleted with them);
 *      'normal'     : no household, or an ordinary member.
 */
export function deleteGuestCheck<H extends HouseholdSummary>(
  guest: HouseholdGuest,
  households: readonly H[],
  allGuests: readonly HouseholdGuest[],
): DeleteGuestCheck<H> {
  // Step 1: no household (or one we don't know about) → nothing special.
  const household = households.find((item) => item.id === guest.household_id);
  if (!household) return { kind: 'normal' };

  // Step 2: is anyone else in the household?
  const othersRemain = allGuests.some(
    (other) => other.household_id === household.id && other.id !== guest.id,
  );
  if (!othersRemain) return { kind: 'lastMember', household };

  // Step 3: others remain: only the main contact is blocked.
  return household.main_contact_guest_id === guest.id
    ? { kind: 'blocked', household }
    : { kind: 'normal' };
}

// The database's name for rule "the main contact is a member of their household" (a link rule,
// error code 23503, in supabase/migrations/..._households_and_greetings.sql).
const MAIN_CONTACT_RULE = 'households_main_contact_is_member';

/**
 * Was a save or delete refused because it would take a household's main contact out of it?
 * (E.g. someone changed the household on another phone a moment ago.) The screens then explain
 * "choose a new main contact first" instead of a general error.
 * In:  the error the database sent back (anything).
 * Out: true for that rule, false for anything else.
 */
export function isMainContactRuleError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const { code, message, details } = error as Record<string, unknown>;
  if (code !== '23503') return false;
  // The rule's name is in the message (and sometimes in the details).
  return [message, details].some(
    (text) => typeof text === 'string' && text.includes(MAIN_CONTACT_RULE),
  );
}

/** A ticked guest who can't move into the household being saved, and the household they lead. */
export interface BlockedMover<G extends HouseholdGuest, H extends HouseholdSummary> {
  guest: G;
  household: H;
}

/**
 * Rule 3: which ticked guests can't move into this household?
 * In:  the ticked member ids, the household being saved (null = a new one), all guests and all
 *      households.
 * Out: the ticked guests who are the main contact of ANOTHER household that would keep other
 *      members (members who are not moving too). Empty = the save can go ahead.
 *      (If ALL of another household's members move here, it simply ends up empty and is
 *      deleted by the database, so nobody is blocked.)
 */
export function blockedMovers<G extends HouseholdGuest, H extends HouseholdSummary>(
  memberIds: readonly string[],
  householdId: string | null,
  allGuests: readonly G[],
  households: readonly H[],
): BlockedMover<G, H>[] {
  const moving = new Set(memberIds);
  const blocked: BlockedMover<G, H>[] = [];

  for (const guest of allGuests) {
    // Step 1: only ticked guests who are now in a DIFFERENT household can be affected.
    if (!moving.has(guest.id) || !guest.household_id || guest.household_id === householdId) {
      continue;
    }
    // Step 2: are they that household's main contact?
    const household = households.find((item) => item.id === guest.household_id);
    if (household?.main_contact_guest_id !== guest.id) continue;

    // Step 3: would anyone stay behind in it?
    const someoneStays = allGuests.some(
      (other) => other.household_id === household.id && !moving.has(other.id),
    );
    if (someoneStays) blocked.push({ guest, household });
  }
  return blocked;
}
