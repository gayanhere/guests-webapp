// file-reader.ts: read a guest list file the couple chose (F4b, FR-14-AC1 to AC3, FR-15-AC1):
//   - a CSV or Excel file becomes a plain table of text cells (one entry per row of the file, one
//     text per cell), whose columns are matched next;
//   - a contacts file (.vcf) becomes guests straight away (vcard-parser.ts).
//
// What is accepted (FR-14-AC2, security rule 6):
//   - .csv files saved as "CSV UTF-8", up to 5 MB (UTF-8 keeps Sinhala and Tamil letters, AC-IMP-5)
//   - .xlsx Excel files, up to 5 MB (only the FIRST sheet is read)
//   - .vcf contacts files, up to 20 MB: phones put contact PHOTOS inside these files, which makes
//     them big even though the photos are skipped (FR-15-AC3)
// The file NAME is not trusted on its own: the content is checked too, so an .exe or a Word file
// renamed to "guests.csv", "guests.xlsx" or "contacts.vcf" is refused.
//
// The file is read only here, in the couple's own browser. It is never uploaded anywhere: only the
// rows the couple imports are saved, through the import_guests database function.
//
// This file only READS cells. Which column is the name, phone and so on is chosen next
// (column-mapping.ts), and every row is then checked in the preview (import-rules.ts).

import { MAX_PASTE_LINES, type PastedRow } from './paste-parser';
import { contactRows, parseVcards } from './vcard-parser';

/** The biggest CSV or Excel file accepted: 5 MB (FR-14-AC2). */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** The biggest contacts file (.vcf) accepted: 20 MB (photos inside make these files big). */
export const MAX_CONTACTS_FILE_BYTES = 20 * 1024 * 1024;

/** One non-empty row of the file. */
export interface FileRow {
  /** The row's number in the file, from 1 (row 1 = the first row, the column names if any). */
  number: number;
  /** The row's cells, left to right, as text ('' for an empty cell). */
  cells: string[];
}

/** Why a file can't be used. Each one has its own message on the screen. */
export type FileProblem =
  /** Over 5 MB. */
  | 'tooBig'
  /** No rows with anything in them. */
  | 'empty'
  /** Not a .csv or .xlsx file (by its name or by its content). */
  | 'wrongType'
  /** An old Excel file (.xls): it must be saved as .xlsx or CSV first. */
  | 'oldExcel'
  /** A CSV file that isn't UTF-8 (Sinhala and Tamil letters would be lost): save as CSV UTF-8. */
  | 'notUtf8'
  /** Looked like an Excel file, but it couldn't be read (damaged, or not really a spreadsheet). */
  | 'unreadable'
  /** A contacts file over 20 MB. */
  | 'contactsTooBig'
  /** A contacts file with more than 1,000 contacts (one import holds at most 1,000). */
  | 'tooManyContacts';

/**
 * What reading a file gives:
 *   'ok'       : a CSV / Excel file's rows (its columns are matched next);
 *   'contacts' : a contacts file's guests, ready for the preview;
 *   'problem'  : why it can't be used (count = how many contacts, for 'tooManyContacts').
 */
export type FileReadResult =
  | { kind: 'ok'; rows: FileRow[] }
  | { kind: 'contacts'; rows: PastedRow[] }
  | { kind: 'problem'; problem: FileProblem; count?: number };

// The first bytes ("magic numbers") that say what a file really is.
// .xlsx files are ZIP archives, which always start with "PK" then 3, 4.
const ZIP_START = [0x50, 0x4b, 0x03, 0x04];
// Old .xls files (and old Word .doc files) start with these 8 bytes.
const OLD_OFFICE_START = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
// A text file saved as UTF-16 ("Unicode text" in Excel) starts with FF FE or FE FF.
const UTF16_STARTS = [
  [0xff, 0xfe],
  [0xfe, 0xff],
];

/**
 * Read a contacts file's bytes (FR-15-AC1).
 * In:  the bytes of a file named .vcf.
 * Out: one guest per contact, or 'wrongType' / 'empty' / 'tooManyContacts'.
 */
function readVcf(bytes: Uint8Array): FileReadResult {
  // Step 1: phones save contacts as UTF-8. A wrong byte shows as "?" in the preview instead of
  // stopping (the couple can correct the name there). The invisible first mark is removed.
  const text = new TextDecoder('utf-8').decode(bytes);
  // Step 2: a contacts file starts with "BEGIN:VCARD" (any capitals, maybe after spaces).
  if (!/^\s*BEGIN:VCARD/i.test(text)) return { kind: 'problem', problem: 'wrongType' };
  // Step 3: the contacts, then the guests.
  const contacts = parseVcards(text);
  if (contacts.length === 0) return { kind: 'problem', problem: 'empty' };
  if (contacts.length > MAX_PASTE_LINES) {
    return { kind: 'problem', problem: 'tooManyContacts', count: contacts.length };
  }
  return { kind: 'contacts', rows: contactRows(contacts) };
}

/** Whether the bytes start with the given bytes. */
function startsWith(bytes: Uint8Array, start: readonly number[]): boolean {
  return start.every((value, index) => bytes[index] === value);
}

/** The file name's ending in small letters, without the dot ("Guests.XLSX" → "xlsx"). */
function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  return dot === -1 ? '' : fileName.slice(dot + 1).toLowerCase();
}

/** One cell from Excel as text. Excel can hold numbers, dates and true/false as well as text. */
function cellText(value: string | number | boolean | Date | null): string {
  // An empty cell.
  if (value === null) return '';
  // A date: shown as 2026-12-30 (without the time).
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  // A number: written out in full. Excel keeps phone numbers typed as numbers WITHOUT their
  // leading 0 (0771234567 becomes 771234567); lib/phone.ts accepts that form (FR-14-AC3).
  return String(value);
}

/** Keep only rows with something in them, numbered by their place in the file (from 1). */
function nonEmptyRows(table: readonly string[][]): FileRow[] {
  const rows: FileRow[] = [];
  table.forEach((cells, index) => {
    if (cells.some((cell) => cell.trim() !== '')) rows.push({ number: index + 1, cells });
  });
  return rows;
}

/**
 * Read a CSV file's bytes.
 * In:  the bytes of a file named .csv.
 * Out: its non-empty rows, or 'wrongType' / 'notUtf8'.
 */
async function readCsv(bytes: Uint8Array): Promise<FileReadResult> {
  // Step 1: UTF-16 text (Excel's "Unicode text"): not CSV UTF-8, say how to save it.
  if (UTF16_STARTS.some((start) => startsWith(bytes, start))) {
    return { kind: 'problem', problem: 'notUtf8' };
  }
  // Step 2: a text file never contains a zero byte; programs, images and the like do.
  if (bytes.includes(0)) return { kind: 'problem', problem: 'wrongType' };

  // Step 3: read the bytes as UTF-8. "fatal" makes it fail on bytes that aren't UTF-8 (a CSV saved
  // in an older Windows encoding), instead of quietly showing "?" for Sinhala and Tamil letters.
  // "ignoreBOM: false" removes the invisible mark Excel puts at the start of a CSV UTF-8 file.
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    return { kind: 'problem', problem: 'notUtf8' };
  }

  // Step 4: split it into rows and cells with PapaParse (loaded only when a CSV is chosen, so the
  // app's first download stays small). PapaParse finds the separator itself: commas, or the
  // semicolons or Tabs some versions of Excel use. Quoted cells may contain commas and new lines.
  const { default: Papa } = await import('papaparse');
  // Step 4a: find the separator from the first non-empty rows. (Empty rows would spoil the
  // guess, so they are skipped for this step only.)
  const { delimiter } = Papa.parse<string[]>(text, { preview: 20, skipEmptyLines: 'greedy' }).meta;
  // Step 4b: read every row with that separator, empty rows included, so each row keeps its
  // number in the file (nonEmptyRows removes the empty ones afterwards).
  const parsed = Papa.parse<string[]>(text, { delimiter, skipEmptyLines: false });
  // Small mistakes (e.g. a missing closing quote) are not fatal: the rows that were read are
  // shown in the preview, where the couple can see and fix them.
  return { kind: 'ok', rows: nonEmptyRows(parsed.data) };
}

/**
 * Read an Excel (.xlsx) file's bytes: the FIRST sheet only.
 * In:  the bytes of a file that starts like an .xlsx file.
 * Out: its non-empty rows, or 'unreadable'.
 */
async function readXlsx(bytes: Uint8Array): Promise<FileReadResult> {
  try {
    // Step 1: load the Excel reader only now (it is not part of the app's first download).
    // "universal-single-thread" reads the file on the page itself. The other versions of the
    // library start a helper ("worker") from a blob: address, which our security policy (CSP,
    // public/_headers) blocks on purpose.
    const { readSheet } = await import('read-excel-file/universal-single-thread');
    // Step 2: read the first sheet, then turn every cell into text.
    const sheet = await readSheet(bytes);
    return { kind: 'ok', rows: nonEmptyRows(sheet.map((row) => row.map(cellText))) };
  } catch {
    // A damaged file, or a different kind of ZIP file (e.g. a Word .docx renamed to .xlsx).
    // The reason is not logged: it could contain guest details (security rule 7).
    return { kind: 'problem', problem: 'unreadable' };
  }
}

/**
 * Read a guest list file.
 * In:  the file the couple chose.
 * Out: { kind: 'ok', rows } with a CSV / Excel file's non-empty rows, { kind: 'contacts', rows }
 *      with a contacts file's guests, or { kind: 'problem', problem }.
 */
export async function readGuestFile(file: File): Promise<FileReadResult> {
  // Step 1: the size, before reading anything (FR-14-AC2): 20 MB for contacts, else 5 MB.
  const extension = extensionOf(file.name);
  if (extension === 'vcf' && file.size > MAX_CONTACTS_FILE_BYTES) {
    return { kind: 'problem', problem: 'contactsTooBig' };
  }
  if (extension !== 'vcf' && file.size > MAX_FILE_BYTES) {
    return { kind: 'problem', problem: 'tooBig' };
  }
  if (file.size === 0) return { kind: 'problem', problem: 'empty' };

  // Step 2: the content's first bytes.
  const bytes = new Uint8Array(await file.arrayBuffer());

  // Step 3: an old Excel file, by name or by content: say how to save it instead.
  if (extension === 'xls' || startsWith(bytes, OLD_OFFICE_START)) {
    return { kind: 'problem', problem: 'oldExcel' };
  }

  // Step 4: the name and the content must agree. A ZIP file must be named .xlsx; a .csv must not
  // be a ZIP file; a .vcf must start with BEGIN:VCARD. Anything else (.exe, .docx, .pdf...) is
  // refused.
  const isZip = startsWith(bytes, ZIP_START);
  let result: FileReadResult;
  if (extension === 'xlsx' && isZip) result = await readXlsx(bytes);
  else if (extension === 'csv' && !isZip) result = await readCsv(bytes);
  else if (extension === 'vcf') return readVcf(bytes);
  else return { kind: 'problem', problem: 'wrongType' };

  // Step 5: a file with no rows in it.
  if (result.kind === 'ok' && result.rows.length === 0)
    return { kind: 'problem', problem: 'empty' };
  return result;
}
