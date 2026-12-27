// supabase-api.ts: talk to the (local or invite-test) Supabase directly, without the browser.
//
// Selenium/Java comparison: this is like a RestAssured helper class. Tests use it to
//   - create a test user that is already confirmed (fast setup, no email clicking),
//   - log that user in and get their "access token" (their logged-in pass),
//   - read/write tables AS that user, or as a visitor who is not logged in,
//   - call our Edge Functions (e.g. delete-account) as that user, or as a visitor,
//   - delete the user again after the test (cleanup).
//
// Two HTTP clients, on purpose:
//   - PUBLIC calls (log in, sign up, table reads/writes) use Playwright's built-in `request`
//     object, so they show up in the Playwright trace when a test fails (useful evidence).
//   - ADMIN calls (create/find/delete test users) use Node's own `fetch` instead.
//     Why: Playwright writes every `request` call, WITH its headers, into failure traces and
//     error "call logs". Admin calls carry the secret key in their headers, so through
//     Playwright the key would land in CI logs and downloadable reports (security rule 3).
//     Playwright never sees Node's `fetch`, so the key stays out of every log and trace.
//     tests/fixtures/supabase-api.test.ts checks this.
//
// Keys: read from the git-ignored .env.test file (written by `npm run db:env`).
//   SUPABASE_PUBLISHABLE_KEY = the public key the app also uses (safe to be public).
//   SUPABASE_SECRET_KEY      = the ADMIN key. Tests only. Never in app code, never logged.

import { randomUUID } from 'node:crypto';
import type { APIRequestContext, APIResponse } from '@playwright/test';

// Cloudflare's public Turnstile TEST token. With the test secret configured in Supabase,
// this token always passes the CAPTCHA check. With a real secret it always FAILS (good:
// these helpers cannot get past the CAPTCHA of a real project).
export const TEST_CAPTCHA_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

// The languages a user can choose (same as the database check constraint).
export type UserLanguage = 'si' | 'ta' | 'en';

/** A test user: who they are and their logged-in pass. */
export interface TestUser {
  id: string;
  email: string;
  password: string;
  /** The user's "logged-in pass" (JWT). Sent as "Authorization: Bearer <token>". */
  accessToken: string;
}

// Helper: read a required setting, with a clear message if it is missing.
function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Start the local Supabase and write the test settings with: npm run db:start`,
    );
  }
  return value;
}

/** A new, unique, made-up email address. ".test" addresses can never belong to a real person. */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}-${randomUUID()}@example.test`;
}

/** A new, random, strong password (long enough for the 8-character rule). */
export function uniquePassword(): string {
  return `Pw-${randomUUID()}`;
}

export class SupabaseApi {
  private readonly url = requiredEnv('SUPABASE_URL');
  private readonly publishableKey = requiredEnv('SUPABASE_PUBLISHABLE_KEY');

  constructor(private readonly request: APIRequestContext) {}

  // The admin key is read only when an admin call is actually made, not when the helper is
  // created. Why: the preview checks (tests/preview/) use only PUBLIC calls and run WITHOUT any
  // admin key, by design (no invite-test admin key exists in CI).
  private get secretKey(): string {
    return requiredEnv('SUPABASE_SECRET_KEY');
  }

  // ---------------------------------------------------------------------------
  // Admin actions (use the SECRET key). Only for setting up and cleaning up tests.
  // All of them go through adminFetch() below, never through Playwright's `request`.
  // ---------------------------------------------------------------------------

  /**
   * Send one admin call to Supabase's Auth admin API with Node's own `fetch`.
   * In: HTTP method, path after /auth/v1/admin/ (e.g. "users"), optional query values and body.
   * Out: Node's Response (status and body). Throws a message WITHOUT the key if the network fails.
   *
   * Why not Playwright's `request`: see the comment at the top of this file (keeps the secret
   * key out of failure traces, error call logs and CI reports).
   */
  private async adminFetch(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    options: { params?: Record<string, string>; body?: unknown } = {},
  ): Promise<Response> {
    // Step 1: build the full address, e.g. http://127.0.0.1:54321/auth/v1/admin/users?filter=...
    const address = new URL(`${this.url}/auth/v1/admin/${path}`);
    for (const [name, value] of Object.entries(options.params ?? {})) {
      address.searchParams.set(name, value);
    }

    // Step 2: send it. The secret key goes in both places Supabase checks ("I am the admin").
    const secretKey = this.secretKey;
    try {
      return await fetch(address, {
        method,
        headers: {
          apikey: secretKey,
          Authorization: `Bearer ${secretKey}`,
          ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
      });
    } catch (error) {
      // Step 3: a network failure (Supabase not running, connection reset...).
      // We build our OWN message: method, path and Node's short reason (e.g. "connect
      // ECONNREFUSED 127.0.0.1:54321", handy for spotting the Docker/WSL glitch).
      // Node's reason never contains headers, but as a second safety net any copy of the
      // secret key in it is blanked out before the message can reach a log.
      const rawReason =
        error instanceof Error && error.cause instanceof Error
          ? error.cause.message
          : 'network error';
      const reason = rawReason.replaceAll(secretKey, '[hidden]');
      // The original error is deliberately NOT attached as "cause": error reports print the
      // cause in full, which would bring back the un-blanked text. The lint rule that asks for
      // it is switched off for this one line only.
      // eslint-disable-next-line preserve-caught-error
      throw new Error(`Admin call ${method} ${path} failed: ${reason}`);
    }
  }

  /**
   * Create a user whose email is ALREADY confirmed (skips the email step), then log them in.
   * In: optional language (stored the same way the sign-up page stores it).
   * Out: the user, including their access token.
   */
  async createUser(options: { language?: UserLanguage } = {}): Promise<TestUser> {
    const email = uniqueEmail();
    const password = uniquePassword();

    // Step 1: create the user through the admin API.
    const response = await this.adminFetch('POST', 'users', {
      body: {
        email,
        password,
        email_confirm: true,
        // Same place the sign-up page puts the language; the database copies it into "profiles".
        user_metadata: { language: options.language ?? 'en' },
      },
    });
    await expectAdminOk(response, 'create test user');
    const { id } = (await response.json()) as { id: string };

    // Step 2: log in to get the user's access token (a PUBLIC call, so Playwright may see it).
    const accessToken = await this.logIn(email, password);
    return { id, email, password, accessToken };
  }

  /** Delete a user by id. Their profile is deleted with them (ON DELETE CASCADE). */
  async deleteUser(id: string): Promise<void> {
    const response = await this.adminFetch('DELETE', `users/${id}`);
    // 404 = already gone (e.g. the test deleted it itself): fine for cleanup.
    if (response.status !== 404) await expectAdminOk(response, 'delete test user');
  }

  /**
   * Find a user by exact email (for users created through the sign-up SCREEN, whose id the
   * test doesn't know). Out: the id, or undefined if there is no such user.
   */
  async findUserIdByEmail(email: string): Promise<string | undefined> {
    // Supabase's "filter" matches part of the email, so we double-check the full address below.
    const response = await this.adminFetch('GET', 'users', { params: { filter: email } });
    await expectAdminOk(response, 'find test user');
    const { users } = (await response.json()) as { users: { id: string; email?: string }[] };
    return users.find((user) => user.email === email)?.id;
  }

  /**
   * Does this user still exist? (Checked with the admin key.) Used to prove an account really
   * was, or really was NOT, deleted (FR-04).
   */
  async userExists(id: string): Promise<boolean> {
    const response = await this.adminFetch('GET', `users/${id}`);
    // 404 = no such user.
    if (response.status === 404) return false;
    await expectAdminOk(response, 'read test user');
    return true;
  }

  /** Delete a user by email, if they exist (cleanup after sign-up screen tests). */
  async deleteUserByEmail(email: string): Promise<void> {
    const id = await this.findUserIdByEmail(email);
    if (id) await this.deleteUser(id);
  }

  /** Is this user's email confirmed yet? (Checked with the admin key.) */
  async isEmailConfirmed(email: string): Promise<boolean> {
    const id = await this.findUserIdByEmail(email);
    if (!id) return false;
    const response = await this.adminFetch('GET', `users/${id}`);
    await expectAdminOk(response, 'read test user');
    const user = (await response.json()) as { email_confirmed_at?: string | null };
    return Boolean(user.email_confirmed_at);
  }

  // ---------------------------------------------------------------------------
  // Public actions (use the PUBLIC key), exactly like the app in the browser does.
  // ---------------------------------------------------------------------------

  /**
   * Try to log in with email + password. Returns the raw response, so tests can check
   * failures too (wrong password, no CAPTCHA token...).
   * captchaToken: the CAPTCHA token to send; pass null to send none.
   */
  async tryLogIn(
    email: string,
    password: string,
    captchaToken: string | null = TEST_CAPTCHA_TOKEN,
  ): Promise<APIResponse> {
    return this.request.post(`${this.url}/auth/v1/token`, {
      headers: { apikey: this.publishableKey },
      params: { grant_type: 'password' },
      data: {
        email,
        password,
        // This is where Supabase expects the CAPTCHA token.
        ...(captchaToken === null ? {} : { gotrue_meta_security: { captcha_token: captchaToken } }),
      },
    });
  }

  /** Log in and return the access token (fails the test if login fails). */
  async logIn(email: string, password: string): Promise<string> {
    const response = await this.tryLogIn(email, password);
    await expectOk(response, 'log in test user');
    const { access_token } = (await response.json()) as { access_token: string };
    return access_token;
  }

  /**
   * Try to sign up a new account. Returns the raw response (tests check failures).
   * captchaToken: pass null to send no CAPTCHA token.
   */
  async trySignUp(
    email: string,
    password: string,
    captchaToken: string | null = TEST_CAPTCHA_TOKEN,
  ): Promise<APIResponse> {
    return this.request.post(`${this.url}/auth/v1/signup`, {
      headers: { apikey: this.publishableKey },
      data: {
        email,
        password,
        ...(captchaToken === null ? {} : { gotrue_meta_security: { captcha_token: captchaToken } }),
      },
    });
  }

  /**
   * Ask for a password-reset email. Returns the raw response.
   * captchaToken: pass null to send no CAPTCHA token.
   */
  async tryRequestPasswordReset(
    email: string,
    captchaToken: string | null = TEST_CAPTCHA_TOKEN,
  ): Promise<APIResponse> {
    return this.request.post(`${this.url}/auth/v1/recover`, {
      headers: { apikey: this.publishableKey },
      data: {
        email,
        ...(captchaToken === null ? {} : { gotrue_meta_security: { captcha_token: captchaToken } }),
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Table access through the database API (PostgREST), as a user or as a visitor.
  // ---------------------------------------------------------------------------

  /**
   * Headers for table calls.
   * as = a user's access token → the database sees that user (role "authenticated").
   * as = null                  → a visitor who is not logged in (role "anon").
   */
  private restHeaders(as: string | null): Record<string, string> {
    return {
      apikey: this.publishableKey,
      ...(as === null ? {} : { Authorization: `Bearer ${as}` }),
      // Ask the database to send back the rows it changed, so tests can see if anything happened.
      Prefer: 'return=representation',
    };
  }

  /** Read rows: GET /rest/v1/<table>?<filters>. Example filters: { id: 'eq.<uuid>' }. */
  async select(table: string, as: string | null, filters: Record<string, string> = {}) {
    return this.request.get(`${this.url}/rest/v1/${table}`, {
      headers: this.restHeaders(as),
      params: { select: '*', ...filters },
    });
  }

  /** Add a row (or several at once, given as a list): POST /rest/v1/<table>. */
  async insert(
    table: string,
    as: string | null,
    row: Record<string, unknown> | Record<string, unknown>[],
  ) {
    return this.request.post(`${this.url}/rest/v1/${table}`, {
      headers: this.restHeaders(as),
      data: row,
    });
  }

  /** Change rows: PATCH /rest/v1/<table>?<filters>. */
  async update(
    table: string,
    as: string | null,
    filters: Record<string, string>,
    changes: Record<string, unknown>,
  ) {
    return this.request.patch(`${this.url}/rest/v1/${table}`, {
      headers: this.restHeaders(as),
      params: filters,
      data: changes,
    });
  }

  /** Delete rows: DELETE /rest/v1/<table>?<filters>. */
  async remove(table: string, as: string | null, filters: Record<string, string>) {
    return this.request.delete(`${this.url}/rest/v1/${table}`, {
      headers: this.restHeaders(as),
      params: filters,
    });
  }

  /**
   * Call a database function: POST /rest/v1/rpc/<name> with its inputs as JSON.
   * Example: rpc('save_guest', token, { p_guest_id: null, p_full_name: 'Sunil', ... }).
   * as = a user's access token, or null for a visitor who is not logged in.
   */
  async rpc(name: string, as: string | null, args: Record<string, unknown>) {
    return this.request.post(`${this.url}/rest/v1/rpc/${name}`, {
      headers: this.restHeaders(as),
      data: args,
    });
  }

  // ---------------------------------------------------------------------------
  // Edge Functions (our own server code), called exactly like the app calls them.
  // ---------------------------------------------------------------------------

  /**
   * Call the delete-account Edge Function (FR-04). Returns the raw response, so tests can check
   * refusals too.
   * as   = the login pass to send (a user's access token), or null to send none.
   * body = what to send; the app sends { confirm: 'DELETE' }.
   * Note: the PUBLIC key always goes in "apikey", like supabase-js does in the app.
   */
  async tryDeleteAccount(as: string | null, body: unknown = { confirm: 'DELETE' }) {
    return this.request.post(`${this.url}/functions/v1/delete-account`, {
      headers: {
        apikey: this.publishableKey,
        ...(as === null ? {} : { Authorization: `Bearer ${as}` }),
      },
      data: body,
    });
  }

  /**
   * Ask an Edge Function "may a page from this website call you?" the way a browser does before
   * a real call (a CORS "preflight": method OPTIONS, with an Origin header).
   * In:  the function's name (e.g. "delete-account") and the website address to ask for.
   * Out: the raw response; its "access-control-allow-origin" header holds the answer.
   */
  async tryFunctionPreflight(name: string, origin: string) {
    return this.request.fetch(`${this.url}/functions/v1/${name}`, {
      method: 'OPTIONS',
      headers: {
        Origin: origin,
        'Access-Control-Request-Method': 'POST',
        // The headers supabase-js sends with a real call.
        'Access-Control-Request-Headers': 'authorization, apikey, content-type, x-client-info',
      },
    });
  }

  // ---------------------------------------------------------------------------
  // Test data shortcuts (Arrange steps), done AS the user, like the app would.
  // ---------------------------------------------------------------------------

  /**
   * Create an event owned by a user (fast setup, no screen clicking).
   * In: the user's access token and the event's columns (see fixtures/data/events.ts).
   * Out: the saved row, including its new id. Cleanup: deleting the user deletes their events.
   */
  async createEvent(
    as: string,
    row: Record<string, unknown>,
  ): Promise<{ id: string; owner_id: string; title: string }> {
    const response = await this.insert('events', as, row);
    await expectOk(response, 'create test event');
    const [saved] = (await response.json()) as { id: string; owner_id: string; title: string }[];
    if (!saved) throw new Error('Could not create test event: the database returned no row');
    return saved;
  }

  /**
   * Create a guest owned by a user (fast setup).
   * In: the user's access token and the guest's columns (see fixtures/data/guests.ts).
   * Out: the saved row, including its new id. Cleanup: deleting the user deletes their guests.
   */
  async createGuest(
    as: string,
    row: Record<string, unknown>,
  ): Promise<{ id: string; owner_id: string; full_name: string }> {
    const response = await this.insert('guests', as, row);
    await expectOk(response, 'create test guest');
    const [saved] = (await response.json()) as {
      id: string;
      owner_id: string;
      full_name: string;
    }[];
    if (!saved) throw new Error('Could not create test guest: the database returned no row');
    return saved;
  }

  /**
   * Create many guests at once in ONE request (fast setup for big lists, e.g. 1,001 guests).
   * In: the user's access token and the guests' columns. Out: how many were saved.
   */
  async createGuests(as: string, rows: Record<string, unknown>[]): Promise<number> {
    const response = await this.insert('guests', as, rows);
    await expectOk(response, 'create test guests');
    return ((await response.json()) as unknown[]).length;
  }

  /**
   * Invite a user's guest to one of their events (= give the guest that event's tag, FR-10).
   * Out: the saved invitation row. Cleanup: deleting the user deletes their invitations.
   */
  async inviteGuest(
    as: string,
    guestId: string,
    eventId: string,
  ): Promise<{ id: string; owner_id: string; event_id: string; guest_id: string }> {
    const response = await this.insert('invitations', as, {
      guest_id: guestId,
      event_id: eventId,
    });
    await expectOk(response, 'invite test guest');
    const [saved] = (await response.json()) as {
      id: string;
      owner_id: string;
      event_id: string;
      guest_id: string;
    }[];
    if (!saved) throw new Error('Could not invite test guest: the database returned no row');
    return saved;
  }

  /**
   * Create a household of a user's guests, through save_household() like the app (FR-09).
   * In: the user's access token and the members' guest ids; the FIRST one is the main contact
   *     unless mainContactId is given. Optional name (a unique made-up one otherwise).
   * Out: the new household's id. Cleanup: deleting the user deletes their households.
   */
  async createHousehold(
    as: string,
    memberIds: string[],
    options: { name?: string; mainContactId?: string } = {},
  ): Promise<string> {
    const response = await this.rpc('save_household', as, {
      p_household_id: null,
      p_name: options.name ?? `Perera family ${randomUUID().slice(0, 8)}`,
      p_member_ids: memberIds,
      p_main_contact_id: options.mainContactId ?? memberIds[0] ?? null,
    });
    await expectOk(response, 'create test household');
    return (await response.json()) as string;
  }
}

// Helper: stop with a clear message if a setup/cleanup call failed.
// The response BODY is included (it has the reason), but never the request (it has keys).
async function expectOk(response: APIResponse, what: string): Promise<void> {
  if (!response.ok()) {
    throw new Error(`Could not ${what}: HTTP ${response.status()} ${await response.text()}`);
  }
}

// Same as expectOk, for admin calls (Node's Response: `ok` and `status` are values, not methods).
async function expectAdminOk(response: Response, what: string): Promise<void> {
  if (!response.ok) {
    throw new Error(`Could not ${what}: HTTP ${response.status} ${await response.text()}`);
  }
}
