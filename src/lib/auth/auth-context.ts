// auth-context.ts: the shared "who is logged in?" information, and the useAuth() helper.
//
// AuthProvider (AuthProvider.tsx) keeps this up to date. Any screen can call useAuth() to ask:
//   - session:     the current login (or null if nobody is logged in)
//   - user:        the logged-in user (or null)
//   - loading:     true for a moment at start-up, while we check for a saved login
//   - accountGone: true once this device found out the account was deleted (FR-04), either
//                  here (Settings → Delete my account) or on another device. The page guard then
//                  shows "Your account has been deleted" instead of the login page.
//   - signOutDeletedAccount(): log this device out because the account no longer exists.

import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

export interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  accountGone: boolean;
  /** Mark the account as deleted and remove the login from this browser. */
  signOutDeletedAccount: () => Promise<void>;
}

// The shared box that holds the login information. Starts as "checking, nobody logged in".
export const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  loading: true,
  accountGone: false,
  signOutDeletedAccount: async () => {},
});

/** Read the current login information from any screen. */
export function useAuth(): AuthState {
  return useContext(AuthContext);
}
