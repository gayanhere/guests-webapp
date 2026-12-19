// delete-account.spec.ts (E2E): deleting an account through the screens (FR-04, issue #2).
//
// Covers:
//   FR-04-AC1: the red button works only after typing DELETE.
//   FR-04-AC2: deleting logs this browser out, shows "Your account has been deleted", removes the
//              saved login, and the old email + password no longer work. Other devices that are
//              still logged in find out too: on reload, and when the user comes back to the tab.
//   FR-04-AC5: if the server fails, nothing changes, the user sees a message and can try again.
//   NFR-12:    the Settings page (also with its error showing) and the "account deleted" page
//              pass the accessibility scan in si, ta and en.

import { test, expect } from '../fixtures';
import type { Page } from '@playwright/test';
import { eventRow } from '../fixtures/data/events';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { AccountDeletedPage } from '../pages/DeleteAccountPages';
import type { LanguageCode } from '../pages/HomePage';

/**
 * How long to wait for the REAL server's answer to "delete my account" (default waits are 5 s).
 * Why longer: the local function runner starts a fresh copy of the function on its first call,
 * which took up to ~17 s while the whole suite runs in parallel (a Pixel run failed at 5 s on
 * 2026-12-19 while the page correctly showed "Deleting…"). Used ONLY where the test waits for
 * that answer; what the test checks is unchanged. See docs/risks.md K-31.
 */
const DELETE_ANSWER_TIMEOUT = 20_000;

/** Names of what Supabase saved in this browser for the login (keys start with "sb-"). */
async function savedSessionKeys(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Object.keys(window.localStorage).filter((key) => key.startsWith('sb-')),
  );
}

/**
 * Make the server's delete-account answer fail with "500 delete_failed" in this browser only.
 * Needs the app's service worker switched off (see SERVER_FAILS below).
 */
async function makeDeletingFail(page: Page): Promise<void> {
  await page.route('**/functions/v1/delete-account', (route) =>
    route.fulfill({ status: 500, json: { error: 'delete_failed' } }),
  );
}

// Tests that fake a server failure with page.route() must switch the app's service worker off.
// Why: the PWA's service worker (it makes the app installable) handles the page's network calls,
// and in WebKit (our iPhone setup) Playwright can't intercept calls that go through it, so the
// REAL server would answer and the account would really be deleted. Playwright's documented fix
// is serviceWorkers: 'block'. The other tests keep the service worker, like real users.
const SERVER_FAILS = { serviceWorkers: 'block' } as const;

test.describe('Delete my account', () => {
  test('FR-04-AC1 the delete button works only after typing DELETE @regression', async ({
    page,
    api,
    dashboardPage,
    settingsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in; open Settings from the link on "My events".
    await logIn(userA);
    await dashboardPage.settingsLink.click();
    await expect(settingsPage.heading).toBeVisible();

    // Assert 1: the page says WHICH account would be deleted, the box is labelled (screen
    // readers read the label), and the button starts greyed out.
    await expect(settingsPage.accountEmail).toHaveText(`Account: ${userA.email}`);
    await expect(page.getByLabel('To confirm, type DELETE')).toBeVisible();
    await expect(settingsPage.deleteButton).toBeDisabled();

    // Act + Assert 2: almost-right words keep it greyed out.
    for (const word of ['delete', 'DELET', 'DELETE IT', 'à¶¸à¶šà¶±à·Šà¶±']) {
      await settingsPage.typeConfirmation(word);
      await expect(settingsPage.deleteButton, word).toBeDisabled();
    }

    // Act + Assert 3: the exact word makes it work (a space a phone keyboard adds is forgiven).
    await settingsPage.typeConfirmation('DELETE ');
    await expect(settingsPage.deleteButton).toBeEnabled();

    // Assert 4: typing alone deleted nothing. "Back to my events" still shows the user's page.
    expect(await api.userExists(userA.id)).toBe(true);
    await settingsPage.backToEventsLink.click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test('FR-04-AC2 deleting logs out, shows the deleted page, and the old login no longer works @smoke @security @regression', async ({
    page,
    api,
    loginPage,
    dashboardPage,
    settingsPage,
    accountDeletedPage,
    logIn,
    userA,
  }) => {
    // Arrange: A has an event, is logged in, and a login is saved in the browser.
    const event = await api.createEvent(userA.accessToken, eventRow());
    await logIn(userA);
    await expect(dashboardPage.eventCard(event.title)).toBeVisible();
    expect(await savedSessionKeys(page)).not.toEqual([]);
    await settingsPage.goto();

    // Act: type DELETE and press the red button.
    await settingsPage.deleteAccount();

    // Assert 1: "Your account has been deleted", and the saved login is gone from the browser.
    await expect(accountDeletedPage.heading).toBeVisible({ timeout: DELETE_ANSWER_TIMEOUT });
    await expect(page).toHaveURL(/\/account-deleted$/);
    await expect.poll(() => savedSessionKeys(page)).toEqual([]);

    // Assert 2: the account is really gone on the server.
    expect(await api.userExists(userA.id)).toBe(false);

    // Assert 3: Back never shows the old pages' data.
    await page.goBack();
    await expect(dashboardPage.loggedInAs).toBeHidden();
    await expect(page.getByText(event.title)).toBeHidden();

    // Assert 4: the old email + password are refused with the usual neutral message.
    await loginPage.goto();
    await loginPage.logIn(userA.email, userA.password);
    await expect(loginPage.formError).toHaveText('Email or password is incorrect.');
  });

  test('FR-04-AC2 other devices still logged in are logged out when the account is deleted @security @regression', async ({
    page,
    browser,
    baseURL,
    api,
    logIn,
    dashboardPage,
    accountDeletedPage,
    userA,
  }) => {
    // Two logins through the screen (each with the CAPTCHA) take a while, especially on the
    // iPhone (WebKit) setup: give this test 3x the usual time limit.
    test.slow();

    // Arrange 1: "the phone" = this test's page, logged in on "My events".
    await logIn(userA);

    // Arrange 2: "the laptop" = a second, separate browser (own storage), also logged in.
    const laptop = await browser.newContext({ baseURL });
    try {
      const laptopPage = await laptop.newPage();
      const laptopLogin = new LoginPage(laptopPage);
      await laptopLogin.goto();
      await laptopLogin.logIn(userA.email, userA.password);
      await expect(new DashboardPage(laptopPage).heading).toBeVisible();

      // Act: the account is deleted somewhere else (straight through the server, like a third
      // device would; the screen flow itself is tested above).
      expect((await api.tryDeleteAccount(userA.accessToken)).status()).toBe(200);

      // Assert 1: the phone still shows the old page until the app checks again...
      await expect(dashboardPage.heading).toBeVisible();

      // Act + Assert 2: ...the user switches back to the app's tab (from WhatsApp, say): the
      // browser fires "visibilitychange", the app checks, and shows "account deleted".
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await expect(accountDeletedPage.heading).toBeVisible();
      await expect.poll(() => savedSessionKeys(page)).toEqual([]);

      // Act + Assert 3: the laptop reloads the page: the start-up check finds the account gone.
      await laptopPage.reload();
      await expect(new AccountDeletedPage(laptopPage).heading).toBeVisible();
      await expect.poll(() => savedSessionKeys(laptopPage)).toEqual([]);
    } finally {
      // Cleanup: close the laptop browser even if the test failed.
      await laptop.close();
    }
  });
});

test.describe('Delete my account when the server fails', () => {
  test.use(SERVER_FAILS);

  test('FR-04-AC5 when deleting fails, the account stays and the user can try again @regression', async ({
    page,
    api,
    settingsPage,
    accountDeletedPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on Settings; the server's answer is made to fail in this browser.
    await logIn(userA);
    await settingsPage.goto();
    await makeDeletingFail(page);

    // Act 1: type DELETE and press the button.
    await settingsPage.deleteAccount();

    // Assert 1: a clear message; still on Settings; the account still exists; button usable.
    await expect(settingsPage.error).toHaveText(
      "We couldn't delete your account. Check your connection and try again.",
    );
    await expect(settingsPage.heading).toBeVisible();
    expect(await api.userExists(userA.id)).toBe(true);
    await expect(settingsPage.deleteButton).toBeEnabled();

    // Act 2: the server works again; press the button once more.
    await page.unroute('**/functions/v1/delete-account');
    await settingsPage.deleteButton.click();

    // Assert 2: this time the account is deleted.
    await expect(accountDeletedPage.heading).toBeVisible({ timeout: DELETE_ANSWER_TIMEOUT });
    expect(await api.userExists(userA.id)).toBe(false);
  });
});

test.describe('Delete my account: accessibility', () => {
  // The Settings scan fakes a server failure (to show the error message too).
  test.use(SERVER_FAILS);
  const LANGUAGES: LanguageCode[] = ['en', 'si', 'ta'];

  for (const language of LANGUAGES) {
    test(`NFR-12 Settings with its error showing has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      homePage,
      settingsPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: logged in, on Settings, in the language; deleting made to fail.
      await logIn(userA);
      await settingsPage.goto();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);
      await makeDeletingFail(page);

      // Act: try to delete, so the error message shows too.
      await settingsPage.typeConfirmation('DELETE');
      await settingsPage.deleteButton.click();
      await expect(settingsPage.error).toBeVisible();

      // Assert: nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the account deleted page has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      homePage,
      findSeriousA11yIssues,
    }) => {
      // Arrange: the page is public (it shows no data), so it can be opened directly.
      await page.goto('/account-deleted');
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act + Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });
  }
});
