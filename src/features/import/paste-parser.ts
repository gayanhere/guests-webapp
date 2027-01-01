// paste-parser.ts: turn a pasted list (from WhatsApp notes, a document or a spreadsheet) into
// rows of "name" and "phone", one guest per line (FR-13-AC1, FR-13-AC2).
//
// What a line may look like (FR-13-AC1):
//   Amal Silva, 077 123 4567      → name "Amal Silva", phone "077 123 4567"
//   Amal Silva 0771234567         → the same, without the comma
//   Amal Silva                    → a name only (no phone)
//   Amal Silva<Tab>0771234567     → copied out of a spreadsheet (cells are separated by Tabs)
//   1. Amal Silva 0771234567      → numbering or a bullet (1. 1) - * •) at the start is removed
// Empty lines are skipped, and extra spaces are removed (FR-13-AC2).
//
// This file only SPLITS the text. Whether a phone number is valid, a name is missing, or a
// number is already on the list is decided afterwards (import-rules.ts), so the couple sees
// every problem in the preview instead of lines disappearing.

/** The most lines one paste may have (FR-13-AC3; the database refuses more than 1,000 rows). */
export const MAX_PASTE_LINES = 1000;

/**
 * One guest read from the paste (or from a file or the phone's contacts, F4b), before any checks.
 * email, householdName and eventsText come from a CSV / Excel file, only when the couple chose a
 * column for them (column-mapping.ts); email also comes with contacts. "undefined" = the import
 * has no such column, so the preview shows no box for it; '' = the column exists but this row's
 * cell is empty.
 */
export interface PastedRow {
  /**
   * The row's number, shown as "Row 3". Paste: the line among the NON-empty lines, from 1.
   * File: the row's number in the file, so the couple can find it in Excel.
   */
  rowNumber: number;
  /** The name, with extra spaces removed. Can be '' when the line held only a number. */
  name: string;
  /** The phone number as written (not yet checked or converted). '' when there is none. */
  phoneText: string;
  /** File or contacts only: the email address as written. */
  email?: string;
  /** File only: the household's name as written (FR-09; owner decision 2026-12-30). */
  householdName?: string;
  /** File only: the event names as written, e.g. "Wedding, Homecoming". */
  eventsText?: string;
  /**
   * Contacts only (F4b step 3, FR-15-AC2): every number of a contact with two or more, so the
   * couple can choose which one to use. phoneText holds the pre-selected one (the mobile).
   */
  phoneOptions?: string[];
}

/** What reading the paste gives: the rows, or why they can't be shown. */
export type PasteResult =
  | { kind: 'ok'; rows: PastedRow[] }
  /** Nothing but empty lines or spaces. */
  | { kind: 'empty' }
  /** More than MAX_PASTE_LINES non-empty lines. */
  | { kind: 'tooMany'; lineCount: number };

// Numbering or a bullet at the start of a line: "1. ", "12) ", "- ", "* ", "• ".
// The space after it is required, so a name that simply starts with a number is left alone.
const LIST_MARKER = /^(?:\d{1,4}[.)]|[-*•])\s+/u;

// A phone number at the END of a line: an optional "+", then digits, possibly with spaces,
// hyphens, dots or brackets between them, ending in a digit. Before it there may be a comma,
// semicolon or colon. At least 3 digits are needed, so "Room 2" is not mistaken for a number.
const TRAILING_PHONE = /^(.*?)[\s,;:]*(\+?\(?\d[\d\s\-.()]*\d)$/u;

// Any run of white space (spaces, Tabs, the "non-breaking" space phones sometimes paste).
const SPACES = /\s+/gu;

/** Remove extra spaces: none at the ends, one between words (FR-13-AC2). */
function tidy(text: string): string {
  return text.replace(SPACES, ' ').trim();
}

/** Remove commas, semicolons and colons left at the end of a name ("Amal Silva," → "Amal Silva"). */
function withoutTrailingPunctuation(name: string): string {
  return name.replace(/[\s,;:]+$/u, '');
}

/** How many digits a piece of text has. */
function digitCount(text: string): number {
  return text.replace(/\D/g, '').length;
}

/**
 * Split one line into a name and a phone.
 * In:  one non-empty line, as pasted.
 * Out: { name, phoneText }, both tidied ('' when missing).
 */
export function splitLine(line: string): { name: string; phoneText: string } {
  // Step 1: a line copied out of a spreadsheet has Tabs between the cells: first cell = name,
  // second cell = phone. (Other cells are ignored; files with more columns come in F4b.)
  if (line.includes('\t')) {
    const [first = '', second = ''] = line.split('\t');
    return { name: tidy(first).replace(LIST_MARKER, ''), phoneText: tidy(second) };
  }

  // Step 2: remove extra spaces and any numbering or bullet at the start.
  const text = tidy(line).replace(LIST_MARKER, '');

  // Step 3: a phone number at the end of the line (with at least 3 digits) is the phone; the
  // rest is the name.
  const match = TRAILING_PHONE.exec(text);
  if (match && digitCount(match[2] ?? '') >= 3) {
    return {
      name: withoutTrailingPunctuation(tidy(match[1] ?? '')),
      phoneText: tidy(match[2] ?? ''),
    };
  }

  // Step 4: no phone number at the end: the whole line is the name.
  return { name: withoutTrailingPunctuation(text), phoneText: '' };
}

/**
 * Read a whole paste.
 * In:  the text from the paste box.
 * Out: the rows (one per non-empty line, numbered from 1), or 'empty', or 'tooMany'.
 */
export function parsePastedList(text: string): PasteResult {
  // Step 1: one line per guest. "\r\n" (Windows) and "\r" (old Mac) line ends work too.
  // Lines with only spaces count as empty and are skipped (FR-13-AC2).
  const lines = text.split(/\r\n|\r|\n/).filter((line) => line.trim() !== '');

  // Step 2: nothing to read, or too much.
  if (lines.length === 0) return { kind: 'empty' };
  if (lines.length > MAX_PASTE_LINES) return { kind: 'tooMany', lineCount: lines.length };

  // Step 3: split every line into name and phone.
  return {
    kind: 'ok',
    rows: lines.map((line, index) => ({ rowNumber: index + 1, ...splitLine(line) })),
  };
}
