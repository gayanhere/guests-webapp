// supabase.ts: the app's ONE connection to Supabase (database + login service).
//
// Every screen that needs data or login imports "supabase" from here.
// It uses only the PUBLIC publishable key. What a user can see or change is decided by the
// database's Row Level Security rules, not by this key (see docs/architecture.md section 4.3).

import { createClient } from '@supabase/supabase-js';

// Step 1: read the two public settings that Vite put into the app at build time.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Step 2: if a setting is missing, stop with a clear message (instead of confusing errors later).
if (!supabaseUrl || !publishableKey) {
  throw new Error(
    'Supabase settings are missing. Run "npm run db:start" (writes .env.local), ' +
      'or see .env.example for VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.',
  );
}

// Step 3: create the connection.
export const supabase = createClient(supabaseUrl, publishableKey, {
  auth: {
    // Keep the user logged in across page reloads (stored in the browser's localStorage).
    persistSession: true,
    // Renew the login token automatically before it expires (tokens last 1 hour).
    autoRefreshToken: true,
    // Don't look for login details in the page address automatically: our /auth/confirm page
    // handles email links itself, so nothing happens by surprise on other pages.
    detectSessionInUrl: false,
    // PKCE is the more secure sign-in flow for browser apps.
    flowType: 'pkce',
  },
});
