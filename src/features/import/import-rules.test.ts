// import-rules.test.ts: unit tests for the import preview rules (AC-IMP-1 to AC-IMP-3, FR-12-AC4,
// owner decisions 2026-12-29). Each test: Arrange (rows and guest list), Act, Assert.

import { describe, expect, it } from 'vitest';
import {
  checkRows,
  eventKey,
  importPlan,
  matchEvents,
  matchesSignature,
  newPreviewRows,
  type ListEvent,
  type ListGuest,
  type PreviewRow,
} from './import-rules';
import type { PastedRow } from './paste-parser';

// Made-up guests already on the list (synthetic data only).
const SUNIL: ListGuest = { id: 'g-sunil', full_name: 'Sunil Perera', phone_e164: '+94771234567' };
const SUNETHRA: ListGuest = {
  id: 'g-sunethra',
  full_name: 'Sunethra Perera',
  phone_e164: '+94771234567',
};
const NO_PHONE: ListGuest = { id: 'g-nophone', full_name: 'Kamala', phone_e164: null };

/** A pasted row, numbered from 1 by its position. */
function pasted(rows: [string, string][]): PastedRow[] {
  return rows.map(([name, phoneText], index) => ({ rowNumber: index + 1, name, phoneText }));
}

describe('newPreviewRows: starting choices (owner decisions 2026-12-29)', () => {
  it('FR-12-AC4 a number already on the list starts ticked as Skip, in any written form', () => {
    // Arrange: Sunil is on the list as +94771234567; the paste writes it "077 123 4567".
    const rows = newPreviewRows(pasted([['Sunil P', '077 123 4567']]), [SUNIL]);

    // Assert: ticked, Skip.
    expect(rows).toEqual([
      {
        rowNumber: 1,
        name: 'Sunil P',
        phoneText: '077 123 4567',
        ticked: true,
        action: { kind: 'skip' },
      },
    ]);
  });

  it('FR-12-AC4 the same number twice in the paste: the later row starts unticked', () => {
    // Arrange: rows 1 and 3 share a number (written differently); row 2 is different.
    const rows = newPreviewRows(
      pasted([
        ['Amal', '0712345678'],
        ['Bimal', '0723456789'],
        ['Amal again', '+94 71 234 5678'],
      ]),
      [],
    );

    // Assert: only row 3 is unticked; all are "Add".
    expect(rows.map((row) => [row.rowNumber, row.ticked, row.action.kind])).toEqual([
      [1, true, 'add'],
      [2, true, 'add'],
      [3, false, 'add'],
    ]);
  });

  it('AC-IMP-1 rows with a problem start ticked, so they must be fixed or unticked', () => {
    const rows = newPreviewRows(
      pasted([
        ['', '0771234567'],
        ['Amal', '07712'],
      ]),
      [],
    );
    expect(rows.map((row) => row.ticked)).toEqual([true, true]);
  });
});

describe('checkRows: problems and duplicates (AC-IMP-1, FR-12-AC4)', () => {
  it('AC-IMP-1 a missing name, a too-long name and an invalid number are problems', () => {
    // Arrange: three rows from a paste, each with one problem, and one good row.
    const rows = newPreviewRows(
      pasted([
        ['', '0771234567'],
        ['A'.repeat(101), ''],
        ['Amal', '0112345678'], // a landline: refused (Sri Lankan numbers must be mobiles)
        ['Good Row', '0771234567'],
      ]),
      [],
    );

    // Act
    const checks = checkRows(rows, []);

    // Assert: one problem each, none for the good row.
    expect(checks.map((check) => check.problems)).toEqual([
      ['nameMissing'],
      ['nameTooLong'],
      ['phoneInvalid'],
      [],
    ]);
  });

  it('AC-IMP-1 a name of exactly 100 characters is fine, and spaces at the ends are removed', () => {
    const rows = newPreviewRows(pasted([[`  ${'A'.repeat(100)}  `, '']]), []);
    const [check] = checkRows(rows, []);
    expect(check).toMatchObject({ name: 'A'.repeat(100), problems: [], phone: null });
  });

  it('FR-12-AC4 every guest on the list with the number is found; a guest with no phone never is', () => {
    // Arrange: Sunil and Sunethra share +94771234567 ("Keep both" earlier); Kamala has no phone.
    const rows = newPreviewRows(
      pasted([
        ['Sunil', '0771234567'],
        ['Kamala', ''],
      ]),
      [SUNIL, SUNETHRA, NO_PHONE],
    );

    // Act
    const checks = checkRows(rows, [SUNIL, SUNETHRA, NO_PHONE]);

    // Assert: row 1 matches both; row 2 (no phone) matches nobody (FR-12-AC3).
    expect(checks[0]?.matches).toEqual([SUNIL, SUNETHRA]);
    expect(checks[1]?.matches).toEqual([]);
  });

  it('FR-12-AC4 "same number as row N" names the FIRST row with that number', () => {
    const rows = newPreviewRows(
      pasted([
        ['A', '0712345678'],
        ['B', '0712345678'],
        ['C', '0712345678'],
      ]),
      [],
    );
    expect(checkRows(rows, []).map((check) => check.sameAsRow)).toEqual([null, 1, 1]);
  });

  it('FR-13-AC3 1,000 rows are checked quickly (well under the 3-second preview target)', () => {
    // Arrange: 1,000 rows and a list of 2,000 guests (NFR-09).
    const guests = Array.from({ length: 2000 }, (_, i) => ({
      id: `g${i}`,
      full_name: `Guest ${i}`,
      phone_e164: `+9477${String(i).padStart(7, '0')}`,
    }));
    const rows = newPreviewRows(
      pasted(
        Array.from({ length: 1000 }, (_, i) => [`New ${i}`, `071${String(i).padStart(7, '0')}`]),
      ),
      guests,
    );

    // Act: time one full check.
    const start = performance.now();
    const checks = checkRows(rows, guests);
    const took = performance.now() - start;

    // Assert: all checked, in a small fraction of the time budget (generous for slow CI).
    expect(checks).toHaveLength(1000);
    expect(took).toBeLessThan(500);
  });
});

describe('importPlan: what Import will do (AC-IMP-2, AC-IMP-3)', () => {
  /** Rows for a plan: start from the paste, then change some of them. */
  function planFor(
    rows: [string, string][],
    guests: ListGuest[],
    change: (rows: PreviewRow[]) => PreviewRow[] = (r) => r,
  ) {
    const preview = change(newPreviewRows(pasted(rows), guests));
    return importPlan(preview, checkRows(preview, guests));
  }

  it('AC-IMP-3 adds new rows, skips the matching row and the unticked repeat', () => {
    // Arrange: a new guest, Sunil's number (starts as Skip), and a repeat of row 1.
    const plan = planFor(
      [
        ['Amal Silva', '071 234 5678'],
        ['Sunil P', '0771234567'],
        ['Amal again', '0712345678'],
      ],
      [SUNIL],
    );

    // Assert: one to add (in the standard form), nothing merged, two skipped, nothing blocked.
    expect(plan).toEqual({
      toAdd: [
        {
          full_name: 'Amal Silva',
          phone_e164: '+94712345678',
          email: null,
          household_name: null,
          event_ids: [],
        },
      ],
      toMerge: [],
      skipped: 2,
      blockedRows: [],
    });
  });

  it('FR-12-AC4 Merge sends the chosen guest; Keep both adds a new guest', () => {
    // Arrange: two rows with Sunil's number: one set to Merge into Sunethra, one to Keep both.
    const plan = planFor(
      [
        ['Sunil P', '0771234567'],
        ['Sunil Q', '0771234567'],
      ],
      [SUNIL, SUNETHRA],
      ([first, second]) => [
        { ...first!, action: { kind: 'merge', guestId: SUNETHRA.id } },
        { ...second!, ticked: true, action: { kind: 'add' } },
      ],
    );

    // Assert
    expect(plan.toMerge).toEqual([{ guest_id: SUNETHRA.id, email: null, event_ids: [] }]);
    expect(plan.toAdd).toEqual([
      {
        full_name: 'Sunil Q',
        phone_e164: '+94771234567',
        email: null,
        household_name: null,
        event_ids: [],
      },
    ]);
    expect(plan.skipped).toBe(0);
  });

  it('FR-12-AC4 a merge into a guest who no longer has the number is skipped, never added', () => {
    // Arrange: the row was set to Merge into Sunil, but Sunil's number changed meanwhile.
    const changedSunil = { ...SUNIL, phone_e164: '+94779999999' };
    const preview: PreviewRow[] = [
      {
        rowNumber: 1,
        name: 'Sunil P',
        phoneText: '0771234567',
        ticked: true,
        action: { kind: 'merge', guestId: SUNIL.id },
      },
    ];

    // Act: plan against the list where Sunethra still has the number but Sunil doesn't.
    const plan = importPlan(preview, checkRows(preview, [changedSunil, SUNETHRA]));

    // Assert: nothing on the list changes and no second guest is made: the row is skipped.
    expect(plan).toMatchObject({ toAdd: [], toMerge: [], skipped: 1 });
  });

  it('AC-IMP-2 a ticked row with a problem blocks Import; unticking it unblocks', () => {
    // Arrange: a good row and a row with no name.
    const rows: [string, string][] = [
      ['Amal', '0712345678'],
      ['', '0723456789'],
    ];

    // Act + Assert 1: ticked → row 2 blocks.
    expect(planFor(rows, []).blockedRows).toEqual([2]);

    // Act + Assert 2: unticked → nothing blocks, and it counts as skipped.
    const unticked = planFor(rows, [], ([first, second]) => [
      first!,
      { ...second!, ticked: false },
    ]);
    expect(unticked).toMatchObject({ blockedRows: [], skipped: 1 });
  });
});

describe('matchesSignature: noticing a changed guest list', () => {
  it('FR-12-AC4 changes when a guest with a pasted number appears on the list', () => {
    // Arrange: the same rows checked against the list before and after Sunil was added.
    const rows = newPreviewRows(pasted([['Sunil P', '0771234567']]), []);

    // Act
    const before = matchesSignature(checkRows(rows, []));
    const after = matchesSignature(checkRows(rows, [SUNIL]));

    // Assert: different fingerprints → the preview is shown again before saving.
    expect(before).not.toBe(after);
    expect(matchesSignature(checkRows(rows, [SUNIL]))).toBe(after);
  });
});

// ---------------------------------------------------------------------------------------
// F4b files: email, household and event columns (owner decisions 2026-12-30)
// ---------------------------------------------------------------------------------------

// The couple's made-up events.
const WEDDING: ListEvent = { id: 'e-wedding', title: 'Wedding' };
const HOMECOMING: ListEvent = { id: 'e-home', title: 'Home Coming' };
const WITH_COMMA: ListEvent = { id: 'e-kandy', title: 'Reception, Kandy' };
const EVENTS = [WEDDING, HOMECOMING, WITH_COMMA];

/** One row from a file with all three extra columns. */
function fileRow(
  rowNumber: number,
  name: string,
  phoneText: string,
  extra: { email?: string; householdName?: string; eventsText?: string },
): PastedRow {
  return { rowNumber, name, phoneText, email: '', householdName: '', eventsText: '', ...extra };
}

describe('matchEvents: the file’s event names (owner decision 2026-12-30)', () => {
  /** The events by comparable title, as checkRows builds them. */
  const byKey = new Map(EVENTS.map((event) => [eventKey(event.title), [event.id]]));

  it('FR-14-AC1 matches names ignoring capitals and spaces, each event once', () => {
    // Arrange + Act: "homecoming" matches "Home Coming"; "WEDDING" twice counts once.
    const result = matchEvents('WEDDING; homecoming | wedding', byKey);

    // Assert
    expect(result).toEqual({ eventIds: [WEDDING.id, HOMECOMING.id], unknownEvents: [] });
  });

  it('FR-14-AC1 an event whose title has a comma still matches as a whole', () => {
    // Arrange + Act
    const result = matchEvents('reception, kandy', byKey);

    // Assert: not split into "reception" and "kandy".
    expect(result).toEqual({ eventIds: [WITH_COMMA.id], unknownEvents: [] });
  });

  it('FR-14-AC1 names that match no event are listed (once), the others still match', () => {
    // Arrange + Act
    const result = matchEvents('Wedding, Party, party ,Party', byKey);

    // Assert: "Party" is listed once, as first written.
    expect(result).toEqual({ eventIds: [WEDDING.id], unknownEvents: ['Party'] });
  });

  it('FR-14-AC1 an empty cell matches nothing', () => {
    // Arrange + Act + Assert
    expect(matchEvents('', byKey)).toEqual({ eventIds: [], unknownEvents: [] });
    expect(matchEvents(' , ; ', byKey)).toEqual({ eventIds: [], unknownEvents: [] });
  });
});

describe('checkRows and importPlan with file columns (F4b)', () => {
  it('FR-08-AC5 an invalid email and a household name over 100 characters block Import', () => {
    // Arrange: a bad email; a 101-character household; a good row with a 100-character household.
    const rows = newPreviewRows(
      [
        fileRow(2, 'Amal', '', { email: 'amal@' }),
        fileRow(3, 'Bimal', '', { householdName: 'H'.repeat(101) }),
        fileRow(4, 'Chamari', '', { householdName: 'H'.repeat(100), email: ' c@example.com ' }),
      ],
      [],
    );

    // Act
    const checks = checkRows(rows, [], EVENTS);
    const plan = importPlan(rows, checks);

    // Assert: rows 2 and 3 block Import; row 4 is fine, its email without spaces.
    expect(checks.map((check) => check.problems)).toEqual([
      ['emailInvalid'],
      ['householdTooLong'],
      [],
    ]);
    expect(plan.blockedRows).toEqual([2, 3]);
    expect(plan.toAdd).toEqual([
      {
        full_name: 'Chamari',
        phone_e164: null,
        email: 'c@example.com',
        household_name: 'H'.repeat(100),
        event_ids: [],
      },
    ]);
  });

  it('FR-14-AC1 a new guest is sent with its household name (spaces tidied) and its own events', () => {
    // Arrange
    const rows = newPreviewRows(
      [
        fileRow(2, 'අමල් සිල්වා', '771234567', {
          householdName: '  Silva   family ',
          eventsText: 'Wedding, Party',
        }),
      ],
      [],
    );

    // Act
    const checks = checkRows(rows, [], EVENTS);
    const plan = importPlan(rows, checks);

    // Assert: "Party" is only a note: it does not block Import.
    expect(checks[0]?.unknownEvents).toEqual(['Party']);
    expect(plan).toEqual({
      toAdd: [
        {
          full_name: 'අමල් සිල්වා',
          phone_e164: '+94771234567',
          email: null,
          household_name: 'Silva family',
          event_ids: [WEDDING.id],
        },
      ],
      toMerge: [],
      skipped: 0,
      blockedRows: [],
    });
  });

  it('FR-12-AC4 a merge sends the email and the row’s events, never the household', () => {
    // Arrange: Sunil is on the list; the file's row has his number, an email, a household, events.
    const [row] = newPreviewRows(
      [
        fileRow(2, 'Sunil P', '0771234567', {
          email: 'sunil@example.com',
          householdName: 'Perera family',
          eventsText: 'home coming',
        }),
      ],
      [SUNIL],
    );
    const rows = [{ ...row!, action: { kind: 'merge', guestId: SUNIL.id } } as PreviewRow];

    // Act
    const plan = importPlan(rows, checkRows(rows, [SUNIL], EVENTS));

    // Assert
    expect(plan.toMerge).toEqual([
      { guest_id: SUNIL.id, email: 'sunil@example.com', event_ids: [HOMECOMING.id] },
    ]);
    expect(plan.toAdd).toEqual([]);
  });

  it('AC-IMP-2 file values can be corrected in the row, like the name and phone', () => {
    // Arrange: a row with a bad email, then the couple corrects it.
    const [row] = newPreviewRows([fileRow(2, 'Amal', '', { email: 'amal@' })], []);
    const corrected: PreviewRow = { ...row!, email: 'amal@example.com' };

    // Act
    const [check] = checkRows([corrected], [], EVENTS);

    // Assert
    expect(check?.problems).toEqual([]);
    expect(check?.email).toBe('amal@example.com');
  });

  it('a pasted row has none of the file fields', () => {
    // Arrange + Act
    const [row] = newPreviewRows(pasted([['Amal', '0771234567']]), []);

    // Assert: the preview shows no Email or Household box for it.
    expect(row).not.toHaveProperty('email');
    expect(row).not.toHaveProperty('householdName');
    expect(row).not.toHaveProperty('eventsText');
  });
});
