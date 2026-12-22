// GoogleSignInButton.tsx: the "Continue with Google" button on the Login and Sign-up pages (FR-01).
//
// One button does both jobs: a person who has never used the app gets a new account,
// a person who has used it is logged in (FR-01-AC1, AC2). The look follows Google's branding
// rules for sign-in buttons: white button, grey border, Google's four-colour "G" logo.
//
// Pressing it leaves our app for Google's screen (the whole page goes there and comes back to
// /auth/callback). A pop-up is not used: phones often block pop-ups.

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '../../components/FormAlert';
import { startGoogleSignIn } from './google-api';

/** Google's "G" logo, drawn with Google's official colours. Decoration only: hidden from screen readers. */
function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className="google-logo">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/**
 * The button.
 * In:  nothing.
 * Out: the button, plus a "try again" message if the trip to Google couldn't start.
 */
export function GoogleSignInButton() {
  const { t } = useTranslation();
  // true from the press until the page changes (stops a second press and shows "Opening Google…").
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const onPress = async () => {
    // Step 1: show that something is happening and hide any old message.
    setLeaving(true);
    setFailed(false);

    // Step 2: start the trip to Google. On success the page changes by itself, so there is
    // nothing more to do here.
    const result = await startGoogleSignIn();

    // Step 3: it didn't start (for example no internet): let the person try again.
    if (result === 'failed') {
      setLeaving(false);
      setFailed(true);
    }
  };

  return (
    <div className="google-sign-in">
      <FormAlert message={failed ? t('auth.google.startFailed') : null} />
      <button
        type="button"
        className="button button--google"
        onClick={() => void onPress()}
        disabled={leaving}
      >
        <GoogleLogo />
        {leaving ? t('auth.google.opening') : t('auth.google.button')}
      </button>
      {/* "or" between the Google button and the email form below it. */}
      <p className="or-divider">{t('auth.google.or')}</p>
    </div>
  );
}
