// AuthProvider.tsx: keeps track of who is logged in, for the whole app.
//
// It wraps the app (see App.tsx). It:
//   1. checks at start-up whether a login is saved in this browser,
//   2. listens for changes (log in, log out, token renewed) and updates everyone,
//   3. on log out, empties the data cache so nothing of this user stays in memory,
//   4. checks that the account still exists (FR-04): at start-up and whenever the user comes
//      back to the app's tab. If the account was deleted (for example on their other phone),
//      this device is logged out and shows "Your account has been deleted".

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import { queryClient } from '../query-client';
import { AuthContext, type AuthState } from './auth-context';
import { isAccountGoneError } from './account-gone';

export function AuthProvider({ children }: { children: ReactNode }) {
  // The current login (null = nobody logged in).
  const [session, setSession] = useState<Session | null>(null);
  // True until we've finished checking for a saved login.
  const [loading, setLoading] = useState(true);
  // The id of the account we know was deleted (FR-04), or null. Kept in two forms:
  //   goneUserId (state) → re-draws the screens when it changes (the page guard reads it);
  //   goneUserIdRef      → read inside the login listener below, which is set up only once.
  const [goneUserId, setGoneUserId] = useState<string | null>(null);
  const goneUserIdRef = useRef<string | null>(null);
  // The current login, readable inside signOutDeletedAccount (which is created only once).
  const sessionRef = useRef<Session | null>(null);

  /** Remember (or forget, with null) which account was deleted. */
  const rememberGoneUser = useCallback((userId: string | null) => {
    goneUserIdRef.current = userId;
    setGoneUserId(userId);
  }, []);

  /**
   * Log this browser out because the account no longer exists.
   * Order matters: first remember WHICH account is gone, THEN remove the login. When the login
   * disappears, the page guard (route-guards.tsx) sees the account is gone and shows "Your
   * account has been deleted" instead of the plain login page.
   */
  const signOutDeletedAccount = useCallback(async () => {
    rememberGoneUser(sessionRef.current?.user.id ?? 'unknown');
    // "local" = only this browser. The server already ended every session when the account was
    // deleted; this call clears what is saved here (the library accepts "user not found").
    await supabase.auth.signOut({ scope: 'local' });
  }, [rememberGoneUser]);

  useEffect(() => {
    /**
     * Ask the login server "does my account still exist?", if someone is logged in.
     * Only the exact answer "user_not_found" logs the device out; a network failure does not
     * (see account-gone.ts).
     */
    const checkAccountStillExists = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      // getUser() asks the server (getSession() only reads what's saved in this browser).
      const { error } = await supabase.auth.getUser();
      if (isAccountGoneError(error)) await signOutDeletedAccount();
    };

    // Step 1: is there a saved login in this browser? If so, check the account still exists.
    void supabase.auth.getSession().then(({ data }) => {
      sessionRef.current = data.session;
      setSession(data.session);
      setLoading(false);
      if (data.session) void checkAccountStillExists();
    });

    // Step 2: from now on, update whenever the login changes.
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      // Privacy: when the user logs out (here or in another tab), forget all their loaded data
      // (events and, later, guests), so the next person on this browser can't see any of it.
      if (event === 'SIGNED_OUT') queryClient.clear();

      // FR-04: the library sometimes re-announces the login it still had saved (for example
      // when the tab becomes visible again). If that login belongs to the account we know is
      // deleted, ignore it: that account must never look logged in again.
      const userId = newSession?.user.id ?? null;
      if (userId !== null && userId === goneUserIdRef.current) return;
      // A login by a DIFFERENT account (say, a new sign-up on this browser) clears the old note.
      if (userId !== null) rememberGoneUser(null);

      sessionRef.current = newSession;
      setSession(newSession);
      setLoading(false);
    });

    // Step 3: when the user comes back to this tab (switches back from WhatsApp, unlocks the
    // phone...), check again. This is how a phone notices the account was deleted on a laptop.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkAccountStillExists();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Step 4: when the app closes, stop listening.
    return () => {
      data.subscription.unsubscribe();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [signOutDeletedAccount, rememberGoneUser]);

  // Package the information for useAuth(). (useMemo avoids needless re-drawing of screens.)
  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      accountGone: goneUserId !== null,
      signOutDeletedAccount,
    }),
    [session, loading, goneUserId, signOutDeletedAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
