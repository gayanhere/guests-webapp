// supabase-api.ts: talk to the (local or invite-test) Supabase directly, without the browser.
//
// Selenium/Java comparison: this is like a RestAssured helper class. Tests use it to
//   - create a test user that is already confirmed (fast setup, no email clicking),
//   - log that user in and get their "access token" (their logged-in pass),
//   - read/write tables AS that user, or as a visitor who is not logged in,
//   - delete the user again after the test (cleanup).
//
// It uses Playwright's built-in `request` object (an HTTP client), so every call
// shows up in the Playwright trace when a test fails.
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
  private readonly secretKey = requiredEnv('SUPABASE_SECRET_KEY');

  constructor(private readonly request: APIRequestContext) {}

  // ---------------------------------------------------------------------------
  // Admin actions (use the SECRET key). Only for setting up and cleaning up tests.
  // ---------------------------------------------------------------------------

  // The headers that say "I am the admin". The secret key goes in both places Supabase checks.
  private adminHeaders(): Record<string, string> {
    return { apikey: this.secretKey, Authorization: `Bearer ${this.secretKey}` };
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
    const response = await this.request.post(`${this.url}/auth/v1/admin/users`, {
      headers: this.adminHeaders(),
      data: {
        email,
        password,
        email_confirm: true,
        // Same place the sign-up page puts the language; the database copies it into "profiles".
        user_metadata: { language: options.language ?? 'en' },
      },
    });
    await expectOk(response, 'create test user');
    const { id } = (await response.json()) as { id: string };

    // Step 2: log in to get the user's access token.
    const accessToken = await this.logIn(email, password);
    return { id, email, password, accessToken };
  }

  /** Delete a user by id. Their profile is deleted with them (ON DELETE CASCADE). */
  async deleteUser(id: string): Promise<void> {
    const response = await this.request.delete(`${this.url}/auth/v1/admin/users/${id}`, {
      headers: this.adminHeaders(),
    });
    // 404 = already gone (e.g. the test deleted it itself): fine for cleanup.
    if (response.status() !== 404) await expectOk(response, 'delete test user');
  }

  /**
   * Find a user by exact email (for users created through the sign-up SCREEN, whose id the
   * test doesn't know). Out: the id, or undefined if there is no such user.
   */
  async findUserIdByEmail(email: string): Promise<string | undefined> {
    // Supabase's "filter" matches part of the email, so we double-check the full address below.
    const response = await this.request.get(`${this.url}/auth/v1/admin/users`, {
      headers: this.adminHeaders(),
      params: { filter: email },
    });
    await expectOk(response, 'find test user');
    const { users } = (await response.json()) as { users: { id: string; email?: string }[] };
    return users.find((user) => user.email === email)?.id;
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
    const response = await this.request.get(`${this.url}/auth/v1/admin/users/${id}`, {
      headers: this.adminHeaders(),
    });
    await expectOk(response, 'read test user');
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

  /** Add a row: POST /rest/v1/<table>. */
  async insert(table: string, as: string | null, row: Record<string, unknown>) {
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
}

// Helper: stop with a clear message if a setup/cleanup call failed.
// The response BODY is included (it has the reason), but never the request (it has keys).
async function expectOk(response: APIResponse, what: string): Promise<void> {
  if (!response.ok()) {
    throw new Error(`Could not ${what}: HTTP ${response.status()} ${await response.text()}`);
  }
}
