// oauth-return.ts: works out what happened on Google's sign-in screen, from the address the
// browser comes back to (our /auth/callback page). FR-01.
//
// How "Continue with Google" works, in short:
//   1. Our app sends the browser to Supabase, which sends it on to Google.
//   2. The person picks an account on Google's screen (or cancels).
//   3. Google sends the browser back to Supabase, and Supabase sends it to /auth/callback.
//      - It worked:     the address has "?code=..." (a one-time code our app swaps for a login).
//      - It didn't:     the address has "?error=..." (for example "access_denied" = cancelled).
//
// This file only READS the address. It never shows Google's own error text to the person
// (that text comes from outside our app, isn't translated, and could be made up by whoever
// built the link); the page shows one of our own friendly, translated messages instead.

/** What the return address says. */
export type OAuthReturn =
  /** Google said yes: swap this one-time code for a login. */
  | { kind: 'code'; code: string }
  /** The person pressed Cancel (or "Back") on Google's screen (FR-01-AC3). */
  | { kind: 'cancelled' }
  /** Anything else: an error from Google or Supabase, or an address with nothing useful in it. */
  | { kind: 'failed' };

/**
 * Reads the return address.
 *
 * In:  the part after "?" (search) and the part after "#" (hash), exactly as the browser has them.
 *      Supabase normally puts the answer after "?", but older flows put errors after "#",
 *      so both are read.
 * Out: one of the three answers above.
 */
export function readOAuthReturn(search: string, hash: string): OAuthReturn {
  // Step 1: turn both parts into lists of name=value pairs ("#" and "?" removed first).
  const query = new URLSearchParams(search.replace(/^\?/, ''));
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));

  // Step 2: an error wins over everything else. "access_denied" is what Google sends when the
  // person cancels; every other error is reported as a general failure.
  const error = query.get('error') ?? fragment.get('error');
  if (error !== null) {
    return error === 'access_denied' ? { kind: 'cancelled' } : { kind: 'failed' };
  }

  // Step 3: no error. A non-empty one-time code means Google said yes.
  const code = query.get('code');
  if (code !== null && code.trim() !== '') {
    return { kind: 'code', code };
  }

  // Step 4: neither an error nor a code (someone opened /auth/callback by hand, or the link was
  // cut short). Treat it as a failure, so the page never just sits there.
  return { kind: 'failed' };
}
