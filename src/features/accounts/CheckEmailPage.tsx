// CheckEmailPage.tsx: shown after sign-up: "We've sent a confirmation link to ...".
// The email address comes from the sign-up page (navigation state). If someone opens this page
// directly, a general message is shown instead.

import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

export function CheckEmailPage() {
  const { t } = useTranslation();
  const location = useLocation();
  // The address typed on the sign-up page, if we came from there.
  const email = (location.state as { email?: unknown } | null)?.email;

  return (
    <>
      <h1>{t('auth.checkEmail.title')}</h1>
      <p data-testid="check-email-message">
        {typeof email === 'string'
          ? t('auth.checkEmail.body', { email })
          : t('auth.checkEmail.bodyNoEmail')}
      </p>
      <p>{t('auth.checkEmail.spamHint')}</p>
      <p>
        <Link to="/login">{t('common.backToLogin')}</Link>
      </p>
    </>
  );
}
