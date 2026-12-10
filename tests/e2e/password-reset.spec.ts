// password-reset.spec.ts: end-to-end tests for "Forgot your password?" (issue #2).
//
// Covers:
//   FR-02-AC4: request a reset → email with a link → choose a new password → logged in.
//              The link works only ONCE. (The "expires within 1 hour" part is locked in by the
//              settings test tests/config/supabase-config.test.ts: we can't wait an hour here.)
//   FR-02-AC3 (same idea): asking for a reset for an unknown email shows the SAME message.
//   (security rule 4): a made-up or broken link shows "This link doesn't work" and logs nobody in.

import { test, expect } from '../fixtures';
import { extractConfirmLink } from '../fixtures/mailpit';
import { uniqueEmail, uniquePassword } from '../fixtures/supabase-api';

test.describe('Forgot password', () => {
  test('FR-02-AC4 a user resets their password with the emailed link @smoke @regression', async ({
    page,
    api,
    mailpit,
    loginPage,
    forgotPasswordPage,
    resetPasswordPage,
    dashboardPage,
    userA,
  }) => {
    // Arrange: from the login page, go to "Forgot your password?".
    await loginPage.goto();
    await loginPage.forgotPasswordLink.click();

    // Act 1: ask for a reset link.
    await forgotPasswordPage.requestLink(userA.email);

    // Assert 1: the neutral "If an account exists..." message.
    await expect(forgotPasswordPage.sentMessage).toContainText(
      `If an account exists for ${userA.email}`,
    );

    // Act 2: open the link from the email and choose a new password.
    const resetEmail = await mailpit.waitForEmail(userA.email);
    await page.goto(extractConfirmLink(resetEmail));
    await expect(resetPasswordPage.heading).toBeVisible();
    const newPassword = uniquePassword();
    await resetPasswordPage.setNewPassword(newPassword);

    // Assert 2: logged in, on the dashboard, with the "password changed" notice.
    await expect(dashboardPage.notice).toHaveText('Your password has been changed.');

    // Assert 3 (through the API): the NEW password works and the OLD one no longer does.
    expect((await api.tryLogIn(userA.email, newPassword)).status()).toBe(200);
    expect((await api.tryLogIn(userA.email, userA.password)).status()).toBe(400);
  });

  test('FR-02-AC4 a reset link works only once @security @regression', async ({
    page,
    mailpit,
    forgotPasswordPage,
    resetPasswordPage,
    dashboardPage,
    authConfirmPage,
    userA,
  }) => {
    // Arrange: request a reset link and use it once (successfully).
    await forgotPasswordPage.goto();
    await forgotPasswordPage.requestLink(userA.email);
    const link = extractConfirmLink(await mailpit.waitForEmail(userA.email));
    await page.goto(link);
    await resetPasswordPage.setNewPassword(uniquePassword());
    await expect(dashboardPage.notice).toBeVisible();

    // Log out, so the second try starts like a stranger who found the old email.
    await dashboardPage.logOut();

    // Act: open the SAME link again.
    await authConfirmPage.open(link);

    // Assert: "This link doesn't work", and no password form.
    await expect(authConfirmPage.linkInvalid).toBeVisible();
    await expect(resetPasswordPage.newPasswordInput).toBeHidden();
  });

  test('FR-02-AC3 asking for a reset for an unknown email shows the same message and sends nothing @security @regression', async ({
    mailpit,
    forgotPasswordPage,
  }) => {
    // Arrange: an email that has no account.
    const email = uniqueEmail('nobody');

    // Act: ask for a reset link.
    await forgotPasswordPage.goto();
    await forgotPasswordPage.requestLink(email);

    // Assert 1: exactly the same message as for a real account.
    await expect(forgotPasswordPage.sentMessage).toContainText(`If an account exists for ${email}`);
    // Assert 2: no email was sent.
    expect(await mailpit.countEmails(email)).toBe(0);
  });
});

test.describe('Broken or made-up links', () => {
  test('FR-02-AC4 a made-up reset link shows "This link doesn\'t work" @security @regression', async ({
    page,
    authConfirmPage,
    dashboardPage,
  }) => {
    // Act: open a link with a made-up code (same shape as a real one).
    await authConfirmPage.open(
      '/auth/confirm?token_hash=pkce_0123456789abcdef0123456789abcdef&type=recovery',
    );

    // Assert: refused, and nobody is logged in (the dashboard sends us to the login page).
    await expect(authConfirmPage.linkInvalid).toBeVisible();
    await dashboardPage.goto();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('FR-02-AC4 a link with a missing code or unknown type shows "This link doesn\'t work" @regression', async ({
    authConfirmPage,
  }) => {
    // Act + Assert 1: no code at all.
    await authConfirmPage.open('/auth/confirm?type=email');
    await expect(authConfirmPage.linkInvalid).toBeVisible();

    // Act + Assert 2: a link type we never send.
    await authConfirmPage.open('/auth/confirm?token_hash=abc&type=magiclink');
    await expect(authConfirmPage.linkInvalid).toBeVisible();
  });

  test('FR-02-AC4 the new-password page opened directly (not from a link) shows no form @security @regression', async ({
    loginPage,
    dashboardPage,
    resetPasswordPage,
    userA,
  }) => {
    // Arrange: even a LOGGED-IN user (wait until the dashboard shows, so the login is finished)...
    await loginPage.goto();
    await loginPage.logIn(userA.email, userA.password);
    await expect(dashboardPage.heading).toBeVisible();

    // Act: ...opens /reset-password directly.
    await resetPasswordPage.goto();

    // Assert: "This link doesn't work", and no password form.
    await expect(resetPasswordPage.linkInvalid).toBeVisible();
    await expect(resetPasswordPage.newPasswordInput).toBeHidden();
  });
});
