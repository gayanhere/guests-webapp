// handler.ts: the decisions of the "delete-account" Edge Function (FR-04), without any
// connection to the real Supabase.
//
// What the function does, in plain words:
//   1. Only a logged-in user may call it, and it only ever deletes THAT user. Who is calling is
//      taken from the login token (checked by the Auth server), never from anything the
//      browser sends, so user A can never delete user B.
//   2. The browser must send the confirmation word DELETE (FR-04-AC1), checked here as well as
//      on the page, so a stray or forged call can't delete an account by accident.
//   3. It deletes the login. Every table is linked to the login with "on delete cascade", so the
//      database removes all of the user's rows in the same step, all or nothing (FR-04-AC2;
//      CI gate D checks every table has that link). Uploaded files get their own step in F5.
//   4. If deleting fails, it tries again (3 attempts in total). If it still fails, nothing was
//      deleted (all or nothing) and the app asks the user to try again (FR-04-AC5).
//
// Why a separate file: the real connections (Auth server, admin key) are passed IN as "deps".
// The unit tests (handler_test.ts) pass fakes instead, like mocks in a Java unit test, so every
// decision above is tested without a server. index.ts plugs in the real connections.

import { z } from 'npm:zod@4.6.7';
import { corsHeaders } from '../_shared/cors.ts';

/** The word the user must type (the same in every language; owner decision 2026-12-17). */
export const CONFIRMATION_WORD = 'DELETE';

/** How long to wait before the 2nd and 3rd attempt (milliseconds). 3 attempts in total. */
export const RETRY_DELAYS_MS = [500, 1500];

/**
 * The only body we accept: exactly { "confirm": "DELETE" }.
 * "strictObject" refuses ANY extra field, e.g. { "confirm": "DELETE", "userId": "<someone else>" }:
 * the user to delete never comes from the request body.
 */
const BodySchema = z.strictObject({ confirm: z.literal(CONFIRMATION_WORD) });

/** The connections the handler needs. index.ts passes real ones; tests pass fakes. */
export interface DeleteAccountDeps {
  /**
   * Asks the Auth server who owns this login token.
   * Out: the user's id; null when the token is not valid, expired, or the user no longer exists.
   * Throws when the Auth server can't be reached (then we answer "try again").
   */
  findUserId(token: string): Promise<string | null>;
  /** Deletes the login (the database then removes all the user's rows). Throws on failure. */
  deleteUser(userId: string): Promise<void>;
  /** Waits a while (tests pass a fake that returns at once). */
  sleep(ms: number): Promise<void>;
  /** Writes one log line. Only ids, status codes and timings: never tokens, emails or names. */
  log(message: string): void;
}

/** The error codes the app may receive (the app shows a translated message for each). */
export type ErrorCode =
  'method_not_allowed' | 'not_logged_in' | 'confirmation_required' | 'delete_failed';

/**
 * Takes the token out of an "Authorization: Bearer <token>" header.
 * In: the header value (or null). Out: the token, or null if the header is missing or malformed.
 */
export function bearerToken(header: string | null): string | null {
  if (header === null) return null;
  // Split "Bearer abc.def.ghi" into the word "Bearer" and the token.
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) return null;
  return token;
}

/**
 * Builds the function's request handler.
 * In: the connections (deps). Out: a function that takes a web request and returns the answer.
 */
export function createHandler(deps: DeleteAccountDeps): (request: Request) => Promise<Response> {
  return async (request: Request): Promise<Response> => {
    // Step 0: the CORS headers for this caller's address (see _shared/cors.ts).
    const cors = corsHeaders(request.headers.get('Origin'));
    // Helper: a JSON answer with the CORS headers attached.
    const answer = (status: number, body: Record<string, unknown>): Response =>
      new Response(JSON.stringify(body), {
        status,
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    const fail = (status: number, error: ErrorCode): Response => answer(status, { error });

    // Step 1: the browser's "may I call you?" pre-check (OPTIONS) gets an empty "yes" (204).
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    // Only POST deletes anything.
    if (request.method !== 'POST') return fail(405, 'method_not_allowed');

    // Step 2: there must be a login token. (Supabase's own check, verify_jwt, already refused
    // calls without a valid token; this is the second lock on the same door.)
    const token = bearerToken(request.headers.get('Authorization'));
    if (token === null) return fail(401, 'not_logged_in');

    // Step 3: the body must be exactly { "confirm": "DELETE" } (FR-04-AC1).
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      // Not JSON at all.
      return fail(400, 'confirmation_required');
    }
    if (!BodySchema.safeParse(body).success) return fail(400, 'confirmation_required');

    try {
      // Step 4: ask the Auth server who owns the token. This also proves the account still
      // exists and the session wasn't ended (e.g. by logging out).
      const userId = await deps.findUserId(token);
      if (userId === null) return fail(401, 'not_logged_in');

      // Step 5: delete the login, trying up to 3 times (FR-04-AC5). Deleting is all or
      // nothing, so a failed attempt leaves everything as it was.
      for (let attempt = 1; ; attempt++) {
        try {
          await deps.deleteUser(userId);
          deps.log(`delete-account: user ${userId} deleted (attempt ${attempt})`);
          return answer(200, { deleted: true });
        } catch {
          if (attempt > RETRY_DELAYS_MS.length) {
            deps.log(`delete-account: user ${userId} NOT deleted after ${attempt} attempts`);
            return fail(500, 'delete_failed');
          }
          await deps.sleep(RETRY_DELAYS_MS[attempt - 1]);
        }
      }
    } catch {
      // The Auth server couldn't be reached: nothing was deleted; the app asks to try again.
      deps.log('delete-account: could not check the login token (Auth server unreachable)');
      return fail(500, 'delete_failed');
    }
  };
}
