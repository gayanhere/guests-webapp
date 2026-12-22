// google-login.spec.ts: PREVIEW check. Is "Continue with Google" wired up on the preview and
// on invite-test? (FR-01, issue #2 F1c)
//
// Nothing logs in to Google here: automated tests never do (docs/test-strategy.md). Two checks:
//   1. The deployed app: pressing the button sends the browser to invite-test's sign-in address,
//      asking for Google and to come back to THIS preview's /auth/callback. The trip is stopped
//      there by a stand-in page, so Google is never contacted from the browser.
//   2. invite-test itself: its sign-in address sends people on to Google's real sign-in screen,
//      with our Google client set up and Supabase's own return address. This proves the Google
//      provider is switched on and configured (owner set it up in the dashboards, 2026-12-22).
// The real login, and that a crafted link can't send people to another website afterwards,
// are checked by hand: TC-ACCOUNT-016 to 023.

import { test, expect } from '../fixtures';

// The preview uses the real login service on invite-test (playwright.config.ts checks the address).
const SUPABASE_URL = process.env.SUPABASE_URL ?? '';

// Fake answers use page.route; switch off the app's service worker so WebKit can't bypass them
// (docs/test-strategy.md section 8).
test.use({ serviceWorkers: 'block' });

test.describe('Preview (invite-test): Continue with Google', () => {
  test('FR-01-AC1 the deployed button starts Google sign-in on invite-test and asks to come back to this preview @security', async ({
    page,
    loginPage,
    baseURL,
  }) => {
    // Arrange: a stand-in page answers invite-test's sign-in address, so the browser stops there.
    await page.route('**/auth/v1/authorize**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><title>Stand-in</title><h1>Stand-in for Google</h1></html>',
      }),
    );
    await loginPage.goto();

    // Act: press "Continue with Google" and catch the request the browser makes.
    const [request] = await Promise.all([
      page.waitForRequest('**/auth/v1/authorize**'),
      loginPage.googleButton.click(),
    ]);
    const address = new URL(request.url());

    // Assert: it went to invite-test (not anywhere else), asked for Google, and asked to come
    // back to this preview's /auth/callback page with the secure PKCE code.
    expect(address.origin).toBe(new URL(SUPABASE_URL).origin);
    expect(address.searchParams.get('provider')).toBe('google');
    expect(address.searchParams.get('redirect_to')).toBe(new URL('/auth/callback', baseURL).href);
    expect(address.searchParams.get('code_challenge_method')?.toLowerCase()).toBe('s256');
  });

  test('FR-01-AC1 invite-test sends the browser on to Google with our Google client @security', async ({
    request,
    baseURL,
  }) => {
    // Act: ask invite-test's sign-in address for Google, like the browser does, but don't follow
    // the answer (maxRedirects: 0), so Google's site is never opened.
    const response = await request.get(`${SUPABASE_URL}/auth/v1/authorize`, {
      params: { provider: 'google', redirect_to: new URL('/auth/callback', baseURL).href },
      maxRedirects: 0,
    });

    // Assert 1: "go to this other address" (a 3xx answer), not an error such as
    // "provider is not enabled".
    expect(response.status()).toBeGreaterThanOrEqual(300);
    expect(response.status()).toBeLessThan(400);

    // Assert 2: the other address is Google's real sign-in screen, with a client ID (our Google
    // app) and Supabase's own return address (the one registered in Google Cloud).
    const google = new URL(response.headers()['location'] ?? 'about:blank');
    expect(google.origin).toBe('https://accounts.google.com');
    expect(google.searchParams.get('client_id') ?? '').not.toBe('');
    expect(google.searchParams.get('redirect_uri')).toBe(`${SUPABASE_URL}/auth/v1/callback`);
    // Only the basic details are asked for: email and name (no access to mail, files, etc.).
    expect(google.searchParams.get('scope')).toBe('email profile');
  });
});
