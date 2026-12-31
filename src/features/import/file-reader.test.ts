// file-reader.test.ts: unit tests for reading a guest list file (F4b, FR-14-AC1 to AC3,
// AC-IMP-5, security rule 6). Each test: Arrange (a made-up file in memory), Act (read it),
// Assert (the rows, or the problem).
//
// Real Excel files are tested in tests/unit/excel-files.test.ts (they are read from disk, which
// the app's own code settings don't allow here).

import { describe, expect, it } from 'vitest';
import { MAX_CONTACTS_FILE_BYTES, MAX_FILE_BYTES, readGuestFile } from './file-reader';

/** A file in memory with this name and content (text is saved as UTF-8). */
function fileOf(name: string, content: string | Uint8Array<ArrayBuffer>): File {
  return new File([content], name);
}

/** The bytes for a text in UTF-8, after the given first bytes. */
function bytes(start: number[], text = ''): Uint8Array<ArrayBuffer> {
  return new Uint8Array([...start, ...new TextEncoder().encode(text)]);
}

describe('readGuestFile: CSV files', () => {
  it('FR-14-AC1 reads rows and cells, numbered by their row in the file', async () => {
    // Arrange: column names, two guests, and an empty row between them.
    const file = fileOf('guests.csv', 'Name,Phone\r\nAmal Silva,077 123 4567\r\n,\r\nNimal,\r\n');

    // Act
    const result = await readGuestFile(file);

    // Assert: the empty row is skipped, but "Row 4" keeps its number from the file.
    expect(result).toEqual({
      kind: 'ok',
      rows: [
        { number: 1, cells: ['Name', 'Phone'] },
        { number: 2, cells: ['Amal Silva', '077 123 4567'] },
        { number: 4, cells: ['Nimal', ''] },
      ],
    });
  });

  it('AC-IMP-5 keeps Sinhala and Tamil letters, and removes Excel’s invisible first mark', async () => {
    // Arrange: a "CSV UTF-8" file as Excel saves it: it starts with the byte order mark EF BB BF.
    const file = fileOf('guests.csv', bytes([0xef, 0xbb, 0xbf], 'Name\nඅමල් සිල්වා\nகமலா ராஜன்\n'));

    // Act
    const result = await readGuestFile(file);

    // Assert: the first column name is exactly "Name" (no hidden mark in front of it).
    expect(result).toEqual({
      kind: 'ok',
      rows: [
        { number: 1, cells: ['Name'] },
        { number: 2, cells: ['අමල් සිල්වා'] },
        { number: 3, cells: ['கமலா ராஜன்'] },
      ],
    });
  });

  it('FR-14-AC1 reads quoted cells with commas, and files separated by semicolons', async () => {
    // Arrange: a quoted cell with a comma in it; and a file from a computer set to use ";".
    const quoted = fileOf('a.csv', 'Name,Events\n"Silva, Amal","Wedding, Homecoming"\n');
    const semicolons = fileOf('b.csv', 'Name;Phone\nAmal Silva;0771234567\n');

    // Act
    const [first, second] = await Promise.all([readGuestFile(quoted), readGuestFile(semicolons)]);

    // Assert
    expect(first.kind === 'ok' && first.rows[1]?.cells).toEqual([
      'Silva, Amal',
      'Wedding, Homecoming',
    ]);
    expect(second.kind === 'ok' && second.rows[1]?.cells).toEqual(['Amal Silva', '0771234567']);
  });

  it('FR-14-AC2 refuses a CSV not saved as UTF-8, so Sinhala and Tamil letters are not lost', async () => {
    // Arrange: "é" in an old Windows encoding (one byte E9, not UTF-8); and a UTF-16 text file.
    const oldWindows = fileOf('guests.csv', new Uint8Array([0x4e, 0x61, 0x6d, 0xe9, 0x0a]));
    const utf16 = fileOf('guests.csv', new Uint8Array([0xff, 0xfe, 0x4e, 0x00]));

    // Act + Assert: both ask to save as "CSV UTF-8".
    expect(await readGuestFile(oldWindows)).toEqual({ kind: 'problem', problem: 'notUtf8' });
    expect(await readGuestFile(utf16)).toEqual({ kind: 'problem', problem: 'notUtf8' });
  });

  it('FR-14-AC2 refuses a file with only empty rows', async () => {
    // Arrange: commas and new lines, nothing else.
    const file = fileOf('guests.csv', ',,\r\n , \r\n');

    // Act + Assert
    expect(await readGuestFile(file)).toEqual({ kind: 'problem', problem: 'empty' });
    expect(await readGuestFile(fileOf('nothing.csv', ''))).toEqual({
      kind: 'problem',
      problem: 'empty',
    });
  });
});

describe('readGuestFile: the type is checked from the name AND the content (security rule 6)', () => {
  it.each([
    // [what, file name, first bytes]
    ['a program', 'setup.exe', [0x4d, 0x5a, 0x90, 0x00]],
    ['a Word file', 'letter.docx', [0x50, 0x4b, 0x03, 0x04]],
    ['a program renamed to .csv', 'guests.csv', [0x4d, 0x5a, 0x90, 0x00]],
    ['a ZIP file renamed to .csv', 'guests.csv', [0x50, 0x4b, 0x03, 0x04]],
    ['a PDF renamed to .xlsx', 'guests.xlsx', [0x25, 0x50, 0x44, 0x46]],
    ['a file without a name ending', 'guests', [0x4e, 0x61, 0x6d, 0x65]],
  ])('FR-14-AC2 refuses %s', async (_what, name, start) => {
    // Arrange: a file with that name and those first bytes.
    const file = fileOf(name, bytes(start, 'Name'));

    // Act + Assert: "This file can't be used. Choose a .csv or .xlsx file."
    expect(await readGuestFile(file)).toEqual({ kind: 'problem', problem: 'wrongType' });
  });

  it('FR-14-AC2 says how to save an old Excel file (.xls), by name or by content', async () => {
    // Arrange: an .xls file; and an old Excel file renamed to .xlsx (its first 8 bytes).
    const oldStart = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    const byName = fileOf('guests.xls', bytes(oldStart));
    const byContent = fileOf('guests.xlsx', bytes(oldStart));

    // Act + Assert
    expect(await readGuestFile(byName)).toEqual({ kind: 'problem', problem: 'oldExcel' });
    expect(await readGuestFile(byContent)).toEqual({ kind: 'problem', problem: 'oldExcel' });
  });

  it('FR-14-AC2 refuses a file over 5 MB before reading it', async () => {
    // Arrange: a CSV one byte over the limit.
    const file = fileOf('big.csv', new Uint8Array(MAX_FILE_BYTES + 1).fill(0x41));

    // Act + Assert
    expect(await readGuestFile(file)).toEqual({ kind: 'problem', problem: 'tooBig' });
  });

  it('FR-14-AC2 accepts a file of exactly 5 MB, and names in capitals (GUESTS.CSV)', async () => {
    // Arrange: a 5 MB CSV of "A"s with new lines, named in capitals.
    const content = new Uint8Array(MAX_FILE_BYTES).fill(0x41);
    content.fill(0x0a, 0, 1);
    const file = fileOf('GUESTS.CSV', content);

    // Act
    const result = await readGuestFile(file);

    // Assert: read (one long row after the first, empty, line).
    expect(result.kind).toBe('ok');
  });
});

describe('readGuestFile: contacts files (.vcf, FR-15-AC1)', () => {
  /** One made-up contact as a phone writes it. */
  const card = (name: string, number: string) =>
    `BEGIN:VCARD\r\nVERSION:3.0\r\nFN:${name}\r\nTEL;TYPE=CELL:${number}\r\nEND:VCARD\r\n`;

  it('FR-15-AC1 a contacts file goes straight to preview rows (no column matching)', async () => {
    // Arrange: two contacts, the file starting with the invisible UTF-8 mark.
    const file = fileOf(
      'contacts.vcf',
      bytes([0xef, 0xbb, 0xbf], card('අමල්', '0771234567') + card('Kamala', '0712223344')),
    );

    // Act
    const result = await readGuestFile(file);

    // Assert
    expect(result).toEqual({
      kind: 'contacts',
      rows: [
        { rowNumber: 1, name: 'අමල්', phoneText: '0771234567', email: '' },
        { rowNumber: 2, name: 'Kamala', phoneText: '0712223344', email: '' },
      ],
    });
  });

  it('FR-14-AC2 a .vcf that is not a contacts file is refused', async () => {
    // Arrange: a program renamed to .vcf; and a text file renamed to .vcf.
    const program = fileOf('contacts.vcf', bytes([0x4d, 0x5a, 0x90, 0x00]));
    const text = fileOf('contacts.vcf', 'Name,Phone\nAmal,0771234567\n');

    // Act + Assert
    expect(await readGuestFile(program)).toEqual({ kind: 'problem', problem: 'wrongType' });
    expect(await readGuestFile(text)).toEqual({ kind: 'problem', problem: 'wrongType' });
  });

  it('FR-15-AC1 a contacts file with no usable contact says it is empty', async () => {
    // Arrange + Act + Assert
    const file = fileOf('contacts.vcf', 'BEGIN:VCARD\nVERSION:3.0\nEND:VCARD\n');
    expect(await readGuestFile(file)).toEqual({ kind: 'problem', problem: 'empty' });
  });

  it('FR-13-AC3 more than 1,000 contacts are refused, with the count', async () => {
    // Arrange: 1,001 contacts.
    const file = fileOf(
      'contacts.vcf',
      Array.from({ length: 1001 }, (_, i) => card(`Guest ${i}`, '0771234567')).join(''),
    );

    // Act + Assert
    expect(await readGuestFile(file)).toEqual({
      kind: 'problem',
      problem: 'tooManyContacts',
      count: 1001,
    });
  });

  it('FR-14-AC2 contacts files may be up to 20 MB (photos inside), not more', async () => {
    // Arrange: a 6 MB contacts file (one contact with a big photo), and one just over 20 MB.
    const photo = 'A'.repeat(6 * 1024 * 1024);
    const sixMb = fileOf(
      'contacts.vcf',
      `BEGIN:VCARD\nFN:Amal\nPHOTO;ENCODING=b:${photo}\nEND:VCARD\n`,
    );
    const tooBig = fileOf('contacts.vcf', new Uint8Array(MAX_CONTACTS_FILE_BYTES + 1).fill(0x41));

    // Act + Assert: the 6 MB file is read (a CSV that size would be refused); 20 MB + 1 is not.
    expect((await readGuestFile(sixMb)).kind).toBe('contacts');
    expect(await readGuestFile(tooBig)).toEqual({ kind: 'problem', problem: 'contactsTooBig' });
  });
});
