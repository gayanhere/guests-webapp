// ImportGuestsPage.tsx: the "Import guests" page (/guests/import): paste a list (F4a, FR-13),
// upload a CSV / Excel / contacts file (F4b, FR-14, FR-15), or pick from the phone's contacts
// (F4b, FR-16, Chrome on Android only).
//
// First the couple chooses how; paste is the starting choice. "Pick from your phone's contacts"
// is offered only where the phone supports it; elsewhere the choice's hint suggests exporting
// the contacts as a .vcf file instead (FR-16-AC2). Then, on the same page:
//   Paste:
//     1. A big box where the couple pastes a list, one guest per line (FR-13-AC1), and "Show
//        preview". Empty lines and extra spaces are ignored (FR-13-AC2); at most 1,000 lines
//        (FR-13-AC3). Nothing pasted, or too many lines → a message under the box.
//   File:
//     1. Choose the file (FilePicker.tsx), or download the sample CSV.
//     2. CSV / Excel only: match the columns (ColumnChoices.tsx), with the page's guess filled in.
//        A contacts file skips this: its fields are already known.
//   Phone's contacts:
//     1. "Pick from contacts" (ContactPicker.tsx) opens the phone's picker.
//   All:
//     3. The preview (ImportPreview.tsx): check, correct and choose, then Import. The back button
//        returns to where the rows came from: the paste box (text kept), the column choices
//        (choices kept), the file box, or the contact picker.
// Nothing is saved until Import is pressed in the preview (AC-IMP-2).
//
// The pasted text and the file stay in the browser: they are never sent anywhere as they are.
// Only the rows the couple imports are saved, through the import_guests database function.

import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '../../components/FormAlert';
import { ChoiceField } from '../../components/ChoiceField';
import { useEvents } from '../events/events-api';
import { useGuests } from '../guests/guests-api';
import { MAX_PASTE_LINES, parsePastedList, type PastedRow } from './paste-parser';
import { ImportPreview } from './ImportPreview';
import { FilePicker } from './FilePicker';
import { ContactPicker } from './ContactPicker';
import { contactPickerSupported } from './contact-picker';
import { ColumnChoices } from './ColumnChoices';
import {
  EMPTY_MAPPING,
  firstRowIsHeader,
  guessFromFirstGuest,
  suggestMapping,
  type ColumnMapping,
} from './column-mapping';
import type { FileRow } from './file-reader';

/** How the couple adds the guests. */
type ImportMethod = 'paste' | 'file' | 'contacts';

/** Where the preview's rows came from (it decides the back button). */
type RowSource = 'paste' | 'table' | 'contactsFile' | 'picker';

/** The back button's text for each source. */
const BACK_LABELS: Record<RowSource, string> = {
  paste: 'import.preview.back',
  table: 'import.preview.backToColumns',
  contactsFile: 'import.preview.backToFile',
  picker: 'import.preview.backToPicker',
};

export function ImportGuestsPage() {
  const { t } = useTranslation();
  const guests = useGuests();
  const events = useEvents();

  // The text in the paste box (kept when coming back from the preview).
  const [text, setText] = useState('');
  // The message under the paste box: a translation key and its values (null = none).
  const [pasteError, setPasteError] = useState<{ key: string; count?: number } | null>(null);
  // Paste or file (paste to start with).
  const [method, setMethod] = useState<ImportMethod>('paste');
  // The rows shown in the preview (null = not at the preview yet), and where they came from.
  const [pasted, setPasted] = useState<PastedRow[] | null>(null);
  const [source, setSource] = useState<RowSource>('paste');
  // Whether "Pick from your phone's contacts" can be offered (checked once).
  const [canPickContacts] = useState(contactPickerSupported);

  /** Rows are ready: show them in the preview, remembering where they came from. */
  const showRows = (rows: PastedRow[], from: RowSource) => {
    setSource(from);
    setPasted(rows);
  };
  // File only: the file read (null = none chosen yet), and the column choices.
  const [file, setFile] = useState<{ name: string; rows: FileRow[] } | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_MAPPING);
  const [hasHeader, setHasHeader] = useState(true);

  /**
   * A usable file was read: guess whether its first row holds column names, then guess the
   * columns (from the column names, or else from the first guest's cells, FR-14-AC4).
   */
  const fileRead = (name: string, rows: FileRow[]) => {
    const firstCells = rows[0]?.cells ?? [];
    const header = firstRowIsHeader(firstCells);
    setHasHeader(header);
    setMapping(header ? suggestMapping(firstCells) : guessFromFirstGuest(firstCells));
    setFile({ name, rows });
  };

  /** "Show preview" pressed: read the paste, then show the preview or say what's wrong. */
  const showPreview = (event: React.FormEvent) => {
    event.preventDefault();
    const result = parsePastedList(text);
    if (result.kind === 'empty') {
      setPasteError({ key: 'import.paste.empty' });
      document.getElementById('import-paste')?.focus();
      return;
    }
    if (result.kind === 'tooMany') {
      setPasteError({ key: 'import.paste.tooMany', count: result.lineCount });
      document.getElementById('import-paste')?.focus();
      return;
    }
    setPasteError(null);
    showRows(result.rows, 'paste');
  };

  const loaded = guests.isSuccess && events.isSuccess;
  const pasteErrorText = pasteError
    ? t(pasteError.key, { count: pasteError.count, max: MAX_PASTE_LINES })
    : undefined;

  return (
    <>
      <h1>{t('import.title')}</h1>

      {/* Loading, or what to show when loading failed. */}
      {(guests.isPending || events.isPending) && <p role="status">{t('guests.loading')}</p>}
      {(guests.isError || events.isError) && (
        <>
          <FormAlert message={t('guests.loadError')} />
          <div className="actions">
            <button
              type="button"
              className="button"
              onClick={() => void Promise.all([guests.refetch(), events.refetch()])}
            >
              {t('guests.retry')}
            </button>
          </div>
        </>
      )}

      {/* How: paste, file or contacts (not shown once a file was chosen or the preview is open). */}
      {loaded && pasted === null && file === null && (
        <ChoiceField
          id="import-method"
          legend={t('import.method.legend')}
          // Without a contact picker (iPhone, computers), the hint suggests a contacts file.
          hint={canPickContacts ? undefined : t('import.method.noPickerHint')}
          options={[
            { value: 'paste', label: t('import.method.paste') },
            { value: 'file', label: t('import.method.file') },
            ...(canPickContacts ? [{ value: 'contacts', label: t('import.method.contacts') }] : []),
          ]}
          value={method}
          onChange={(value) => setMethod(value as ImportMethod)}
        />
      )}

      {/* Paste, stage 1: the paste box. */}
      {loaded && pasted === null && method === 'paste' && (
        // noValidate: our own (translated) messages instead of the browser's English ones.
        <form noValidate onSubmit={showPreview} className="form">
          <div className="field">
            <label htmlFor="import-paste">{t('import.paste.label')}</label>
            <p id="import-paste-hint" className="field__hint">
              {t('import.paste.hint', { max: MAX_PASTE_LINES })}
            </p>
            <textarea
              id="import-paste"
              rows={10}
              // "off": a long line is not folded onto two lines, so one line always looks like
              // one guest (the box scrolls sideways instead).
              wrap="off"
              value={text}
              onChange={(event) => setText(event.target.value)}
              // Names and numbers: no spelling marks or automatic capitals from the phone.
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              aria-invalid={pasteErrorText ? true : undefined}
              aria-describedby={
                pasteErrorText ? 'import-paste-hint import-paste-error' : 'import-paste-hint'
              }
            />
            {pasteErrorText && (
              <p id="import-paste-error" className="field__error" data-testid="import-paste-error">
                {pasteErrorText}
              </p>
            )}
          </div>
          <div className="actions">
            <button
              type="submit"
              className="button button--primary"
              data-testid="import-show-preview"
            >
              {t('import.paste.preview')}
            </button>
            <Link to="/guests" className="button">
              {t('import.cancel')}
            </Link>
          </div>
        </form>
      )}

      {/* File, stage 1: choose the file (or download the sample). */}
      {loaded && pasted === null && method === 'file' && file === null && (
        <>
          <FilePicker
            onFileRead={fileRead}
            onContactsRead={(rows) => showRows(rows, 'contactsFile')}
          />
          <div className="actions">
            <Link to="/guests" className="button">
              {t('import.cancel')}
            </Link>
          </div>
        </>
      )}

      {/* File, stage 2: match the columns. */}
      {loaded && pasted === null && method === 'file' && file !== null && (
        <ColumnChoices
          fileName={file.name}
          rows={file.rows}
          mapping={mapping}
          hasHeader={hasHeader}
          onChange={(nextMapping, nextHasHeader) => {
            setMapping(nextMapping);
            setHasHeader(nextHasHeader);
          }}
          onPreview={(rows) => showRows(rows, 'table')}
          onChooseAnother={() => setFile(null)}
        />
      )}

      {/* Phone's contacts, stage 1: the picker button (only offered where supported). */}
      {loaded && pasted === null && method === 'contacts' && (
        <>
          <ContactPicker onPicked={(rows) => showRows(rows, 'picker')} />
          <div className="actions">
            <Link to="/guests" className="button">
              {t('import.cancel')}
            </Link>
          </div>
        </>
      )}

      {/* The preview (the last stage of every method). */}
      {loaded && pasted !== null && (
        <ImportPreview
          pasted={pasted}
          guests={guests.data}
          events={events.data}
          backLabel={t(BACK_LABELS[source])}
          onBack={() => setPasted(null)}
        />
      )}
    </>
  );
}
