// ImportGuestsPage.tsx: the "Import guests" page (/guests/import), F4a paste a list (FR-13).
//
// Two stages on one page:
//   1. Paste: a big box where the couple pastes a list, one guest per line (FR-13-AC1), and
//      "Show preview". Empty lines and extra spaces are ignored (FR-13-AC2); at most 1,000 lines
//      (FR-13-AC3). Nothing pasted, or too many lines → a message under the box.
//   2. Preview (ImportPreview.tsx): check, correct and choose, then Import. "Change the pasted
//      list" comes back to stage 1 with the text still in the box.
// Nothing is saved until Import is pressed in the preview (AC-IMP-2).
//
// The pasted text stays in the browser: it is never sent anywhere as it is. Only the rows the
// couple imports are saved, through the import_guests database function.

import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '../../components/FormAlert';
import { useEvents } from '../events/events-api';
import { useGuests } from '../guests/guests-api';
import { MAX_PASTE_LINES, parsePastedList, type PastedRow } from './paste-parser';
import { ImportPreview } from './ImportPreview';

export function ImportGuestsPage() {
  const { t } = useTranslation();
  const guests = useGuests();
  const events = useEvents();

  // The text in the paste box (kept when coming back from the preview).
  const [text, setText] = useState('');
  // The message under the paste box: a translation key and its values (null = none).
  const [pasteError, setPasteError] = useState<{ key: string; count?: number } | null>(null);
  // The rows read from the paste while the preview is shown (null = the paste stage).
  const [pasted, setPasted] = useState<PastedRow[] | null>(null);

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
    setPasted(result.rows);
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

      {/* Stage 1: paste. */}
      {loaded && pasted === null && (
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

      {/* Stage 2: the preview. */}
      {loaded && pasted !== null && (
        <ImportPreview
          pasted={pasted}
          guests={guests.data}
          events={events.data}
          onBack={() => setPasted(null)}
        />
      )}
    </>
  );
}
