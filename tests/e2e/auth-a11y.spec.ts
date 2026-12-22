// auth-a11y.spec.ts: accessibility scans (axe) of the account screens (NFR-12, issue #2).
//
// Each screen is scanned in all three languages: Sinhala and Tamil text can change layouts
// (longer words, taller letters), and each language has its own lang attribute.
// The gate: NO serious or critical problems (WCAG 2.2 A/AA rules).

import { test, expect } from '../fixtures';
import type { LanguageCode } from '../pages/HomePage';

// The screens a visitor can open without logging in, with a test id or role that proves
// the screen finished loading (so the scan doesn't run on a half-drawn page).
const PUBLIC_SCREENS = [
  { name: 'sign-up', path: '/signup' },
  { name: 'login', path: '/login' },
  { name: 'forgot password', path: '/forgot-password' },
  { name: 'check your email', path: '/check-email' },
  { name: 'broken link', path: '/auth/confirm?type=email' },
  // FR-01-AC3: Login, showing the "Google sign-in was cancelled" message.
  { name: 'login after a cancelled Google sign-in', path: '/auth/callback?error=access_denied' },
] as const;

const LANGUAGES: LanguageCode[] = ['en', 'si', 'ta'];

test.describe('Account screens: accessibility', () => {
  for (const screen of PUBLIC_SCREENS) {
    for (const language of LANGUAGES) {
      test(`NFR-12 the ${screen.name} screen has no serious accessibility issues in ${language} @a11y`, async ({
        page,
        homePage,
        findSeriousA11yIssues,
      }) => {
        // Arrange: open the screen and switch to the language.
        await page.goto(screen.path);
        await homePage.chooseLanguage(language);
        // Wait until the page's main heading is shown (the screen is fully drawn).
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expect.poll(() => homePage.pageLanguage()).toBe(language);

        // Act: run the axe scan.
        const seriousIssues = await findSeriousA11yIssues();

        // Assert: none found. (If this fails, the report lists each problem and where it is.)
        expect(seriousIssues).toEqual([]);
      });
    }
  }

  for (const language of LANGUAGES) {
    test(`NFR-12 the dashboard has no serious accessibility issues in ${language} @a11y`, async ({
      homePage,
      loginPage,
      dashboardPage,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: log in, then switch to the language.
      await loginPage.goto();
      await loginPage.logIn(userA.email, userA.password);
      await expect(dashboardPage.heading).toBeVisible();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: run the axe scan.
      const seriousIssues = await findSeriousA11yIssues();

      // Assert: none found.
      expect(seriousIssues).toEqual([]);
    });
  }

  test('NFR-12 form errors are announced and linked to their fields @a11y', async ({
    signUpPage,
    findSeriousA11yIssues,
  }) => {
    // Arrange + Act: send the sign-up form with bad values, so the error messages appear.
    await signUpPage.goto();
    await signUpPage.signUp('not-an-email', 'short');
    await expect(signUpPage.emailError).toBeVisible();

    // Assert 1: each field is marked as wrong, and points to its error text (for screen readers).
    await expect(signUpPage.emailInput).toHaveAttribute('aria-invalid', 'true');
    await expect(signUpPage.emailInput).toHaveAccessibleDescription(/Enter a valid email address/);
    await expect(signUpPage.passwordInput).toHaveAccessibleDescription(/Use at least 8 characters/);

    // Assert 2: the page with errors still has no serious accessibility problems.
    expect(await findSeriousA11yIssues()).toEqual([]);
  });
});
