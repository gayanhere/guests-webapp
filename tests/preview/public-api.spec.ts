// public-api.spec.ts: PREVIEW check. Is invite-test locked down as it should be?
//
// Calls invite-test directly with ONLY the public (publishable) key, like a stranger's script
// would. No admin key exists in this job, by design. Nothing is created: every request here
// must be refused before anything happens (no account, no email).
//
// Covers:
//   NFR-05, FR-02-AC3: sign up, log in and password reset refuse a MISSING CAPTCHA token, and
//           refuse Cloudflare's public FAKE token. The fake one passes Cloudflare's always-pass
//           TEST secret, so refusing it proves invite-test uses the REAL secret
//           (the automated part of TC-ACCOUNT-012).
//   NFR-01: a visitor who is not logged in can't read profiles, events, guests or invitations,
//           and can't call the save_guest() database function (F3a, #4). These also prove the
//           F3a migration reached invite-test.

import { test, expect } from '../fixtures';
import { TEST_CAPTCHA_TOKEN, uniqueEmail, uniquePassword } from '../fixtures/supabase-api';
import { saveGuestArgs } from '../fixtures/data/guests';

// Postgres' "permission denied" code (the same as in tests/access/).
const PERMISSION_DENIED = '42501';

// The two kinds of bad CAPTCHA token: none at all, and Cloudflare's public fake test token.
const BAD_TOKENS = [
  { name: 'no CAPTCHA token', token: null },
  { name: "Cloudflare's fake test token", token: TEST_CAPTCHA_TOKEN },
] as const;

test.describe('Preview (invite-test): CAPTCHA is enforced with the real secret', () => {
  for (const { name, token } of BAD_TOKENS) {
    test(`NFR-05 sign up, log in and password reset refuse ${name} @security`, async ({ api }) => {
      // Arrange: made-up details (.test addresses can never belong to a real person).
      const email = uniqueEmail('preview-captcha');
      const password = uniquePassword();

      // Act: the three public account actions, each with the bad token.
      const responses = [
        await api.trySignUp(email, password, token),
        await api.tryLogIn(email, password, token),
        await api.tryRequestPasswordReset(email, token),
      ];

      // Assert: all three refused by the CAPTCHA check (status 400, "captcha_failed").
      for (const response of responses) {
        expect(response.status()).toBe(400);
        expect(await response.json()).toMatchObject({ error_code: 'captcha_failed' });
      }
    });
  }
});

test.describe('Preview (invite-test): visitors who are not logged in see nothing', () => {
  for (const table of ['profiles', 'events', 'guests', 'invitations']) {
    test(`NFR-01 a visitor who is not logged in can't read ${table} @security`, async ({ api }) => {
      // Act: read the table as a visitor (public key only, no logged-in user).
      const response = await api.select(table, null);

      // Assert: refused outright ("permission denied"), not just an empty list.
      expect(response.status()).toBe(401);
      expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });
    });
  }

  test("NFR-01 a visitor who is not logged in can't call save_guest @security", async ({ api }) => {
    // Act: call the "save a guest" database function as a visitor. Nothing can be saved: the
    // call is refused before the function runs.
    const response = await api.rpc('save_guest', null, saveGuestArgs());

    // Assert: refused outright ("permission denied").
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });
  });
});
