// guest-selection.ts: the rules for "Select" mode on the guest list (FR-10-AC2, FR-11-AC1).
//
// The couple ticks guests, then invites them to an event, removes them from one, or sets their
// greeting, all in one go. Two safety rules live here so they can be unit-tested:
//   1. Only guests the couple can SEE count. If a guest was ticked and then hidden by the "Show"
//      filter, they are left out, so nobody is ever changed without being on the screen.
//   2. Before a bulk greeting, the app warns how many ticked guests have their OWN greeting
//      (chosen on their own form), because the bulk change replaces it (owner decision
//      2026-12-24).

/** The little a guest needs to have for these rules: an id and the "own greeting" flag. */
interface SelectableGuest {
  id: string;
  greeting_is_override: boolean;
}

/**
 * The ticked guests that are shown right now (rule 1).
 * In:  the ids the couple ticked, and the guests on the screen (in screen order).
 * Out: the ids that are both ticked AND shown, in screen order.
 */
export function selectedShownIds(
  ticked: ReadonlySet<string>,
  shown: readonly Pick<SelectableGuest, 'id'>[],
): string[] {
  return shown.filter((guest) => ticked.has(guest.id)).map((guest) => guest.id);
}

/**
 * Tick or untick one guest.
 * In:  the ids ticked now, one guest's id, and whether it should be ticked.
 * Out: a NEW set (React only notices a change when it gets a new object).
 */
export function withGuestTicked(
  ticked: ReadonlySet<string>,
  guestId: string,
  tick: boolean,
): Set<string> {
  const next = new Set(ticked);
  if (tick) next.add(guestId);
  else next.delete(guestId);
  return next;
}

/**
 * How many of the given guests have their own greeting (rule 2, for the warning).
 * In:  the guests on the screen, and the ids about to be changed.
 * Out: the number of those guests whose greeting is their own.
 */
export function countOwnGreetings(
  guests: readonly SelectableGuest[],
  ids: readonly string[],
): number {
  const chosen = new Set(ids);
  return guests.filter((guest) => chosen.has(guest.id) && guest.greeting_is_override).length;
}
