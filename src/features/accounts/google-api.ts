// google-api.ts: the app's calls for "Continue with Google" (FR-01).
//
// Our app never sees the person's Google password. It only:
//   1. sends the browser to Supabase, which sends it on to Google's own sign-in screen, and
//   2. when the browser comes back with a one-time code, swaps that code for a login.
// Supabase keeps the Google settings (client ID and secret) on its side; they are entered in the
// Supabase dashboard, never in this app (security rule 3).

import { supabase } from '../../lib/supabase';

/** The page Google's sign-in sends the browser back to (src/features/accounts/AuthCallbackPage.tsx). */
export const GOOGLE_RETURN_PATH = '/auth/callback';

/**
 * Leave the app for Google's sign-in screen.
 * In:  nothing.
 * Out: 'leaving' when the browser is on its way to Google (the page is about to change),
 *      'failed' when the trip couldn't start (the button shows a "try again" message).
 */
export async function startGoogleSignIn(): Promise<'leaving' | 'failed'> {
  // Step 1: ask supabase-js to build the address of the sign-in screen and go there.
  //   - redirectTo: where to come back to. Supabase only accepts addresses on its allowed list
  //     (supabase/config.jsonc locally, the dashboard in the cloud), so a crafted link can't
  //     send people to another website after they sign in.
  //   - prompt=select_account: Google always asks WHICH account, even if one is already signed
  //     in on this phone. Important on a phone shared by the family.
  //   - Because our connection uses the secure "PKCE" flow (src/lib/supabase.ts), supabase-js
  //     also stores a secret in this browser. Only this browser can swap the code that comes
  //     back for a login, so a stolen return link is useless on another device.
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}${GOOGLE_RETURN_PATH}`,
      queryParams: { prompt: 'select_account' },
    },
  });

  // Step 2: report back. On success the browser is already leaving for Google.
  return error ? 'failed' : 'leaving';
}

/**
 * Swap the one-time code from Google's return address for a login.
 * In:  the code from "/auth/callback?code=...".
 * Out: 'signed-in' (the login is saved in this browser) or 'failed' (wrong, used or expired
 *      code, or this browser didn't start the sign-in).
 */
export async function finishGoogleSignIn(code: string): Promise<'signed-in' | 'failed'> {
  // Supabase checks the code against the secret stored in step 1 of startGoogleSignIn.
  // On success it saves the login, and our AuthProvider hears about it (SIGNED_IN).
  // A first-time Google user's account is created by Supabase at this point (FR-01-AC2).
  try {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error ? 'failed' : 'signed-in';
  } catch {
    // A dropped connection can throw instead of returning an error: same friendly answer.
    return 'failed';
  }
}
