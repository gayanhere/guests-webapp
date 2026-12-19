// index.ts: the "delete-account" Edge Function's entry point (FR-04). Called by the Settings
// page when a logged-in user confirms "Delete my account".
//
// This file only CONNECTS the handler (handler.ts, where every decision is made and unit-tested)
// to the real Supabase: the Auth server to check the login token, and the admin key to delete
// the login. The Playwright API and E2E tests cover this file by calling the running function.
//
// Security (rule 3): the admin key comes from the environment Supabase gives the function
// (_shared/admin-key.ts). It never leaves this server and is never logged.

import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { adminKeyFromEnv } from '../_shared/admin-key.ts';
import { createHandler } from './handler.ts';

// Step 1: an admin connection to this project's Supabase. It keeps no login of its own
// (persistSession/autoRefreshToken off): it only checks tokens and deletes users.
const supabaseUrl = Deno.env.get('SUPABASE_URL');
if (!supabaseUrl) throw new Error('SUPABASE_URL is not set');
const admin = createClient(
  supabaseUrl,
  adminKeyFromEnv((name) => Deno.env.get(name)),
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);

// Step 2: start answering requests with the real connections plugged in.
Deno.serve(
  createHandler({
    async findUserId(token) {
      // Ask the Auth server who owns this token (it also checks the user and session still exist).
      const { data, error } = await admin.auth.getUser(token);
      if (error) {
        // 4xx = the token is not valid, expired, or its user/session is gone: "not logged in".
        if (error.status !== undefined && error.status >= 400 && error.status < 500) return null;
        // Anything else (server down, network): let the handler answer "try again".
        throw new Error(`Auth server answered ${error.status ?? 'nothing'}`);
      }
      return data.user?.id ?? null;
    },
    async deleteUser(userId) {
      // Hard delete (not "soft"): the login row goes, and with it every row linked to it.
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw new Error(`Delete answered ${error.status ?? 'nothing'}`);
    },
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    // Only ids and status codes reach the log (see handler.ts).
    log: (message) => console.info(message),
  }),
);
