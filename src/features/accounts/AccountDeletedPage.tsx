// AccountDeletedPage.tsx: "Your account has been deleted" (/account-deleted) (FR-04).
//
// Shown:
//   - right after the user deletes their account in Settings, and
//   - on their OTHER devices (another phone, a laptop) the next time the app checks the account
//     and finds it gone (AuthProvider.tsx).
// It shows no personal data at all: just what happened and a way back to the home page.

import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';

export function AccountDeletedPage() {
  const { t } = useTranslation();

  return (
    <>
      <h1>{t('accountDeleted.title')}</h1>
      <p>{t('accountDeleted.body')}</p>
      <p>{t('accountDeleted.backups')}</p>
      <p>
        <Link to="/">{t('accountDeleted.home')}</Link>
      </p>
    </>
  );
}
