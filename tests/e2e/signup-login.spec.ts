// signup-login.spec.ts: end-to-end tests for signing up and logging in with email (issue #2).
//
// Covers:
//   FR-02-AC1: sign up → confirmation email → can't log in until confirmed → link → logged in.
//              Form checks: invalid email, password under 8 characters.
//   FR-02-AC2: a confirmed user logs in and reaches the dashboard.
//   FR-02-AC3: wrong password and unknown email show the same message.
//
// Emails: no real email is sent. They land in Mailpit (the fake inbox) and the test opens the
// link from there, exactly as a user would click it in their inbox.

import { test, expect } from '../fixtures';
import { extractConfirmLink } from '../fixtures/mailpit';
import { uniqueEmail, uniquePassword } from '../fixtures/supabase-api';

test.describe('Sign up with email', () => {
  test('FR-02-AC1 a new user signs up, confirms by email and lands on the dashboard @smoke @regression', async ({
    page,
    signUpPage,
    loginPage,
    dashboardPage,
    mailpit,
    emailsToCleanUp,
  }) => {
    // Arrange: a brand-new made-up email and password. Registered for cleanup after the test.
    const email = uniqueEmail('signup');
    const password = uniquePassword();
    emailsToCleanUp.push(email);

    // Act 1: fill in the sign-up form.
    await signUpPage.goto();
    await signUpPage.signUp(email, password);

    // Assert 1: "Check your email" page, mentioning the address.
    await expect(signUpPage.checkEmailMessage).toContainText(email);

    // Act 2: try to log in BEFORE confirming.
    await loginPage.goto();
    await loginPage.logIn(email, password);

    // Assert 2: refused with "Please confirm your email first", still on the login page.
    await expect(loginPage.formError).toHaveText(/confirm your email first/);
    await expect(page).toHaveURL(/\/login$/);

    // Act 3: open the confirmation link from the email (in the fake inbox).
    const confirmationEmail = await mailpit.waitForEmail(email);
    await page.goto(extractConfirmLink(confirmationEmail));

    // Assert 3: logged in, on the dashboard, with the "email confirmed" notice.
    await expect(dashboardPage.heading).toBeVisible();
    await expect(dashboardPage.notice).toHaveText('Your email is confirmed. Welcome!');
    await expect(dashboardPage.loggedInAs).toHaveText(`Logged in as ${email}`);
  });

  test('FR-02-AC1 the confirmation email is in the language chosen at sign-up @regression', async ({
    page,
    homePage,
    signUpPage,
    mailpit,
    emailsToCleanUp,
  }) => {
    // Arrange: open the sign-up page and switch the app to Sinhala.
    const email = uniqueEmail('signup-si');
    emailsToCleanUp.push(email);
    await signUpPage.goto();
    await homePage.chooseLanguage('si');

    // Act: sign up. The page is now in Sinhala, so the labels and button are found by their
    // Sinhala text (ඊමේල් = Email, මුරපදය = Password, ගිණුම සාදන්න = Create account).
    await page.getByLabel('ඊමේල්', { exact: true }).fill(email);
    await page.getByLabel('මුරපදය', { exact: true }).fill(uniquePassword());
    await page.getByRole('button', { name: 'ගිණුම සාදන්න' }).click();

    // Assert: the email arrived and is in Sinhala ("Confirm your email address" heading).
    const confirmationEmail = await mailpit.waitForEmail(email);
    expect(confirmationEmail.html).toContain('ඔබේ ඊමේල් ලිපිනය තහවුරු කරන්න');
  });

  test('FR-02-AC1 the form refuses an invalid email and a password under 8 characters @regression', async ({
    page,
    signUpPage,
  }) => {
    // Arrange: open the sign-up page.
    await signUpPage.goto();

    // Act: a badly typed email and a 7-character password.
    await signUpPage.signUp('nimal.example.test', 'Abc1234');

    // Assert: both fields show their error, and we stay on the sign-up page (nothing was sent).
    await expect(signUpPage.emailError).toHaveText(/Enter a valid email address/);
    await expect(signUpPage.passwordError).toHaveText('Use at least 8 characters.');
    await expect(page).toHaveURL(/\/signup$/);
  });
});

test.describe('Log in with email', () => {
  test('FR-02-AC2 a confirmed user logs in and reaches the dashboard @smoke @regression', async ({
    page,
    loginPage,
    dashboardPage,
    userA,
  }) => {
    // Arrange: user A already exists and is confirmed (fixture). Open the login page.
    await loginPage.goto();

    // Act: log in with the right details.
    await loginPage.logIn(userA.email, userA.password);

    // Assert: on the dashboard, showing who is logged in.
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(dashboardPage.loggedInAs).toHaveText(`Logged in as ${userA.email}`);
  });

  test('FR-02-AC3 wrong password and unknown email show the same message @security @regression', async ({
    page,
    loginPage,
    userA,
  }) => {
    // Act 1: a real account with the wrong password.
    await loginPage.goto();
    await loginPage.logIn(userA.email, 'Wrong-password-123');

    // Assert 1: the general message, still on the login page.
    await expect(loginPage.formError).toHaveText('Email or password is incorrect.');
    await expect(page).toHaveURL(/\/login$/);

    // Act 2: an email that has no account at all.
    await loginPage.goto();
    await loginPage.logIn(uniqueEmail('nobody'), 'Wrong-password-123');

    // Assert 2: exactly the same message, so nobody can tell which emails have accounts.
    await expect(loginPage.formError).toHaveText('Email or password is incorrect.');
  });

  test('FR-02-AC2 a logged-in user who opens the login page goes straight to the dashboard @regression', async ({
    page,
    loginPage,
    dashboardPage,
    userA,
  }) => {
    // Arrange: log in.
    await loginPage.goto();
    await loginPage.logIn(userA.email, userA.password);
    await expect(dashboardPage.heading).toBeVisible();

    // Act: open the login page again.
    await loginPage.goto();

    // Assert: sent back to the dashboard (no second login needed).
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});
