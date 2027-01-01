// ContactPicker.tsx: "Pick from contacts" on the Import guests page, Chrome on Android only
// (F4b, FR-16-AC1, AC3).
//
// What it shows: a short explanation (only the contacts you tick are shared) and the button
// "Pick from contacts". Tapping it opens the phone's own contact picker (contact-picker.ts).
// The ticked contacts go to the preview (onPicked). Closing the picker without ticking anyone
// changes nothing. If the phone refuses (e.g. the permission was blocked) a message says so.
// The page only offers this where the phone supports it (ImportGuestsPage.tsx).

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { contactRows } from './vcard-parser';
import { pickContacts } from './contact-picker';
import { MAX_PASTE_LINES, type PastedRow } from './paste-parser';

interface ContactPickerProps {
  /** Contacts were ticked: one preview row per contact. */
  onPicked: (rows: PastedRow[]) => void;
}

export function ContactPicker({ onPicked }: ContactPickerProps) {
  const { t } = useTranslation();
  // The message under the button (a translation key and its count), and "busy".
  const [message, setMessage] = useState<{ key: string; count?: number } | null>(null);
  const [busy, setBusy] = useState(false);

  /** The button was tapped: open the phone's picker, then go on or say what's wrong. */
  const pick = async () => {
    setMessage(null);
    setBusy(true);
    try {
      const contacts = await pickContacts();
      // Step 1: closed without ticking anyone: stay here, nothing to say.
      if (contacts.length === 0) return;
      // Step 2: more than one import holds.
      if (contacts.length > MAX_PASTE_LINES) {
        setMessage({ key: 'import.contacts.tooMany', count: contacts.length });
        return;
      }
      onPicked(contactRows(contacts));
    } catch {
      // The phone refused (blocked permission, or the picker was already open). The reason is
      // not logged: it could contain contact details (security rule 7).
      setMessage({ key: 'import.contacts.error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="form">
      <p className="field__hint" id="import-contacts-hint">
        {t('import.contacts.hint')}
      </p>
      <div>
        <button
          type="button"
          className="button button--primary"
          onClick={() => void pick()}
          disabled={busy}
          aria-describedby="import-contacts-hint"
          data-testid="import-pick-contacts"
        >
          {t('import.contacts.pick')}
        </button>
      </div>
      {message && (
        <p className="field__error" role="alert" data-testid="import-contacts-error">
          {t(message.key, { count: message.count, max: MAX_PASTE_LINES })}
        </p>
      )}
    </div>
  );
}
