// sample-csv.ts: the sample CSV file the couple can download from "Import guests" (FR-14-AC5).
//
// What is in it (owner decision 2026-12-30, requirements note under FR-14):
//   - the column names the app recognises: Name, Phone, Email, Household, Events
//   - two example rows, a Sinhala and a Tamil name, with the phone written as "07X XXX XXXX".
//     That is NOT a valid number on purpose: if the sample is imported by mistake, its rows are
//     blocked until deleted or unticked, and no made-up number can belong to a real person.
//     The example emails use example.com, a name reserved for examples (it never reaches anyone).
//
// The file is made in the browser when the button is pressed (FilePicker.tsx), not stored on the
// server: the app's offline support answers unknown web addresses with the app itself, which
// could replace a stored file. Its first character is an invisible "byte order mark", so Excel
// opens it as UTF-8 and the Sinhala and Tamil letters show correctly (AC-IMP-5).
// This file only makes the TEXT, so a unit test can check it exactly.

/** The name the downloaded file gets. */
export const SAMPLE_CSV_NAME = 'guest-list-sample.csv';

/** The sample's rows: the column names, then the two examples. */
export const SAMPLE_CSV_ROWS: readonly (readonly string[])[] = [
  ['Name', 'Phone', 'Email', 'Household', 'Events'],
  ['අමල් සිල්වා', '07X XXX XXXX', 'amal@example.com', 'සිල්වා පවුල', 'Wedding'],
  ['கமலா ராஜன்', '07X XXX XXXX', '', 'ராஜன் குடும்பம்', 'Wedding, Homecoming'],
];

/** One cell for a CSV file: in double quotes when it holds a comma, a quote or a new line. */
function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * The sample's text.
 * Out: the byte order mark, then the rows, cells separated by commas, rows by CR LF (what Excel
 *      writes and expects).
 */
export function sampleCsvText(): string {
  return '\uFEFF' + SAMPLE_CSV_ROWS.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
