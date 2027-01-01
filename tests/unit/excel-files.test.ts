// excel-files.test.ts: unit tests (Vitest) that read REAL Excel files from disk with the app's
// file reader (F4b, FR-14-AC1 to AC3).
//
// Why here and not next to the code: these tests open files with Node's file tools, which the
// app's own code settings (tsconfig.app.json) leave out on purpose. The files and their exact
// content are listed in tests/fixtures/files/README.md.
// Each test: Arrange (load a file), Act (read it), Assert (the rows, or the problem).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readGuestFile } from '../../src/features/import/file-reader';
import { rowsFromFile, suggestMapping } from '../../src/features/import/column-mapping';

/** A test file from tests/fixtures/files, as the browser would hand it to the app. */
function fixture(name: string): File {
  return new File([readFileSync(new URL(`../fixtures/files/${name}`, import.meta.url))], name);
}

describe('readGuestFile: Excel (.xlsx) files', () => {
  it('FR-14-AC1 reads the first sheet only, skips empty rows and keeps row numbers', async () => {
    // Arrange: guests.xlsx (two sheets; row 4 of the first sheet is empty).
    const file = fixture('guests.xlsx');

    // Act
    const result = await readGuestFile(file);

    // Assert: rows 1, 2, 3 and 5 of the "Guests" sheet; nothing from the "Notes" sheet.
    expect(result.kind).toBe('ok');
    const rows = result.kind === 'ok' ? result.rows : [];
    expect(rows.map((row) => row.number)).toEqual([1, 2, 3, 5]);
    expect(rows[0]?.cells).toEqual(['Name', 'Phone', 'Email', 'Household', 'Events']);
    expect(rows[2]?.cells).toEqual([
      'கமலா ராஜன்',
      '0772345678',
      '',
      'Silva family',
      'Wedding, Homecoming',
    ]);
    expect(JSON.stringify(rows)).not.toContain('Not a guest');
  });

  it('FR-14-AC3 a phone Excel stored as a number (leading 0 lost) is still a Sri Lankan mobile', async () => {
    // Arrange: row 2 holds 771234567 and row 5 holds 94773456789, both as numbers.
    const result = await readGuestFile(fixture('guests.xlsx'));
    const rows = result.kind === 'ok' ? result.rows : [];

    // Act: use the suggested columns, as the page does.
    const mapped = rowsFromFile(rows, suggestMapping(rows[0]?.cells ?? []), true);

    // Assert: the numbers come through in full, as text the phone rules accept.
    expect(mapped.kind === 'ok' && mapped.rows.map((row) => row.phoneText)).toEqual([
      '771234567',
      '0772345678',
      '94773456789',
    ]);
  });

  it('FR-14-AC2 refuses a Word document renamed to .xlsx with "couldn’t read"', async () => {
    // Arrange: a ZIP file (like every .xlsx) that holds a Word document instead of a sheet.
    const file = fixture('word-document-renamed.xlsx');

    // Act + Assert
    expect(await readGuestFile(file)).toEqual({ kind: 'problem', problem: 'unreadable' });
  });
});
