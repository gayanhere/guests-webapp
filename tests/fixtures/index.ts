// fixtures/index.ts: shared helpers ("fixtures") handed to every Playwright test.
//
// Selenium/Java comparison: like TestNG @BeforeMethod / @AfterMethod setup, but each test
// simply asks for what it needs by name, e.g. async ({ userA, loginPage }) => { ... }
// and Playwright creates it before the test and cleans it up after (even if the test fails).
//
// What is available:
//   Page Objects : homePage, signUpPage, loginPage, dashboardPage, eventFormPage,
//                  forgotPasswordPage, authConfirmPage, resetPasswordPage,
//                  settingsPage, accountDeletedPage, guestListPage, guestFormPage,
//                  householdFormPage, importGuestsPage
//   Shortcut     : logIn(user): log in through the login screen and wait for "My events"
//   API helpers  : api (Supabase, like RestAssured), mailpit (the fake inbox)
//   Test users   : userA, userB: fresh, confirmed accounts, DELETED after each test
//   Cleanup list : emailsToCleanUp: push any email you sign up through the SCREEN,
//                  and that account is deleted after the test
//   Accessibility: findSeriousA11yIssues()
//   Automatic    : every test that uses the browser page FAILS if the browser blocked
//                  something because of our security policy (see "page" below, NFR-07)
//
// Test files import { test, expect } from this file, NOT from '@playwright/test'.

import { test as base, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { HomePage } from '../pages/HomePage';
import { SignUpPage } from '../pages/SignUpPage';
import { LoginPage } from '../pages/LoginPage';
import { DashboardPage } from '../pages/DashboardPage';
import { EventFormPage } from '../pages/EventFormPage';
import {
  AuthConfirmPage,
  ForgotPasswordPage,
  ResetPasswordPage,
} from '../pages/PasswordResetPages';
import { AccountDeletedPage, SettingsPage } from '../pages/DeleteAccountPages';
import { GuestListPage } from '../pages/GuestListPage';
import { GuestFormPage } from '../pages/GuestFormPage';
import { HouseholdFormPage } from '../pages/HouseholdFormPage';
import { ImportGuestsPage } from '../pages/ImportGuestsPage';
import { SupabaseApi, type TestUser } from './supabase-api';
import { Mailpit } from './mailpit';

// The shape of one accessibility problem, as reported by axe.
type AxeViolation = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number];

// The accessibility rule sets to check: WCAG 2.0, 2.1 and 2.2, levels A and AA (NFR-12).
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface Fixtures {
  homePage: HomePage;
  signUpPage: SignUpPage;
  loginPage: LoginPage;
  dashboardPage: DashboardPage;
  eventFormPage: EventFormPage;
  forgotPasswordPage: ForgotPasswordPage;
  authConfirmPage: AuthConfirmPage;
  resetPasswordPage: ResetPasswordPage;
  settingsPage: SettingsPage;
  accountDeletedPage: AccountDeletedPage;
  guestListPage: GuestListPage;
  guestFormPage: GuestFormPage;
  householdFormPage: HouseholdFormPage;
  importGuestsPage: ImportGuestsPage;
  /** Direct calls to Supabase (create/delete users, read/write tables as a user). */
  api: SupabaseApi;
  /** The fake inbox where all local emails land. */
  mailpit: Mailpit;
  /** A fresh, confirmed test user (English). Deleted after the test. */
  userA: TestUser;
  /** A second fresh, confirmed test user, for "A can't touch B's data" tests. */
  userB: TestUser;
  /** Emails of accounts the test created through the sign-up SCREEN; deleted after the test. */
  emailsToCleanUp: string[];
  /**
   * Log a test user in through the login SCREEN (with the test CAPTCHA) and wait until
   * "My events" is shown. Like a @BeforeMethod "login" step, but called inside the test.
   */
  logIn: (user: TestUser) => Promise<void>;
  /**
   * Runs an axe accessibility scan on the current page and returns only the
   * SERIOUS and CRITICAL problems (our CI gate: there must be none).
   */
  findSeriousA11yIssues: () => Promise<AxeViolation[]>;
}

export const test = base.extend<Fixtures>({
  // ---- The browser page, with a security-policy watch (NFR-07) ----
  // The app is served with a strict Content-Security-Policy (public/_headers). When the
  // browser blocks something because of it, it writes "...Content Security Policy..." to the
  // console, and the blocked feature may break quietly. We collect those messages during the
  // test and fail the test if there were any, so a policy that's too strict (or code that
  // breaks the rules) is caught in every browser test, on every pull request.
  page: async ({ page }, use) => {
    // Before: start listening to the browser console.
    const violations: string[] = [];
    page.on('console', (message) => {
      if (message.text().includes('Content Security Policy')) violations.push(message.text());
    });
    await use(page);
    // After: there must have been no violations.
    expect(violations, 'The browser blocked something because of the security policy').toEqual([]);
  },

  // ---- Page Objects: created before the test, nothing to clean up ----
  homePage: async ({ page }, use) => {
    await use(new HomePage(page));
  },
  signUpPage: async ({ page }, use) => {
    await use(new SignUpPage(page));
  },
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },
  dashboardPage: async ({ page }, use) => {
    await use(new DashboardPage(page));
  },
  eventFormPage: async ({ page }, use) => {
    await use(new EventFormPage(page));
  },
  forgotPasswordPage: async ({ page }, use) => {
    await use(new ForgotPasswordPage(page));
  },
  authConfirmPage: async ({ page }, use) => {
    await use(new AuthConfirmPage(page));
  },
  resetPasswordPage: async ({ page }, use) => {
    await use(new ResetPasswordPage(page));
  },
  settingsPage: async ({ page }, use) => {
    await use(new SettingsPage(page));
  },
  accountDeletedPage: async ({ page }, use) => {
    await use(new AccountDeletedPage(page));
  },
  guestListPage: async ({ page }, use) => {
    await use(new GuestListPage(page));
  },
  guestFormPage: async ({ page }, use) => {
    await use(new GuestFormPage(page));
  },
  householdFormPage: async ({ page }, use) => {
    await use(new HouseholdFormPage(page));
  },
  importGuestsPage: async ({ page }, use) => {
    await use(new ImportGuestsPage(page));
  },

  // ---- API helpers ----
  api: async ({ request }, use) => {
    await use(new SupabaseApi(request));
  },
  mailpit: async ({ request }, use) => {
    await use(new Mailpit(request));
  },

  // ---- Test users ----
  userA: async ({ api }, use) => {
    // Before: create a confirmed user and log them in (through the API: fast).
    const user = await api.createUser();
    await use(user);
    // After: delete the user (their profile goes with them).
    await api.deleteUser(user.id);
  },
  userB: async ({ api }, use) => {
    const user = await api.createUser();
    await use(user);
    await api.deleteUser(user.id);
  },

  emailsToCleanUp: async ({ api }, use) => {
    // Before: an empty list for the test to fill.
    const emails: string[] = [];
    await use(emails);
    // After: delete every account in the list (if it was created at all).
    for (const email of emails) await api.deleteUserByEmail(email);
  },

  // ---- Shortcut: log in through the screen ----
  logIn: async ({ loginPage, dashboardPage }, use) => {
    await use(async (user: TestUser) => {
      await loginPage.goto();
      await loginPage.logIn(user.email, user.password);
      await expect(dashboardPage.heading).toBeVisible();
    });
  },

  // ---- Accessibility scan ----
  findSeriousA11yIssues: async ({ page }, use) => {
    await use(async () => {
      // Step 1: scan the page against the WCAG rules.
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      // Step 2: keep only the serious and critical problems.
      return results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical',
      );
    });
  },
});

export { expect };
