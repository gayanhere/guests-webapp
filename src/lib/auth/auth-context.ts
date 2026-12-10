// auth-context.ts: the shared "who is logged in?" information, and the useAuth() helper.
//
// AuthProvider (AuthProvider.tsx) keeps this up to date. Any screen can call useAuth() to ask:
//   - session: the current login (or null if nobody is logged in)
//   - user:    the logged-in user (or null)
//   - loading: true for a moment at start-up, while we check for a saved login

import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';

export interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
}

// The shared box that holds the login information. Starts as "checking, nobody logged in".
export const AuthContext = createContext<AuthState>({
  session: null,
  user: null,
  loading: true,
});

/** Read the current login information from any screen. */
export function useAuth(): AuthState {
  return useContext(AuthContext);
}
