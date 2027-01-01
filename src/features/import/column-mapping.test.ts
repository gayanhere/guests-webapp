// column-mapping.test.ts: unit tests for matching a file's columns to the app's fields (F4b,
// FR-14-AC1, AC4). Each test: Arrange (column names or rows), Act, Assert.

import { describe, expect, it } from 'vitest';
import {
  EMPTY_MAPPING,
  columnCount,
  columnLetter,
  firstRowIsHeader,
  guessFromFirstGuest,
  rowsFromFile,
  suggestMapping,
} from './column-mapping';
import type { FileRow } from './file-reader';

/** File rows numbered 1, 2, 3... (made-up data only). */
function fileRows(...rows: string[][]): FileRow[] {
  return rows.map((cells, index) => ({ number: index + 1, cells }));
}

describe('suggestMapping: guess the columns from their names (FR-14-AC4)', () => {
  it('FR-14-AC4 recognises the sample CSV’s column names', () => {
    // Arrange + Act
    const mapping = suggestMapping(['Name', 'Phone', 'Email', 'Household', 'Events']);

    // Assert
    expect(mapping).toEqual({ name: 0, phone: 1, email: 2, household: 3, events: 4 });
  });

  it('FR-14-AC4 ignores capitals, spaces, hyphens and dots, and finds columns in any order', () => {
    // Arrange + Act
    const mapping = suggestMapping(['  MOBILE NO. ', 'Notes', 'E-mail', 'Full_Name', 'Tags']);

    // Assert: "MOBILE NO." contains "mobile"; "Notes" is not used.
    expect(mapping).toEqual({ name: 3, phone: 0, email: 2, household: null, events: 4 });
  });

  it('FR-14-AC4 "Household name" is a household column, not a name column', () => {
    // Arrange + Act
    const mapping = suggestMapping(['Household name', 'Guest name', 'WhatsApp number']);

    // Assert
    expect(mapping).toEqual({ ...EMPTY_MAPPING, household: 0, name: 1, phone: 2 });
  });

  it('FR-14-AC4 recognises Sinhala and Tamil column names', () => {
    // Arrange + Act
    const sinhala = suggestMapping(['නම', 'දුරකථන අංකය', 'පවුල']);
    const tamil = suggestMapping(['பெயர்', 'தொலைபேசி எண்', 'மின்னஞ்சல்', 'குடும்பம்']);

    // Assert
    expect(sinhala).toEqual({ ...EMPTY_MAPPING, name: 0, phone: 1, household: 2 });
    expect(tamil).toEqual({ ...EMPTY_MAPPING, name: 0, phone: 1, email: 2, household: 3 });
  });

  it('FR-14-AC4 takes the FIRST column when two have names for the same field', () => {
    // Arrange + Act: "Phone" and "Mobile" are both phone columns.
    const mapping = suggestMapping(['Name', 'Phone', 'Mobile']);

    // Assert
    expect(mapping.phone).toBe(1);
  });
});

describe('firstRowIsHeader and guessFromFirstGuest', () => {
  it('FR-14-AC4 a first row with a known column name holds column names', () => {
    // Arrange + Act + Assert
    expect(firstRowIsHeader(['Guest', 'Notes'])).toBe(true);
    expect(firstRowIsHeader(['Amal Silva', '0771234567'])).toBe(false);
    expect(firstRowIsHeader([])).toBe(false);
  });

  it('FR-14-AC4 without column names, the phone is the first column with a valid number', () => {
    // Arrange: the first guest's cells (a row number, the phone, then the name).
    const cells = ['1', '077 123 4567', 'Amal Silva'];

    // Act
    const mapping = guessFromFirstGuest(cells);

    // Assert: the name is the first OTHER column with text (here the row number column).
    expect(mapping).toEqual({ ...EMPTY_MAPPING, name: 0, phone: 1 });
  });

  it('FR-14-AC4 without a valid number, only the name is guessed', () => {
    // Arrange + Act
    const mapping = guessFromFirstGuest(['', 'Amal Silva', 'Colombo']);

    // Assert
    expect(mapping).toEqual({ ...EMPTY_MAPPING, name: 1 });
  });
});

describe('columnLetter and columnCount', () => {
  it('names columns the way Excel does', () => {
    // Arrange + Act + Assert
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(columnLetter)).toEqual([
      'A',
      'B',
      'Z',
      'AA',
      'AB',
      'AZ',
      'BA',
      'ZZ',
      'AAA',
    ]);
  });

  it('counts the columns of the widest row', () => {
    // Arrange + Act + Assert
    expect(columnCount(fileRows(['a'], ['a', 'b', 'c'], ['a', 'b']))).toBe(3);
    expect(columnCount([])).toBe(0);
  });
});

describe('rowsFromFile: the preview rows from the chosen columns (FR-14-AC1)', () => {
  const rows = fileRows(
    ['Name', 'Phone', 'Notes', 'Email', 'Household', 'Events'],
    [
      '  Amal   Silva ',
      '077 123 4567',
      'secret note',
      'amal@example.com',
      'Silva family',
      'Wedding',
    ],
    ['', '', 'only a note', '', '', ''],
    ['Kamala', '', '', '', '', ''],
  );
  const mapping = { name: 0, phone: 1, email: 3, household: 4, events: 5 };

  it('FR-14-AC1 reads only the chosen columns, tidies spaces and keeps the file’s row numbers', () => {
    // Arrange: done above (column C, "Notes", is not chosen).

    // Act
    const result = rowsFromFile(rows, mapping, true);

    // Assert: row 3 (only a note) is not a guest; the note is never read.
    expect(result).toEqual({
      kind: 'ok',
      rows: [
        {
          rowNumber: 2,
          name: 'Amal Silva',
          phoneText: '077 123 4567',
          email: 'amal@example.com',
          householdName: 'Silva family',
          eventsText: 'Wedding',
        },
        {
          rowNumber: 4,
          name: 'Kamala',
          phoneText: '',
          email: '',
          householdName: '',
          eventsText: '',
        },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('note');
  });

  it('FR-14-AC1 a field without a column stays "not in the file" (undefined), unlike an empty cell', () => {
    // Arrange: only name and phone chosen.
    const onlyTwo = { ...EMPTY_MAPPING, name: 0, phone: 1 };

    // Act
    const result = rowsFromFile(rows, onlyTwo, true);

    // Assert: no email / household / events fields at all.
    expect(result.kind === 'ok' && result.rows[0]).toEqual({
      rowNumber: 2,
      name: 'Amal Silva',
      phoneText: '077 123 4567',
      email: undefined,
      householdName: undefined,
      eventsText: undefined,
    });
  });

  it('FR-14-AC1 without column names, the first row is a guest too', () => {
    // Arrange + Act
    const result = rowsFromFile(
      fileRows(['Amal Silva', '0771234567']),
      { ...EMPTY_MAPPING, name: 0 },
      false,
    );

    // Assert
    expect(result.kind === 'ok' && result.rows.map((row) => row.name)).toEqual(['Amal Silva']);
  });

  it('FR-08-AC1 asks for a name column, and says when no guests are left', () => {
    // Arrange + Act + Assert
    expect(rowsFromFile(rows, EMPTY_MAPPING, true)).toEqual({ kind: 'noNameColumn' });
    expect(rowsFromFile(fileRows(['Name']), { ...EMPTY_MAPPING, name: 0 }, true)).toEqual({
      kind: 'empty',
    });
  });

  it('FR-13-AC3 refuses more than 1,000 guests in one import', () => {
    // Arrange: column names, then 1,001 guests.
    const many = fileRows(['Name'], ...Array.from({ length: 1001 }, (_, i) => [`Guest ${i}`]));

    // Act + Assert
    expect(rowsFromFile(many, { ...EMPTY_MAPPING, name: 0 }, true)).toEqual({
      kind: 'tooMany',
      rowCount: 1001,
    });
    expect(rowsFromFile(many.slice(0, 1001), { ...EMPTY_MAPPING, name: 0 }, true).kind).toBe('ok');
  });
});
