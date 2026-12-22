// google-login.spec.ts: end-to-end tests for "Continue with Google" (FR-01, issue #2 F1c).
//
// Automated tests NEVER log in to a real Google account (docs/test-strategy.md: Google's own
// screens belong to Google, and a script logging in to Google would be blocked by design).
// Instead, these tests check OUR side of the journey:
//   - the button sends the browser to Supabase's Google sign-in with the right return address
//     and the secure "PKCE" code. The trip is stopped right there: a fake page stands in for
//     Supabase/Google, so nothing leaves this computer;
//   - coming back "cancelled" (FR-01-AC3) or with a made-up code leaves the person logged out,
//     on the Login page, with a friendly message.
// The real Google login (FR-01-AC1, AC2) is checked by hand on the preview: TC-ACCOUNT-016 to 020.

import { test, expect } from '../fixtures';
import type { Locator, Page } from '@playwright/test';

/** Supabase's sign-in address: the first stop on the way to Google. */
const SIGN_IN_ADDRESS = '**/auth/v1/authorize**';

// Fake answers below use page.route. On WebKit (iPhone) the app's offline helper (service worker)
// could let requests slip past page.route, so it's switched off in this file
// (docs/test-strategy.md section 8).
test.use({ serviceWorkers: 'block' });

/**
 * Stop the trip to Google at its first step: Supabase's sign-in address (/auth/v1/authorize).
 * A stand-in answers instead, so the test never reaches Supabase's Google settings or Google.
 * In:  the page, and optionally `comeBackTo`: an address in our app. Without it, the stand-in shows
 *      a small fake page. With it, the stand-in sends the browser straight back there, the way
 *      Supabase does after Google's screen (e.g. "/auth/callback?error=access_denied").
 * Out: nothing. The tests catch the request itself with pressGoogleButton (below).
 */
async function stopAtSupabaseSignIn(page: Page, comeBackTo?: string): Promise<void> {
  // Step 1: the stand-in page. With comeBackTo, a one-line script sends the browser straight on
  // (as Supabase's "go back to the app" answer does). A script is used rather than a faked
  // "302 redirect" answer, because WebKit (iPhone) can't fake redirects in tests.
  // The address is made complete (http://.../auth/callback?...) from the page the test is on
  // (our app), and JSON.stringify writes it safely inside the script.
  const backTo = comeBackTo ? new URL(comeBackTo, page.url()).href : null;
  const body = backTo
    ? `<!doctype html><html lang="en"><title>Stand-in</title><script>location.replace(${JSON.stringify(backTo)});</script></html>`
    : '<!doctype html><html lang="en"><title>Stand-in</title><h1>Stand-in for Google</h1></html>';

  // Step 2: answer every request to Supabase's sign-in address with the stand-in page.
  await page.route(SIGN_IN_ADDRESS, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body }),
  );
}

/**
 * Press "Continue with Google" and catch the browser's request to Supabase's sign-in address.
 * In:  the page and the button. Out: the address the browser asked for (to check its parts).
 * Waiting and pressing start together (Promise.all), so the request can't slip by unseen.
 */
async function pressGoogleButton(page: Page, button: Locator): Promise<URL> {
  const [request] = await Promise.all([page.waitForRequest(SIGN_IN_ADDRESS), button.click()]);
  return new URL(request.url());
}

/** True if a login session is saved in this browser (supabase-js keeps it under "sb-...-auth-token"). */
async function hasSavedSession(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    Object.keys(window.localStorage).some(
      (key) => key.startsWith('sb-') && key.endsWith('-auth-token'),
    ),
  );
}

test.describe('Continue with Google', () => {
  test('FR-01-AC1 the Login page button sends the browser to Google sign-in with our return page and a secure code @regression @security', async ({
    page,
    loginPage,
    baseURL,
  }) => {
    // Arrange: stop the trip at Supabase's sign-in address, and open Login.
    await stopAtSupabaseSignIn(page);
    await loginPage.goto();

    // Act: press "Continue with Google".
    const address = await pressGoogleButton(page, loginPage.googleButton);

    // Assert 1: the browser really left for the sign-in (the stand-in page is showing).
    await expect(page.getByRole('heading', { name: 'Stand-in for Google' })).toBeVisible();
    // Assert 2: it asked for GOOGLE, and to come back to OUR /auth/callback page.
    expect(address.searchParams.get('provider')).toBe('google');
    expect(address.searchParams.get('redirect_to')).toBe(new URL('/auth/callback', baseURL).href);
    // Assert 3: the secure PKCE flow is used: a code challenge (a fingerprint of a secret kept in
    // this browser) is sent, made with SHA-256. Only this browser can finish the sign-in.
    expect(address.searchParams.get('code_challenge')?.length ?? 0).toBeGreaterThanOrEqual(43);
    expect(address.searchParams.get('code_challenge_method')?.toLowerCase()).toBe('s256');
    // Assert 4: Google is asked to always show its account chooser (shared family phones).
    expect(address.searchParams.get('prompt')).toBe('select_account');
  });

  test('FR-01-AC2 the Sign-up page has the same button, so a first-time Google user can start there @regression', async ({
    page,
    signUpPage,
    baseURL,
  }) => {
    // Arrange: stop the trip at Supabase's sign-in address, and open Sign-up.
    await stopAtSupabaseSignIn(page);
    await signUpPage.goto();

    // Act: press "Continue with Google".
    const address = await pressGoogleButton(page, signUpPage.googleButton);

    // Assert: the same Google sign-in, coming back to the same page. (Supabase creates the
    // account on the first Google login; that part is checked by hand: TC-ACCOUNT-016.)
    expect(address.searchParams.get('provider')).toBe('google');
    expect(address.searchParams.get('redirect_to')).toBe(new URL('/auth/callback', baseURL).href);
  });

  test("FR-01-AC3 cancelling on Google's screen returns to Login, still logged out, with a friendly message @regression", async ({
    page,
    loginPage,
  }) => {
    // Arrange: the stand-in sends the browser back the way Supabase does when the person presses
    // Cancel on Google's screen. The description text is made up: it must never be shown (it
    // comes from outside our app).
    await loginPage.goto();
    await stopAtSupabaseSignIn(
      page,
      '/auth/callback?error=access_denied&error_code=provider_error' +
        '&error_description=Injected+text+from+the+link',
    );

    // Act: press "Continue with Google"; the browser goes out and comes back "cancelled".
    await pressGoogleButton(page, loginPage.googleButton);

    // Assert 1: on the Login page (no error page), with our own translated message.
    await expect(loginPage.heading).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.formError).toHaveText(
      "Google sign-in was cancelled. You're still logged out.",
    );
    // Assert 2: the text from the link is not shown anywhere.
    await expect(page.getByText('Injected text from the link')).toHaveCount(0);
    // Assert 3: still logged out: no session saved, and the dashboard sends us back to Login.
    expect(await hasSavedSession(page)).toBe(false);
    await page.goto('/dashboard');
    await expect(loginPage.heading).toBeVisible();
  });

  test('FR-01-AC3 a made-up return code does not log anyone in @regression @security', async ({
    page,
    loginPage,
  }) => {
    // Arrange: the stand-in sends the browser back with a code Supabase never issued.
    // The sign-in really starts in this browser first (so it holds the PKCE secret), and our
    // callback page really asks the local Supabase to swap the code.
    await loginPage.goto();
    await stopAtSupabaseSignIn(page, '/auth/callback?code=made-up-code-0000');

    // Act: press "Continue with Google"; the browser goes out and comes back with the fake code.
    await pressGoogleButton(page, loginPage.googleButton);

    // Assert: Supabase refused it: Login page, friendly message, no session.
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.formError).toHaveText(
      "We couldn't log you in with Google. Please try again.",
    );
    expect(await hasSavedSession(page)).toBe(false);
  });

  test('FR-01-AC3 opening the return page with nothing in it goes to Login, not an endless "please wait" @regression', async ({
    page,
    loginPage,
  }) => {
    // Act: open /auth/callback by hand, with no code and no error.
    await page.goto('/auth/callback');

    // Assert: Login page with the "try again" message.
    await expect(loginPage.heading).toBeVisible();
    await expect(loginPage.formError).toHaveText(
      "We couldn't log you in with Google. Please try again.",
    );
  });
});
