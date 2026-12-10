// logout.spec.ts: end-to-end tests for logging out and for pages that need a login (issue #2).
//
// Covers:
//   FR-03-AC1: "Log out" → back to the login page, and the session is removed from the browser.
//   FR-03-AC2: after logging out, Back or a saved app address shows the login page, not data.
//   (route guard): a visitor who isn't logged in can't open the dashboard, and after logging in
//                  is taken to the page they originally wanted.

import { test, expect } from '../fixtures';
import type { Page } from '@playwright/test';

/**
 * The names of everything Supabase saved in this browser's storage for the login session.
 * supabase-js saves the session under a key starting with "sb-" (e.g. "sb-127-auth-token").
 */
async function savedSessionKeys(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Object.keys(window.localStorage).filter((key) => key.startsWith('sb-')),
  );
}

test.describe('Log out', () => {
  test('FR-03-AC1 log out returns to the login page and removes the session @smoke @regression', async ({
    page,
    loginPage,
    dashboardPage,
    userA,
  }) => {
    // Arrange: log in, and check a session really was saved (so the "removed" check means something).
    await loginPage.goto();
    await loginPage.logIn(userA.email, userA.password);
    await expect(dashboardPage.heading).toBeVisible();
    expect(await savedSessionKeys(page)).not.toEqual([]);

    // Act: tap "Log out".
    await dashboardPage.logOut();

    // Assert: on the login page, and nothing of the session is left in the browser.
    await expect(loginPage.heading).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
    await expect.poll(() => savedSessionKeys(page)).toEqual([]);
  });

  test('FR-03-AC2 after log out, Back and a saved address show the login page, not the dashboard @security @regression', async ({
    page,
    homePage,
    loginPage,
    dashboardPage,
    userA,
  }) => {
    // Arrange: build a realistic browsing history, then log out:
    //   home page → "Log in" → dashboard → dashboard opened again from a bookmark → Log out.
    // The browser history now holds a dashboard page from BEFORE logging out. Browsers may keep
    // a ready-made copy of it (the "back-forward cache"), which is exactly the risk tested here.
    await homePage.goto();
    await homePage.logInLink.click();
    await loginPage.logIn(userA.email, userA.password);
    await expect(dashboardPage.loggedInAs).toBeVisible();
    // A slightly different address on purpose: opening the SAME address again would only refresh
    // the page and not add a new step to the browser history.
    await page.goto('/dashboard?opened=bookmark');
    await expect(dashboardPage.loggedInAs).toBeVisible();
    await dashboardPage.logOut();
    await expect(loginPage.heading).toBeVisible();

    // Act 1: press the browser's Back button (back to the older dashboard page).
    await page.goBack();

    // Assert 1: the login page, and the user's email is not shown anywhere.
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.heading).toBeVisible();
    await expect(dashboardPage.loggedInAs).toBeHidden();

    // Act 2: open the dashboard address directly (like a saved bookmark).
    await dashboardPage.goto();

    // Assert 2: sent to the login page instead.
    await expect(page).toHaveURL(/\/login$/);
    await expect(dashboardPage.loggedInAs).toBeHidden();
  });
});

test.describe('Pages that need a login', () => {
  test('FR-03-AC2 a visitor who is not logged in is sent from the dashboard to the login page @security @regression', async ({
    page,
    loginPage,
    dashboardPage,
    userA,
  }) => {
    // Act 1: open the dashboard without logging in.
    await dashboardPage.goto();

    // Assert 1: sent to the login page.
    await expect(page).toHaveURL(/\/login$/);
    await expect(loginPage.heading).toBeVisible();

    // Act 2: log in from there.
    await loginPage.logIn(userA.email, userA.password);

    // Assert 2: taken to the page they originally wanted (the dashboard).
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(dashboardPage.loggedInAs).toHaveText(`Logged in as ${userA.email}`);
  });
});
