// AuthProvider.tsx: keeps track of who is logged in, for the whole app.
//
// It wraps the app (see App.tsx). It:
//   1. checks at start-up whether a login is saved in this browser,
//   2. listens for changes (log in, log out, token renewed) and updates everyone,
//   3. on log out, empties the data cache so nothing of this user stays in memory.

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import { queryClient } from '../query-client';
import { AuthContext, type AuthState } from './auth-context';

export function AuthProvider({ children }: { children: ReactNode }) {
  // The current login (null = nobody logged in).
  const [session, setSession] = useState<Session | null>(null);
  // True until we've finished checking for a saved login.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Step 1: is there a saved login in this browser?
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    // Step 2: from now on, update whenever the login changes.
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      // Privacy: when the user logs out (here or in another tab), forget all their loaded data
      // (events and, later, guests), so the next person on this browser can't see any of it.
      if (event === 'SIGNED_OUT') queryClient.clear();
      setSession(newSession);
      setLoading(false);
    });

    // Step 3: when the app closes, stop listening.
    return () => data.subscription.unsubscribe();
  }, []);

  // Package the information for useAuth(). (useMemo avoids needless re-drawing of screens.)
  const value = useMemo<AuthState>(
    () => ({ session, user: session?.user ?? null, loading }),
    [session, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
