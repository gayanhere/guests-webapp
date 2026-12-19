// SettingsPage.tsx: "Settings" (/settings), for logged-in users. For now it holds one thing:
// "Delete my account" (FR-04).
//
// How deleting works, step by step:
//   1. The page explains what will be deleted and that it can't be undone, and shows WHICH
//      account (its email), so nobody deletes the wrong one.
//   2. The user types DELETE. The red button stays greyed out until the box says exactly that
//      (FR-04-AC1). The word is the same in every language (owner decision 2026-12-17).
//   3. Pressing the button asks the server to delete everything (account-api.ts). The button
//      shows "Deleting…" and can't be pressed twice.
//   4. Done → this browser is logged out and shows "Your account has been deleted"
//      (AuthProvider's signOutDeletedAccount + the page guard).
//      Not done → a message; nothing changes and the user can try again (FR-04-AC5).

import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../lib/auth/auth-context';
import { FormAlert } from '../../components/FormAlert';
import { CONFIRMATION_WORD, deleteMyAccount } from './account-api';

export function SettingsPage() {
  const { t } = useTranslation();
  const { user, signOutDeletedAccount } = useAuth();

  // What the user has typed in the confirmation box.
  const [typed, setTyped] = useState('');
  // True while the server is deleting (button greyed out, shows "Deleting…").
  const [deleting, setDeleting] = useState(false);
  // True after a failed attempt (shows the error message).
  const [failed, setFailed] = useState(false);

  // The button works only when the box holds exactly DELETE (spaces around it are forgiven,
  // because phone keyboards sometimes add one after a word).
  const confirmed = typed.trim() === CONFIRMATION_WORD;

  /** The red button was pressed: delete, then log out here, or show the error. */
  const onDelete = async () => {
    // Step 3: ask the server. Guard against a double press while it's working.
    if (!confirmed || deleting) return;
    setDeleting(true);
    setFailed(false);

    const result = await deleteMyAccount();

    // Step 4: done → log out this browser; the page guard then shows "account deleted".
    if (result === 'deleted') {
      await signOutDeletedAccount();
      return;
    }
    // Not done → show the error and let the user try again.
    setDeleting(false);
    setFailed(true);
  };

  return (
    <>
      <h1>{t('settings.title')}</h1>

      <section aria-labelledby="delete-account-heading" data-testid="delete-account-section">
        <h2 id="delete-account-heading">{t('settings.deleteAccount.title')}</h2>
        <p data-testid="delete-account-email">
          {t('settings.deleteAccount.whichAccount', { email: user?.email ?? '' })}
        </p>
        <p>{t('settings.deleteAccount.whatHappens')}</p>
        <p>
          <strong>{t('settings.deleteAccount.cannotUndo')}</strong>
        </p>

        <FormAlert message={failed ? t('settings.deleteAccount.error') : null} />

        {/* A real form, so pressing Enter in the box works like pressing the button. */}
        <form
          noValidate
          className="form"
          onSubmit={(event) => {
            event.preventDefault();
            void onDelete();
          }}
        >
          <div className="field">
            <label htmlFor="delete-confirm">
              {t('settings.deleteAccount.typeLabel', { word: CONFIRMATION_WORD })}
            </label>
            <p id="delete-confirm-hint" className="field__hint">
              {t('settings.deleteAccount.typeHint', { word: CONFIRMATION_WORD })}
            </p>
            <input
              id="delete-confirm"
              type="text"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              aria-describedby="delete-confirm-hint"
              // Phones: start in capital letters, and don't "correct" the word.
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              // Never offer to fill this box from saved values.
              autoComplete="off"
              disabled={deleting}
            />
          </div>

          <div className="actions">
            <button
              type="submit"
              className="button button--danger"
              disabled={!confirmed || deleting}
            >
              {deleting ? t('settings.deleteAccount.deleting') : t('settings.deleteAccount.button')}
            </button>
          </div>
        </form>
      </section>

      <hr className="divider" />
      <p>
        <Link to="/dashboard">{t('settings.backToEvents')}</Link>
      </p>
    </>
  );
}
