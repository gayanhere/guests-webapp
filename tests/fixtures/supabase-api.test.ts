// supabase-api.test.ts: unit tests that the ADMIN (secret) key never passes through Playwright.
//
// Why this matters (security rule 3, NFR-02): Playwright writes every call made with its
// `request` object, headers included, into failure traces and error "call logs". Those end up in
// CI logs and downloadable reports. Admin calls must therefore go through Node's own `fetch`.
//
// How we test it, without any real Supabase:
//   - a FAKE Playwright `request` object writes down every call it receives (a "spy");
//   - a FAKE `fetch` answers the admin calls;
//   - after each action we check the spy's notes never contain the secret key.
// Selenium/Java comparison: like a Mockito mock of the HTTP client plus verify(...).

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { APIRequestContext } from '@playwright/test';
import { SupabaseApi } from './supabase-api';

// Made-up values. The key is long and unique so a search for it can't match by accident.
const FAKE_URL = 'http://127.0.0.1:54321';
const FAKE_PUBLISHABLE_KEY = 'sb_publishable_fake-public-key';
const FAKE_SECRET_KEY = 'sb_secret_FAKE-admin-key-for-unit-tests-0123456789';

/** One call the fake Playwright `request` received: which method, which address, which options. */
interface RecordedCall {
  method: string;
  url: string;
  options: unknown;
}

/**
 * Build a fake Playwright `request` that records every call and always answers "200 OK"
 * with a pretend login token (enough for createUser's log-in step).
 * Out: the fake (to hand to SupabaseApi) and the list of calls it received.
 */
function makeRecordingRequest(): { request: APIRequestContext; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  // A pretend Playwright response: ok() and status() are methods on the real one too.
  const okResponse = {
    ok: () => true,
    status: () => 200,
    json: async () => ({ access_token: 'fake-user-access-token' }),
    text: async () => '{}',
  };
  // Each HTTP method writes down what it was asked to do, then answers OK.
  const record = (method: string) => async (url: string, options?: unknown) => {
    calls.push({ method, url, options });
    return okResponse;
  };
  const request = {
    get: record('GET'),
    post: record('POST'),
    patch: record('PATCH'),
    delete: record('DELETE'),
  } as unknown as APIRequestContext;
  return { request, calls };
}

/** True if the secret key appears anywhere in what the fake Playwright `request` was given. */
function playwrightSawSecret(calls: RecordedCall[]): boolean {
  return JSON.stringify(calls).includes(FAKE_SECRET_KEY);
}

// The fake `fetch`. Each test decides what it answers.
const fakeFetch = vi.fn<typeof fetch>();

beforeEach(() => {
  // Arrange (for every test): the settings SupabaseApi reads, and the fake fetch.
  vi.stubEnv('SUPABASE_URL', FAKE_URL);
  vi.stubEnv('SUPABASE_PUBLISHABLE_KEY', FAKE_PUBLISHABLE_KEY);
  vi.stubEnv('SUPABASE_SECRET_KEY', FAKE_SECRET_KEY);
  vi.stubGlobal('fetch', fakeFetch);
});

afterEach(() => {
  // Clean up: put the real settings and the real fetch back, forget recorded calls.
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fakeFetch.mockReset();
});

/** A JSON answer from the fake fetch, e.g. jsonResponse(200, { id: 'abc' }). */
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Admin key stays out of Playwright (traces, call logs, CI reports)', () => {
  test('NFR-02 createUser sends the admin call through fetch, not through Playwright', async () => {
    // Arrange: fetch answers "user created".
    fakeFetch.mockResolvedValueOnce(jsonResponse(200, { id: 'new-user-id' }));
    const { request, calls } = makeRecordingRequest();
    const api = new SupabaseApi(request);

    // Act
    const user = await api.createUser();

    // Assert: the admin call went to fetch, carrying the key (so the admin API accepts it)...
    expect(fakeFetch).toHaveBeenCalledTimes(1);
    const [address, init] = fakeFetch.mock.calls[0]!;
    expect(String(address)).toBe(`${FAKE_URL}/auth/v1/admin/users`);
    expect(init?.method).toBe('POST');
    expect(JSON.stringify(init?.headers)).toContain(FAKE_SECRET_KEY);
    // ...Playwright only saw the PUBLIC log-in call, and never the key.
    expect(calls.map((call) => call.url)).toEqual([`${FAKE_URL}/auth/v1/token`]);
    expect(playwrightSawSecret(calls)).toBe(false);
    // And the user came back as usual.
    expect(user.id).toBe('new-user-id');
    expect(user.accessToken).toBe('fake-user-access-token');
  });

  test('NFR-02 deleteUser, findUserIdByEmail and isEmailConfirmed never use Playwright', async () => {
    // Arrange: fetch answers every admin call; the user list contains our made-up user.
    fakeFetch.mockImplementation(async (address) => {
      const path = new URL(String(address)).pathname;
      if (path === '/auth/v1/admin/users') {
        return jsonResponse(200, { users: [{ id: 'user-1', email: 'a@example.test' }] });
      }
      if (path === '/auth/v1/admin/users/user-1') {
        return jsonResponse(200, { email_confirmed_at: '2026-12-11T10:00:00Z' });
      }
      return jsonResponse(200, {});
    });
    const { request, calls } = makeRecordingRequest();
    const api = new SupabaseApi(request);

    // Act: every admin action.
    const id = await api.findUserIdByEmail('a@example.test');
    const confirmed = await api.isEmailConfirmed('a@example.test');
    await api.deleteUser('user-1');
    await api.deleteUserByEmail('a@example.test');

    // Assert: they worked, all through fetch, and Playwright received nothing at all.
    expect(id).toBe('user-1');
    expect(confirmed).toBe(true);
    expect(fakeFetch).toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  test('NFR-02 a refused admin call reports the reason without the key', async () => {
    // Arrange: the admin API answers "500 server error".
    fakeFetch.mockResolvedValueOnce(jsonResponse(500, { msg: 'database is down' }));
    const api = new SupabaseApi(makeRecordingRequest().request);

    // Act + Assert: the error has the status and the reason, but not the key.
    const failure = api.deleteUser('user-1');
    await expect(failure).rejects.toThrow(/Could not delete test user: HTTP 500.*database is down/);
    await expect(failure).rejects.not.toThrow(FAKE_SECRET_KEY);
  });

  test('NFR-02 a network failure is reported with the key blanked out', async () => {
    // Arrange: the worst case: the network error's reason somehow contains the key.
    fakeFetch.mockRejectedValueOnce(
      new TypeError('fetch failed', {
        cause: new Error(`connect ECONNRESET (sent ${FAKE_SECRET_KEY})`),
      }),
    );
    const api = new SupabaseApi(makeRecordingRequest().request);

    // Act + Assert: the message keeps the useful part (ECONNRESET) and hides the key.
    const failure = api.findUserIdByEmail('a@example.test');
    await expect(failure).rejects.toThrow(
      'Admin call GET users failed: connect ECONNRESET (sent [hidden])',
    );
    await expect(failure).rejects.not.toThrow(FAKE_SECRET_KEY);
  });
});

describe('Without an admin key (preview checks run like this, by design)', () => {
  test('NFR-02 public calls work, and admin calls stop with a clear message', async () => {
    // Arrange: no admin key at all, like the "Preview checks" CI job.
    vi.stubEnv('SUPABASE_SECRET_KEY', '');
    const { request, calls } = makeRecordingRequest();

    // Act 1: creating the helper and making a PUBLIC call both work.
    const api = new SupabaseApi(request);
    await api.tryRequestPasswordReset('a@example.test', null);

    // Assert 1: the public call went out (through Playwright, as public calls should).
    expect(calls.map((call) => call.url)).toEqual([`${FAKE_URL}/auth/v1/recover`]);

    // Act 2 + Assert 2: an ADMIN call refuses to start, naming the missing setting.
    await expect(api.deleteUser('user-1')).rejects.toThrow('SUPABASE_SECRET_KEY is not set');
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});
