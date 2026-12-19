// account-gone.ts: recognises the login server's answer "this account no longer exists".
//
// Why we need it (FR-04): when a couple deletes their account on their phone, their laptop is
// still "logged in". Its saved login pass keeps looking valid for up to an hour, so the laptop
// would keep showing an empty, broken app. When the app asks the login server "who am I?",
// the server answers 403 with the code "user_not_found" for a deleted account. This helper spots
// that one answer, so the app can log that device out and say the account was deleted.
//
// Deliberately narrow: a network failure or any other error must NOT log the user out (a weak
// phone signal should never look like "your account was deleted").

/**
 * Is this error the login server saying "the account in this login pass doesn't exist"?
 * In:  the error from supabase.auth.getUser() (or null / anything else).
 * Out: true only for code "user_not_found".
 */
export function isAccountGoneError(error: unknown): boolean {
  // Step 1: errors from Supabase are objects; anything else (null, text) is not our case.
  if (typeof error !== 'object' || error === null) return false;

  // Step 2: only the exact code counts. (The status, 403, is shared with other answers such
  // as "session not found", so it is not enough on its own.)
  return (error as { code?: unknown }).code === 'user_not_found';
}
