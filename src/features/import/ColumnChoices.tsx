// ColumnChoices.tsx: "Match your columns" on the Import guests page (F4b, FR-14-AC1, AC4).
//
// What it shows, top to bottom:
//   1. The file's name and how many rows it has.
//   2. "The first row has column names" (ticked when the first non-empty row looks like column
//      names).
//   3. One choice box per field: Name (required), Phone number, Email, Household, Events. Each
//      lists the file's columns ("Column B: Mobile") and "Not in the file". The page's guess comes
//      first (column-mapping.ts); the couple can change every one. Under each box: the value the
//      FIRST guest has in that column, so a wrong choice is easy to spot.
//   4. "Show preview" (on to the preview, ImportPreview.tsx) and "Choose another file".
//      No name column, no guests, or more than 1,000 guests → a message, and no preview.
// Only the chosen columns are read into the preview: other columns are never kept.

import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '../../components/FormAlert';
import {
  IMPORT_FIELDS,
  columnCount,
  columnLetter,
  rowsFromFile,
  type ColumnMapping,
  type ImportField,
} from './column-mapping';
import type { FileRow } from './file-reader';
import { MAX_PASTE_LINES, type PastedRow } from './paste-parser';

/** The longest bit of a cell shown in a choice box, so a long cell doesn't stretch the screen. */
const SHOWN_CELL_LENGTH = 30;

/** A cell shortened for showing: at most SHOWN_CELL_LENGTH characters, then "…". */
function shortened(text: string): string {
  const tidy = text.replace(/\s+/gu, ' ').trim();
  return tidy.length > SHOWN_CELL_LENGTH ? `${tidy.slice(0, SHOWN_CELL_LENGTH)}…` : tidy;
}

interface ColumnChoicesProps {
  /** The chosen file's name (shown as typed, never as HTML). */
  fileName: string;
  /** The file's non-empty rows. */
  rows: readonly FileRow[];
  /** The column chosen for each field (kept by the page, so "back" from the preview keeps it). */
  mapping: ColumnMapping;
  /** Whether the first non-empty row holds column names. */
  hasHeader: boolean;
  /** A choice changed. */
  onChange: (mapping: ColumnMapping, hasHeader: boolean) => void;
  /** "Show preview" pressed and the rows are fine: on to the preview. */
  onPreview: (rows: PastedRow[]) => void;
  /** "Choose another file" pressed. */
  onChooseAnother: () => void;
}

export function ColumnChoices({
  fileName,
  rows,
  mapping,
  hasHeader,
  onChange,
  onPreview,
  onChooseAnother,
}: ColumnChoicesProps) {
  const { t } = useTranslation();
  const nameBoxRef = useRef<HTMLSelectElement>(null);
  // The message under the choices (a translation key and its count), or null.
  const [message, setMessage] = useState<{ key: string; count?: number } | null>(null);

  // The column names' row (the first non-empty row, when it has column names) and the first
  // guest's row.
  const headerRow = hasHeader ? rows[0] : undefined;
  const firstGuest = hasHeader ? rows[1] : rows[0];
  const columns = Array.from({ length: columnCount(rows) }, (_, column) => column);

  /** How a column is shown in the boxes: "Column B: Mobile", or the first guest's value. */
  const columnText = (column: number) => {
    const shown = shortened((headerRow ?? firstGuest)?.cells[column] ?? '');
    return t('import.columns.column', { letter: columnLetter(column), text: shown || '—' });
  };

  /** One field's box changed. */
  const chooseColumn = (field: ImportField, value: string) => {
    setMessage(null);
    onChange({ ...mapping, [field]: value === '' ? null : Number(value) }, hasHeader);
  };

  /** "Show preview" pressed: read the chosen columns, then show the preview or what's wrong. */
  const showPreview = (event: React.FormEvent) => {
    event.preventDefault();
    const result = rowsFromFile(rows, mapping, hasHeader);
    if (result.kind === 'ok') {
      onPreview(result.rows);
      return;
    }
    if (result.kind === 'noNameColumn') {
      setMessage({ key: 'import.columns.errors.noName' });
      nameBoxRef.current?.focus();
    } else if (result.kind === 'empty') {
      setMessage({ key: 'import.columns.errors.empty' });
    } else {
      setMessage({ key: 'import.columns.errors.tooMany', count: result.rowCount });
    }
  };

  return (
    // noValidate: our own (translated) messages instead of the browser's English ones.
    <form noValidate onSubmit={showPreview} className="form" data-testid="import-columns">
      <h2>{t('import.columns.title')}</h2>
      {/* The file name is shown as plain text, never as HTML. */}
      <p data-testid="import-file-summary">
        {t('import.columns.fileSummary', { name: fileName, count: rows.length })}
      </p>

      {/* 2. Row 1: column names, or the first guest? */}
      <label className="checkbox">
        <input
          type="checkbox"
          checked={hasHeader}
          onChange={(event) => {
            setMessage(null);
            onChange(mapping, event.target.checked);
          }}
        />
        <span>{t('import.columns.hasHeader')}</span>
      </label>

      {/* 3. One box per field. */}
      {IMPORT_FIELDS.map((field) => {
        const boxId = `import-column-${field}`;
        const chosen = mapping[field];
        const example = chosen === null ? '' : shortened(firstGuest?.cells[chosen] ?? '');
        const noNameError = field === 'name' && message?.key === 'import.columns.errors.noName';
        return (
          <div className="field" key={field}>
            <label htmlFor={boxId}>{t(`import.columns.fields.${field}`)}</label>
            <select
              id={boxId}
              ref={field === 'name' ? nameBoxRef : undefined}
              value={chosen === null ? '' : String(chosen)}
              onChange={(event) => chooseColumn(field, event.target.value)}
              aria-describedby={`${boxId}-example`}
              aria-invalid={noNameError ? true : undefined}
            >
              <option value="">{t('import.columns.notInFile')}</option>
              {columns.map((column) => (
                <option key={column} value={String(column)}>
                  {columnText(column)}
                </option>
              ))}
            </select>
            <p id={`${boxId}-example`} className="field__hint" data-testid={`${boxId}-example`}>
              {chosen === null
                ? t('import.columns.notUsed')
                : t('import.columns.example', { value: example || '—' })}
            </p>
          </div>
        );
      })}

      {/* 4. Show preview, or choose another file. */}
      <FormAlert
        message={message ? t(message.key, { count: message.count, max: MAX_PASTE_LINES }) : null}
      />
      <div className="actions">
        <button type="submit" className="button button--primary" data-testid="import-file-preview">
          {t('import.paste.preview')}
        </button>
        <button type="button" className="button" onClick={onChooseAnother}>
          {t('import.columns.chooseAnother')}
        </button>
      </div>
    </form>
  );
}
