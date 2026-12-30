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
// Everything is worked out in the browser from the guest list it already has, like the F3c
// duplicate warning, so no phone number is ever sent in a web address (security rule 7).

import { normalisePhone } from '../../lib/phone';
import { GUEST_LIMITS } from '../../lib/validation/guests';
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
}

/** A problem that blocks Import while the row is ticked. */
export type RowProblem = 'nameMissing' | 'nameTooLong' | 'phoneInvalid';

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

/** One row's own problems (name and phone), and its phone in the standard form. */
function checkOwnValues(row: PreviewRow): Pick<RowCheck, 'name' | 'phone' | 'problems'> {
  const problems: RowProblem[] = [];

  // Step 1: the name is required, at most 100 characters (FR-08-AC1, AC7).
  const name = row.name.trim();
  if (name === '') problems.push('nameMissing');
  else if (name.length > GUEST_LIMITS.full_name) problems.push('nameTooLong');

  // Step 2: the phone is optional; when given it must be valid (FR-08-AC4). It is turned into
  // the standard form so "077 123 4567" and "+94771234567" match (FR-12-AC1).
  const result = normalisePhone(row.phoneText);
  if (result.kind === 'invalid') problems.push('phoneInvalid');
  return { name, phone: result.kind === 'ok' ? result.e164 : null, problems };
}

/**
 * Check every row (AC-IMP-1, FR-12-AC4): its problems, the guests already on the list with the
 * same number, and an earlier row of the paste with the same number.
 * In:  the preview rows and the guest list.
 * Out: one RowCheck per row, in the same order. Works for 1,000 rows at every key press: each
 *      number is looked up once in a table, not compared with every other row.
 */
export function checkRows(rows: readonly PreviewRow[], guests: readonly ListGuest[]): RowCheck[] {
  // Step 1: the first row that has each number ("+94771234567" → row 2).
  const firstRowWith = new Map<string, number>();
  // Step 2: the guests on the list, by number (several guests may share one, "Keep both").
  const guestsWith = new Map<string, ListGuest[]>();
  for (const guest of guests) {
    if (!guest.phone_e164) continue;
    guestsWith.set(guest.phone_e164, [...(guestsWith.get(guest.phone_e164) ?? []), guest]);
  }

  return rows.map((row) => {
    const own = checkOwnValues(row);
    if (own.phone === null) return { ...own, matches: [], sameAsRow: null };

    // Step 3: an earlier row with the same number? Otherwise this row becomes "the first".
    const earlier = firstRowWith.get(own.phone);
    if (earlier === undefined) firstRowWith.set(own.phone, row.rowNumber);

    // Step 4: the guests on the list with this number (compared in the standard form, like the
    // F3c warning on the guest form).
    return { ...own, matches: guestsWith.get(own.phone) ?? [], sameAsRow: earlier ?? null };
  });
}

/** What pressing Import will do. */
export interface ImportPlan {
  /** New guests to add (rows set to Add or Keep both). */
  toAdd: { full_name: string; phone_e164: string | null; email: null }[];
  /** Rows to merge into guests already on the list. */
  toMerge: { guest_id: string; email: null }[];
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
      plan.toAdd.push({ full_name: check.name, phone_e164: check.phone, email: null });
      return;
    }
    // Step 4: a number already on the list follows the row's choice.
    //   Keep both → a new guest.
    //   Merge into a guest who still has this number → a merge. The paste has no email, so a
    //   merge only adds the import's events (F4b adds emails).
    //   Skip, or a merge into a guest who no longer matches → skipped: when in doubt, nothing on
    //   the list changes.
    const action = row.action;
    if (action.kind === 'add') {
      plan.toAdd.push({ full_name: check.name, phone_e164: check.phone, email: null });
    } else if (
      action.kind === 'merge' &&
      check.matches.some((guest) => guest.id === action.guestId)
    ) {
      plan.toMerge.push({ guest_id: action.guestId, email: null });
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
