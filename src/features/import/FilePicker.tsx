// FilePicker.tsx: "Choose a CSV, Excel or contacts (.vcf) file" on the Import guests page (F4b,
// FR-14-AC1, AC2 and AC5, FR-15-AC1).
//
// What it shows:
//   1. A file box that accepts .csv, .xlsx and .vcf files, with a hint: up to 5 MB (contacts
//      20 MB), the first sheet of an Excel file, how to export contacts from a phone.
//   2. While the file is read: "Reading the file…".
//   3. A file that can't be used: a clear message under the box (FR-14-AC2), and the box is
//      emptied so the same file can be chosen again after fixing it.
//   4. "Download a sample CSV" (FR-14-AC5, sample-csv.ts).
// A CSV or Excel file goes on to the column choices (onFileRead); a contacts file goes straight
// to the preview (onContactsRead), because its fields are already known.
//
// The file is read in the browser only (file-reader.ts). It is never uploaded.

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MAX_CONTACTS_FILE_BYTES,
  MAX_FILE_BYTES,
  readGuestFile,
  type FileProblem,
  type FileRow,
} from './file-reader';
import { MAX_PASTE_LINES, type PastedRow } from './paste-parser';
import { SAMPLE_CSV_NAME, sampleCsvText } from './sample-csv';

/** The translation key of each file problem's message. */
const PROBLEM_KEYS: Record<FileProblem, string> = {
  tooBig: 'import.file.errors.tooBig',
  empty: 'import.file.errors.empty',
  wrongType: 'import.file.errors.wrongType',
  oldExcel: 'import.file.errors.oldExcel',
  notUtf8: 'import.file.errors.notUtf8',
  unreadable: 'import.file.errors.unreadable',
  contactsTooBig: 'import.file.errors.contactsTooBig',
  tooManyContacts: 'import.file.errors.tooManyContacts',
};

/**
 * Download the sample: make the file in memory, "click" a hidden download link to it, and free
 * the memory a little later (some phones need a moment to start the download).
 */
function downloadSampleCsv(): void {
  // Step 1: the file, in memory.
  const url = URL.createObjectURL(new Blob([sampleCsvText()], { type: 'text/csv;charset=utf-8' }));
  // Step 2: a hidden link that downloads it under its name.
  const link = document.createElement('a');
  link.href = url;
  link.download = SAMPLE_CSV_NAME;
  document.body.append(link);
  link.click();
  link.remove();
  // Step 3: free the memory after the download has started.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

interface FilePickerProps {
  /** A usable CSV or Excel file was read: its name and its non-empty rows. */
  onFileRead: (fileName: string, rows: FileRow[]) => void;
  /** A usable contacts file was read: one preview row per contact. */
  onContactsRead: (rows: PastedRow[]) => void;
}

export function FilePicker({ onFileRead, onContactsRead }: FilePickerProps) {
  const { t } = useTranslation();
  // Ids that tie the hint and the message to the file box, for screen readers.
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // The problem with the last file chosen and its count (null = none), and "reading".
  const [problem, setProblem] = useState<{ problem: FileProblem; count?: number } | null>(null);
  const [reading, setReading] = useState(false);

  /** A file was chosen: read it, then go on or show what's wrong. */
  const chooseFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setProblem(null);
    setReading(true);
    try {
      const result = await readGuestFile(file);
      // Step 1: a usable file goes on.
      if (result.kind === 'ok') {
        onFileRead(file.name, result.rows);
        return;
      }
      if (result.kind === 'contacts') {
        onContactsRead(result.rows);
        return;
      }
      // Step 2: say what's wrong, and empty the box so the fixed file can be chosen again.
      setProblem({ problem: result.problem, count: result.count });
      input.value = '';
    } finally {
      setReading(false);
    }
  };

  const megabytes = MAX_FILE_BYTES / (1024 * 1024);
  return (
    <div className="form">
      <div className="field">
        <label htmlFor={id}>{t('import.file.label')}</label>
        <p id={hintId} className="field__hint">
          {t('import.file.hint', {
            megabytes,
            contactMegabytes: MAX_CONTACTS_FILE_BYTES / (1024 * 1024),
            max: MAX_PASTE_LINES,
          })}
        </p>
        <input
          id={id}
          type="file"
          // What the phone's or computer's file chooser offers. The content is checked again
          // after choosing (file-reader.ts): this list alone is easy to get around.
          accept=".csv,.xlsx,.vcf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/vcard,text/x-vcard"
          onChange={(event) => void chooseFile(event.currentTarget)}
          disabled={reading}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${hintId} ${errorId}` : hintId}
          data-testid="import-file-input"
        />
        {reading && <p role="status">{t('import.file.reading')}</p>}
        {problem && (
          <p id={errorId} className="field__error" data-testid="import-file-error">
            {t(PROBLEM_KEYS[problem.problem], {
              megabytes,
              contactMegabytes: MAX_CONTACTS_FILE_BYTES / (1024 * 1024),
              count: problem.count,
              max: MAX_PASTE_LINES,
            })}
          </p>
        )}
      </div>
      <div>
        <button type="button" className="button" onClick={downloadSampleCsv}>
          {t('import.file.sample')}
        </button>
        <p className="field__hint">{t('import.file.sampleHint')}</p>
      </div>
    </div>
  );
}
