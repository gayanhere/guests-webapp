// import-rules.ts: the rules behind the import preview (F4, AC-IMP-1 to AC-IMP-3, FR-12-AC4).
//
// Plain functions with no screen code, so unit tests (Vitest) can check every rule directly:
//   - newPreviewRows : the preview's starting rows, with the starting choices
//   - checkRows      : each row's problems and duplicates, worked out again after every change
//   - importPlan     : what pressing Import will do (to add, to merge, skipped, blocked)
//   - matchesSignature : a short "fingerprint" of the duplicates, to notice when the guest list
//                        changed between showing the preview and pressing Import
//
// Owner decisions 2026-12-29 (requirements, note under the F4 common rules):
//   - A row whose number is already on the list starts as "Skip". The couple can switch it to
//     "Merge into <name>" or "Keep both".
//   - Merge only ADDS: the guest on the list gets the import's events (and a missing email in
//     F4b); nothing else of theirs changes. That part is done by the database (import_guests).
//   - The same number twice in one import: the later row starts unticked, marked "same number as
//     row N". Ticking it again keeps both.
//   - A ticked row with a problem (no name, name too long, a number that isn't valid) blocks
//     Import until it is fixed or unticked. Nothing is dropped silently.
//
// Owner decisions 2026-12-30 (F4b files; requirements, note under FR-14):
//   - An email that isn't valid, or a household name over 100 characters, blocks Import the same
//     way (the guest form refuses them too).
//   - The event column: each name is matched to the couple's events ignoring capitals and spaces,
//     and the row is invited to those events ON TOP of "Invite everyone imported to". A name that
//     matches no event is shown as a note on the row and ignored: it does NOT block Import.
//   - The household column is sent with new guests; the database joins the couple's household
//     with that name or makes a new one. A merge never changes a household, so it isn't sent.
//
// Everything is worked out in the browser from the guest list it already has, like the F3c
// duplicate warning, so no phone number is ever sent in a web address (security rule 7).

import { z } from 'zod';
import { normalisePhone } from '../../lib/phone';
import { GUEST_LIMITS } from '../../lib/validation/guests';
import { HOUSEHOLD_LIMITS } from '../../lib/validation/households';
import type { PastedRow } from './paste-parser';

/** What should happen to a row whose number is already on the list. */
export type RowAction =
  /** Don't import this row (the starting choice for a number already on the list). */
  | { kind: 'skip' }
  /** Add it as a new guest (the only choice for a row with no match; "Keep both" otherwise). */
  | { kind: 'add' }
  /** Merge it into this guest already on the list. */
  | { kind: 'merge'; guestId: string };

/** One row of the preview, as the couple sees and changes it. */
export interface PreviewRow {
  /** The row's number in the paste, from 1. Never changes, so it also identifies the row. */
  rowNumber: number;
  /** The name, as read or as corrected by the couple. */
  name: string;
  /** The phone number as written or corrected (checked by checkRows). */
  phoneText: string;
  /** Ticked rows are imported; unticked rows are skipped. */
  ticked: boolean;
  /** For a row whose number is on the list: Skip, Merge or Keep both (ignored otherwise). */
  action: RowAction;
  /**
   * File only (F4b), as read or as corrected: the email, the household name and the event names.
   * "undefined" = the import has no such column (a paste never has them).
   */
  email?: string;
  householdName?: string;
  eventsText?: string;
  /** Contacts only: every number of a contact with two or more (the choice "Which number?"). */
  phoneOptions?: string[];
}

/** A problem that blocks Import while the row is ticked. */
export type RowProblem =
  'nameMissing' | 'nameTooLong' | 'phoneInvalid' | 'emailInvalid' | 'householdTooLong';

/** The event fields these rules need (to match the file's event names, F4b). */
export interface ListEvent {
  id: string;
  title: string;
}

/** The guest list fields these rules need. */
export interface ListGuest {
  id: string;
  full_name: string;
  phone_e164: string | null;
}

/** What checkRows finds for one row. */
export interface RowCheck {
  /** The name to save: spaces at both ends removed. */
  name: string;
  /** The phone in its standard form (+94771234567), or null when there is none or it's invalid. */
  phone: string | null;
  /** What blocks Import for this row, in the order they are shown. Empty = nothing. */
  problems: RowProblem[];
  /** The guests already on the list with this number (FR-12-AC4), in list order. */
  matches: ListGuest[];
  /** An EARLIER row of this paste with the same number, or null. */
  sameAsRow: number | null;
  /** The email to save (spaces removed), or null when there is none. */
  email: string | null;
  /** The household name to save (spaces tidied), or null when there is none. */
  householdName: string | null;
  /** The ids of the couple's events named in the row's event cell (each once). */
  eventIds: string[];
  /** The names in the row's event cell that match none of the couple's events (a note only). */
  unknownEvents: string[];
}

/**
 * The preview's starting rows (AC-IMP-1).
 * In:  the rows read from the paste, and the guest list.
 * Out: one PreviewRow per pasted row, with the owner's starting choices:
 *        - number already on the list → ticked, "Skip";
 *        - same number as an earlier row of the paste → unticked;
 *        - everything else (also rows with a problem) → ticked, "Add".
 */
export function newPreviewRows(
  pasted: readonly PastedRow[],
  guests: readonly ListGuest[],
): PreviewRow[] {
  // Step 1: start every row ticked as "Add", then check them all at once.
  const rows: PreviewRow[] = pasted.map((row) => ({
    rowNumber: row.rowNumber,
    name: row.name,
    phoneText: row.phoneText,
    ticked: true,
    action: { kind: 'add' },
    // File only: copied when the file has these columns (see PreviewRow).
    ...(row.email === undefined ? {} : { email: row.email }),
    ...(row.householdName === undefined ? {} : { householdName: row.householdName }),
    ...(row.eventsText === undefined ? {} : { eventsText: row.eventsText }),
    ...(row.phoneOptions === undefined ? {} : { phoneOptions: row.phoneOptions }),
  }));
  const checks = checkRows(rows, guests);

  // Step 2: apply the starting choices.
  return rows.map((row, index) => {
    const check = checks[index];
    if (!check) return row;
    if (check.sameAsRow !== null) return { ...row, ticked: false };
    if (check.matches.length > 0) return { ...row, action: { kind: 'skip' } };
    return row;
  });
}

/** Remove extra spaces: none at the ends, one between words. */
function tidy(text: string | undefined): string {
  return (text ?? '').replace(/\s+/gu, ' ').trim();
}

/** Whether an email address has the shape name@example.com (the guest form's rule, FR-08-AC5). */
function isValidEmail(email: string): boolean {
  return email.length <= GUEST_LIMITS.email && z.email().safeParse(email).success;
}

/** An event name made comparable: small letters, no spaces ("Home Coming" → "homecoming"). */
export function eventKey(name: string): string {
  return name.toLowerCase().replace(/\s+/gu, '');
}

/**
 * Match a row's event cell to the couple's events (owner decision 2026-12-30).
 * In:  the cell as written ("Wedding, Homecoming") and the events by eventKey.
 * Out: the matching event ids (each once) and the names that match no event (each once, as
 *      first written).
 * The whole cell is tried as ONE name first, so an event whose title has a comma in it
 * ("Wedding, Kandy") still matches; otherwise the cell is split at commas, semicolons, "|"
 * and new lines.
 */
export function matchEvents(
  text: string,
  eventsByKey: ReadonlyMap<string, readonly string[]>,
): { eventIds: string[]; unknownEvents: string[] } {
  // Step 1: the whole cell as one event name.
  const whole = eventsByKey.get(eventKey(text));
  if (whole) return { eventIds: [...whole], unknownEvents: [] };

  // Step 2: each name in the cell. (Two events with the same comparable title both match.)
  const eventIds = new Set<string>();
  const unknownEvents: string[] = [];
  for (const name of text.split(/[,;|\n]/u).map(tidy)) {
    if (name === '') continue;
    const ids = eventsByKey.get(eventKey(name));
    if (ids) ids.forEach((id) => eventIds.add(id));
    // An unknown name is listed once, however it is written ("Party", "party").
    else if (!unknownEvents.some((known) => eventKey(known) === eventKey(name))) {
      unknownEvents.push(name);
    }
  }
  return { eventIds: [...eventIds], unknownEvents };
}

/** One row's own problems, and its values ready to save. */
function checkOwnValues(
  row: PreviewRow,
  eventsByKey: ReadonlyMap<string, readonly string[]>,
): Omit<RowCheck, 'matches' | 'sameAsRow'> {
  const problems: RowProblem[] = [];

  // Step 1: the name is required, at most 100 characters (FR-08-AC1, AC7).
  const name = row.name.trim();
  if (name === '') problems.push('nameMissing');
  else if (name.length > GUEST_LIMITS.full_name) problems.push('nameTooLong');

  // Step 2: the phone is optional; when given it must be valid (FR-08-AC4). It is turned into
  // the standard form so "077 123 4567" and "+94771234567" match (FR-12-AC1).
  const result = normalisePhone(row.phoneText);
  if (result.kind === 'invalid') problems.push('phoneInvalid');

  // Step 3 (files): the email is optional; when given it must look like an email (FR-08-AC5).
  const email = (row.email ?? '').trim();
  if (email !== '' && !isValidEmail(email)) problems.push('emailInvalid');

  // Step 4 (files): the household name is optional, at most 100 characters (Q14).
  const householdName = tidy(row.householdName);
  if (householdName.length > HOUSEHOLD_LIMITS.name) problems.push('householdTooLong');

  // Step 5 (files): the event names, matched to the couple's events (never a problem).
  const events = matchEvents(row.eventsText ?? '', eventsByKey);

  return {
    name,
    phone: result.kind === 'ok' ? result.e164 : null,
    problems,
    email: email === '' ? null : email,
    householdName: householdName === '' ? null : householdName,
    ...events,
  };
}

/**
 * Check every row (AC-IMP-1, FR-12-AC4): its problems, the guests already on the list with the
 * same number, an earlier row of the paste with the same number, and (files) its events.
 * In:  the preview rows, the guest list and the couple's events (only needed for files).
 * Out: one RowCheck per row, in the same order. Works for 1,000 rows at every key press: each
 *      number and event name is looked up once in a table, not compared with every other row.
 */
export function checkRows(
  rows: readonly PreviewRow[],
  guests: readonly ListGuest[],
  events: readonly ListEvent[] = [],
): RowCheck[] {
  // Step 1: the first row that has each number ("+94771234567" → row 2).
  const firstRowWith = new Map<string, number>();
  // Step 2: the guests on the list, by number (several guests may share one, "Keep both").
  const guestsWith = new Map<string, ListGuest[]>();
  for (const guest of guests) {
    if (!guest.phone_e164) continue;
    guestsWith.set(guest.phone_e164, [...(guestsWith.get(guest.phone_e164) ?? []), guest]);
  }
  // Step 2b: the couple's events, by comparable title ("homecoming" → its id).
  const eventsByKey = new Map<string, string[]>();
  for (const event of events) {
    const key = eventKey(event.title);
    eventsByKey.set(key, [...(eventsByKey.get(key) ?? []), event.id]);
  }

  return rows.map((row) => {
    const own = checkOwnValues(row, eventsByKey);
    if (own.phone === null) return { ...own, matches: [], sameAsRow: null };

    // Step 3: an earlier row with the same number? Otherwise this row becomes "the first".
    const earlier = firstRowWith.get(own.phone);
    if (earlier === undefined) firstRowWith.set(own.phone, row.rowNumber);

    // Step 4: the guests on the list with this number (compared in the standard form, like the
    // F3c warning on the guest form).
    return { ...own, matches: guestsWith.get(own.phone) ?? [], sameAsRow: earlier ?? null };
  });
}

/** A new guest to add, as import_guests takes it. */
export interface NewImportGuest {
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  /** The household to join or make (by name), or null (F4b). */
  household_name: string | null;
  /** This row's own events, on top of the import's events (F4b). */
  event_ids: string[];
}

/** A merge into a guest already on the list, as import_guests takes it. */
export interface ImportMerge {
  guest_id: string;
  /** Saved only if the guest has no email yet (the database decides). */
  email: string | null;
  /** This row's own events, on top of the import's events (F4b). */
  event_ids: string[];
}

/** What pressing Import will do. */
export interface ImportPlan {
  /** New guests to add (rows set to Add or Keep both). */
  toAdd: NewImportGuest[];
  /** Rows to merge into guests already on the list. */
  toMerge: ImportMerge[];
  /** How many rows are not imported: unticked, or set to Skip. */
  skipped: number;
  /** The ticked rows that still have a problem: Import is blocked while there are any. */
  blockedRows: number[];
}

/**
 * Work out what Import will do (AC-IMP-2, AC-IMP-3).
 * In:  the rows and their checks (from checkRows, same order).
 * Out: the rows to add, the merges, how many are skipped, and the rows that block Import.
 */
export function importPlan(rows: readonly PreviewRow[], checks: readonly RowCheck[]): ImportPlan {
  const plan: ImportPlan = { toAdd: [], toMerge: [], skipped: 0, blockedRows: [] };

  // A row's values as a new guest, and as a merge (a merge never sends a household).
  const asNewGuest = (check: RowCheck): NewImportGuest => ({
    full_name: check.name,
    phone_e164: check.phone,
    email: check.email,
    household_name: check.householdName,
    event_ids: check.eventIds,
  });
  const asMerge = (guestId: string, check: RowCheck): ImportMerge => ({
    guest_id: guestId,
    email: check.email,
    event_ids: check.eventIds,
  });

  rows.forEach((row, index) => {
    const check = checks[index];
    // Step 1: unticked rows are simply skipped.
    if (!check || !row.ticked) {
      plan.skipped += 1;
      return;
    }
    // Step 2: a ticked row with a problem blocks Import (owner decision 2026-12-29).
    if (check.problems.length > 0) {
      plan.blockedRows.push(row.rowNumber);
      return;
    }
    // Step 3: a number that is NOT on the list: a new guest.
    if (check.matches.length === 0) {
      plan.toAdd.push(asNewGuest(check));
      return;
    }
    // Step 4: a number already on the list follows the row's choice.
    //   Keep both → a new guest.
    //   Merge into a guest who still has this number → a merge: it adds the events, and the
    //   email only if the guest has none (the database decides that).
    //   Skip, or a merge into a guest who no longer matches → skipped: when in doubt, nothing on
    //   the list changes.
    const action = row.action;
    if (action.kind === 'add') {
      plan.toAdd.push(asNewGuest(check));
    } else if (
      action.kind === 'merge' &&
      check.matches.some((guest) => guest.id === action.guestId)
    ) {
      plan.toMerge.push(asMerge(action.guestId, check));
    } else {
      plan.skipped += 1;
    }
  });
  return plan;
}

/**
 * A short "fingerprint" of which list guests each row matches, e.g. "1:a|2:|3:b,c".
 * Pressing Import reads the guest list fresh; if the fingerprint changed (a guest was added,
 * changed or deleted on another phone meanwhile), the preview is shown again first instead of
 * saving choices made against an old list.
 */
export function matchesSignature(checks: readonly RowCheck[]): string {
  return checks
    .map((check, index) => `${index}:${check.matches.map((guest) => guest.id).join(',')}`)
    .join('|');
}
