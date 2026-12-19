// delete-account.spec.ts: PREVIEW check. Is the delete-account function on invite-test locked down?
//
// Runs against the real cloud function on invite-test (deployed with the owner's OK), with ONLY
// the public key, like a stranger's script or another website would. Nothing is deleted: every
// call here must be refused. (Logged-in deletion can't be automated on invite-test, because its
// real CAPTCHA blocks automated logins; it is tested on the local copy and by hand,
// TC-ACCOUNT-013/014.)
//
// Covers:
//   FR-04-AC2, NFR-01: callers who are not logged in are refused.
//   NFR-07: only our own app may call the function from a browser (CORS). This can only be
//           checked in the cloud: the LOCAL Supabase gateway answers "any website may call"
//           by itself (architecture section 2.1).

import { test, expect } from '../fixtures';

// Websites that must NOT get permission. The second one starts like ours, to catch a careless
// "starts with" check.
const FOREIGN_ORIGINS = ['https://evil.example', 'https://guests-webapp.pages.dev.evil.example'];

test.describe('Preview (invite-test): delete-account function', () => {
  test('FR-04-AC2 callers who are not logged in are refused @security', async ({ api }) => {
    // Act + Assert: no login pass, and the PUBLIC key pretending to be one: both refused.
    // (Nothing can be deleted: there is no user to delete.)
    const noPass = await api.tryDeleteAccount(null);
    expect(noPass.status()).toBe(401);

    const publicKeyAsPass = await api.tryDeleteAccount(process.env.SUPABASE_PUBLISHABLE_KEY ?? '');
    expect(publicKeyAsPass.status()).toBe(401);
  });

  test('NFR-07 our own preview site may call the function from a browser @security', async ({
    api,
    baseURL,
  }) => {
    // Arrange: the preview's own address, e.g. https://feature-2-delete-account.guests-webapp.pages.dev
    const ourOrigin = new URL(baseURL ?? '').origin;

    // Act: the browser's "may I?" question, as asked by a page on our preview.
    const response = await api.tryFunctionPreflight('delete-account', ourOrigin);

    // Assert: allowed, for exactly our address.
    expect(response.ok()).toBe(true);
    expect(response.headers()['access-control-allow-origin']).toBe(ourOrigin);
  });

  for (const origin of FOREIGN_ORIGINS) {
    test(`NFR-07 another website (${origin}) may not call the function from a browser @security`, async ({
      api,
    }) => {
      // Act: the same "may I?" question, as asked by a page on another website.
      const response = await api.tryFunctionPreflight('delete-account', origin);

      // Assert: no permission header at all (so neither that website nor "*" = any website).
      expect(response.headers()['access-control-allow-origin']).toBeUndefined();
    });
  }
});
