// account-api.ts: the app's call to delete the logged-in user's account (FR-04).
//
// The deleting itself happens on the server, in the "delete-account" Edge Function
// (supabase/functions/delete-account/). The browser can't do it: deleting a login needs the
// admin key, which must never be in the app (security rule 3). The function works out WHO to
// delete from the login pass that supabase-js sends automatically; the browser only sends the
// confirmation word.

import { supabase } from '../../lib/supabase';
import { isAccountGoneError } from '../../lib/auth/account-gone';

/** The word the user must type, and that the server requires. The same in every language. */
export const CONFIRMATION_WORD = 'DELETE';

/**
 * Ask the server to delete the logged-in user's account and all their data.
 * In:  nothing (the server reads who you are from your login pass).
 * Out: 'deleted' when the account is gone, 'failed' when it is not (the user can try again).
 */
export async function deleteMyAccount(): Promise<'deleted' | 'failed'> {
  // Step 1: call the Edge Function. supabase-js adds "Authorization: Bearer <login pass>".
  const { data, error } = await supabase.functions.invoke<{ deleted?: boolean }>('delete-account', {
    body: { confirm: CONFIRMATION_WORD },
  });

  // Step 2: the server says it's done.
  if (!error && data?.deleted === true) return 'deleted';

  // Step 3: no clear "done". Possible reason: the account WAS deleted, but the answer got lost
  // on a weak connection, so a retry now says "not logged in". Ask the login server: if the
  // account no longer exists, the deletion worked.
  const { error: whoAmIError } = await supabase.auth.getUser();
  return isAccountGoneError(whoAmIError) ? 'deleted' : 'failed';
}
