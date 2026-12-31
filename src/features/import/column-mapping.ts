// column-mapping.ts: which column of the file holds the name, phone, email, household and events
// (F4b, FR-14-AC1 and AC4).
//
// Plain functions with no screen code, so unit tests (Vitest) can check every rule directly:
//   - suggestMapping : guess the columns from the column names ("Name", "Mobile", "E-mail"...)
//   - firstRowIsHeader : guess whether row 1 holds column names or the first guest
//   - columnLabel    : "Column B: Phone", how a column is shown in the choice boxes
//   - rowsFromFile   : turn the file's rows into preview rows, using the chosen columns
//
// Column names are recognised in English, Sinhala and Tamil, ignoring capitals, spaces, dots,
// hyphens and underscores. A guess is only a starting point: the couple can change every choice.

import { MAX_PASTE_LINES, type PastedRow } from './paste-parser';
import type { FileRow } from './file-reader';
import { normalisePhone } from '../../lib/phone';

/** The app's fields a column can be matched to, in the order they are shown. */
export const IMPORT_FIELDS = ['name', 'phone', 'email', 'household', 'events'] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

/** Which column (0 = the first, column A) each field comes from; null = not in the file. */
export type ColumnMapping = Record<ImportField, number | null>;

/** No column chosen for any field. */
export const EMPTY_MAPPING: ColumnMapping = {
  name: null,
  phone: null,
  email: null,
  household: null,
  events: null,
};

/**
 * Column names for each field.
 *   exact    : the whole column name must be one of these ("Phone", "Mobile number").
 *   contains : the column name only needs to CONTAIN one of these ("Guest phone (WhatsApp)").
 * The "contains" check runs in the order of CONTAINS_ORDER, so "Household name" is a household
 * column, not a name column, and "Email" is not taken for a phone column.
 */
const COLUMN_NAMES: Record<ImportField, { exact: string[]; contains: string[] }> = {
  name: {
    exact: ['name', 'names', 'full name', 'fullname', 'guest', 'guest name', 'නම', 'பெயர்'],
    contains: ['name', 'නම', 'பெயர்'],
  },
  phone: {
    exact: ['phone', 'mobile', 'number', 'tel', 'telephone', 'contact', 'whatsapp', 'cell'],
    contains: ['phone', 'mobile', 'whatsapp', 'දුරකථන', 'ජංගම', 'தொலைபேசி', 'கைபேசி'],
  },
  email: {
    exact: ['email', 'e mail', 'mail', 'email address'],
    contains: ['email', 'e mail', 'ඊමේල්', 'විද්‍යුත් තැපෑල', 'மின்னஞ்சல்'],
  },
  household: {
    exact: ['household', 'family', 'group', 'party', 'පවුල', 'குடும்பம்'],
    contains: ['household', 'පවුල', 'குடும்பம்'],
  },
  events: {
    exact: ['event', 'events', 'tag', 'tags', 'invited to', 'functions'],
    contains: ['event', 'tag', 'invited to', 'උත්සව', 'நிகழ்வு'],
  },
};

/** The order of the "contains" check: the most specific words first. */
const CONTAINS_ORDER: readonly ImportField[] = ['household', 'events', 'email', 'phone', 'name'];

/** A column name made comparable: small letters, dots/hyphens/underscores as spaces, one space. */
function comparable(columnName: string): string {
  return columnName
    .toLowerCase()
    .replace(/[-_.:/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Which field a column name is for, or null when it isn't recognised. */
function fieldForColumnName(columnName: string): ImportField | null {
  const text = comparable(columnName);
  if (text === '') return null;
  // Step 1: an exact column name ("Phone").
  for (const field of IMPORT_FIELDS) {
    if (COLUMN_NAMES[field].exact.includes(text)) return field;
  }
  // Step 2: a column name that contains a known word ("Guest phone (WhatsApp)").
  for (const field of CONTAINS_ORDER) {
    if (COLUMN_NAMES[field].contains.some((word) => text.includes(word))) return field;
  }
  return null;
}

/**
 * Guess the columns from the column names (FR-14-AC4).
 * In:  the cells of the first non-empty row.
 * Out: the column for each field: the FIRST column recognised for it, or null.
 */
export function suggestMapping(header: readonly string[]): ColumnMapping {
  const mapping: ColumnMapping = { ...EMPTY_MAPPING };
  header.forEach((columnName, column) => {
    const field = fieldForColumnName(columnName);
    if (field !== null && mapping[field] === null) mapping[field] = column;
  });
  return mapping;
}

/**
 * Guess whether the first row holds column names (true) or already the first guest (false).
 * Column names = at least one of its cells is a recognised column name.
 * ("The first row" = the first row with something in it; empty rows above it are skipped.)
 */
export function firstRowIsHeader(firstRow: readonly string[]): boolean {
  return firstRow.some((cell) => fieldForColumnName(cell) !== null);
}

/**
 * The starting choices when row 1 is NOT column names: the first column with a phone number we
 * accept is the phone, and the first other column with text is the name.
 * In:  the first guest's cells.
 * Out: a mapping with (at most) name and phone chosen.
 */
export function guessFromFirstGuest(cells: readonly string[]): ColumnMapping {
  const phone = cells.findIndex((cell) => normalisePhone(cell).kind === 'ok');
  const name = cells.findIndex((cell, column) => column !== phone && cell.trim() !== '');
  return { ...EMPTY_MAPPING, name: name === -1 ? null : name, phone: phone === -1 ? null : phone };
}

/** A column's letter, as Excel shows it: 0 → "A", 25 → "Z", 26 → "AA". */
export function columnLetter(column: number): string {
  let letters = '';
  for (let rest = column + 1; rest > 0; rest = Math.floor((rest - 1) / 26)) {
    letters = String.fromCharCode(65 + ((rest - 1) % 26)) + letters;
  }
  return letters;
}

/** How many columns the file has (its widest row). */
export function columnCount(rows: readonly FileRow[]): number {
  return rows.reduce((widest, row) => Math.max(widest, row.cells.length), 0);
}

/** Remove extra spaces: none at the ends, one between words (like the paste, FR-13-AC2). */
function tidy(text: string | undefined): string {
  return (text ?? '').replace(/\s+/gu, ' ').trim();
}

/** What turning the file into preview rows gives. */
export type FileRowsResult =
  | { kind: 'ok'; rows: PastedRow[] }
  /** No column chosen for the name (it is the one required field, FR-08-AC1). */
  | { kind: 'noNameColumn' }
  /** No guests left: every row is empty in the chosen columns. */
  | { kind: 'empty' }
  /** More than 1,000 guests: one import holds at most 1,000 (FR-13-AC3, the database's limit). */
  | { kind: 'tooMany'; rowCount: number };

/**
 * Turn the file's rows into preview rows, using the chosen columns.
 * In:  the file's non-empty rows, the chosen columns, and whether row 1 holds column names.
 * Out: one preview row per guest (numbered by its row in the file, so "Row 7" can be found in
 *      Excel), or why there are none to show.
 *      Only the CHOSEN columns are read: other columns (notes, addresses...) are never kept.
 */
export function rowsFromFile(
  fileRows: readonly FileRow[],
  mapping: ColumnMapping,
  hasHeader: boolean,
): FileRowsResult {
  // Step 1: the name column is required.
  if (mapping.name === null) return { kind: 'noNameColumn' };

  // Step 2: the guests: every row after the column names (the first non-empty row).
  const guestRows = hasHeader ? fileRows.slice(1) : fileRows;

  // Step 3: read the chosen cells of each row. A field whose column wasn't chosen stays
  // "undefined", so the preview knows the file has no such column (and shows no box for it).
  const cell = (row: FileRow, column: number | null) =>
    column === null ? undefined : tidy(row.cells[column]);
  const rows: PastedRow[] = [];
  for (const row of guestRows) {
    const read = {
      rowNumber: row.number,
      name: cell(row, mapping.name) ?? '',
      phoneText: cell(row, mapping.phone) ?? '',
      email: cell(row, mapping.email),
      householdName: cell(row, mapping.household),
      eventsText: cell(row, mapping.events),
    };
    // A row with nothing in the chosen columns isn't a guest (e.g. a row with only a note).
    const values = [read.name, read.phoneText, read.email, read.householdName, read.eventsText];
    if (values.some((value) => value !== undefined && value !== '')) rows.push(read);
  }

  // Step 4: nothing left, or too many for one import.
  if (rows.length === 0) return { kind: 'empty' };
  if (rows.length > MAX_PASTE_LINES) return { kind: 'tooMany', rowCount: rows.length };
  return { kind: 'ok', rows };
}
