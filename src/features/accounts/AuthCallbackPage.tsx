// AuthCallbackPage.tsx: where Google's sign-in screen sends the browser back to
// ("/auth/callback?code=..." or "/auth/callback?error=..."). FR-01.
//
// What it does:
//   1. Reads the return address (src/lib/auth/oauth-return.ts).
//   2. A one-time code → swap it for a login → the events dashboard (FR-01-AC1).
//      A first-time Google user's account is created during this swap (FR-01-AC2).
//   3. Cancelled on Google's screen, or anything went wrong → back to the Login page with a
//      friendly message; the person is still logged out (FR-01-AC3). Never an error page.
//
// The person only sees "Finishing Google sign-in…" for a moment.

import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { readOAuthReturn } from '../../lib/auth/oauth-return';
import { finishGoogleSignIn } from './google-api';

/** The messages the Login page can show after a Google sign-in that didn't finish. */
export type GoogleNotice = 'googleCancelled' | 'googleFailed';

export function AuthCallbackPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  // Makes sure the one-time code is swapped only once (React may run the effect twice in
  // development, and a second swap of a one-time code always fails).
  const alreadyHandled = useRef(false);

  useEffect(() => {
    if (alreadyHandled.current) return;
    alreadyHandled.current = true;

    // "replace" everywhere below: the return address (with its code) is removed from the
    // browser history, so Back doesn't bring the person here again.
    // "void": changing page returns a promise we deliberately don't wait for (nothing runs after it).
    const backToLogin = (notice: GoogleNotice) => {
      void navigate('/login', { replace: true, state: { notice } });
    };

    // Step 1: read what Google and Supabase put in the address.
    const answer = readOAuthReturn(location.search, location.hash);

    // Step 3: cancelled or failed → Login page with our own friendly message.
    if (answer.kind !== 'code') {
      backToLogin(answer.kind === 'cancelled' ? 'googleCancelled' : 'googleFailed');
      return;
    }

    // Step 2: swap the code for a login, then go to the dashboard.
    void finishGoogleSignIn(answer.code).then((result) => {
      if (result === 'signed-in') {
        void navigate('/dashboard', { replace: true });
      } else {
        backToLogin('googleFailed');
      }
    });
  }, [location.search, location.hash, navigate]);

  return <p role="status">{t('auth.google.finishing')}</p>;
}
