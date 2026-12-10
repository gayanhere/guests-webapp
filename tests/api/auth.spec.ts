// auth.spec.ts: API tests for sign-up, login and password reset rules ON THE SERVER.
//
// Why test the server and not only the screens? Anyone can skip our screens and call Supabase
// directly with the public key. These rules must hold even then.
//
// Covers:
//   NFR-05     : a CAPTCHA token is required on login, sign-up and password reset.
//   FR-02-AC1  : passwords under 8 characters are refused; unconfirmed accounts can't log in.
//   FR-02-AC3  : a wrong password and an unknown email get exactly the same answer.
//   (security) : signing up with an email that already has an account reveals nothing.

import { test, expect } from '../fixtures';
import { uniqueEmail, uniquePassword } from '../fixtures/supabase-api';

// Supabase's short error codes (in the "error_code" field of its answers).
interface AuthError {
  error_code?: string;
  msg?: string;
}

test.describe('Auth API: CAPTCHA required (NFR-05)', () => {
  test('NFR-05 login without a CAPTCHA token is refused @security @regression', async ({
    api,
    userA,
  }) => {
    // Act: correct email and password, but NO CAPTCHA token.
    const response = await api.tryLogIn(userA.email, userA.password, null);

    // Assert: refused with "captcha_failed" (no login pass handed out).
    expect(response.status()).toBe(400);
    expect(((await response.json()) as AuthError).error_code).toBe('captcha_failed');
  });

  // Note: there is deliberately NO automated "a FAKE token is refused" test here.
  // Locally and in CI, Supabase uses Cloudflare's TEST secret, which accepts ANY token by design,
  // so such a test could never pass. Fake-token rejection needs a real Turnstile key: it is
  // checked manually on the invite-test project (tests/manual/accounts.md, TC-ACCOUNT-012).

  test('NFR-05 sign-up without a CAPTCHA token is refused @security @regression', async ({
    api,
    emailsToCleanUp,
  }) => {
    // Arrange: a new address (registered for cleanup, in case the test FAILS and it gets created).
    const email = uniqueEmail('nocaptcha');
    emailsToCleanUp.push(email);

    // Act: try to sign up without a CAPTCHA token.
    const response = await api.trySignUp(email, uniquePassword(), null);

    // Assert: refused, and no account was created.
    expect(response.status()).toBe(400);
    expect(((await response.json()) as AuthError).error_code).toBe('captcha_failed');
    expect(await api.findUserIdByEmail(email)).toBeUndefined();
  });

  test('NFR-05 password reset request without a CAPTCHA token is refused @security @regression', async ({
    api,
    mailpit,
    userA,
  }) => {
    // Act: ask for a reset link for a real account, without a CAPTCHA token.
    const response = await api.tryRequestPasswordReset(userA.email, null);

    // Assert: refused, and no email was sent.
    expect(response.status()).toBe(400);
    expect(((await response.json()) as AuthError).error_code).toBe('captcha_failed');
    expect(await mailpit.countEmails(userA.email)).toBe(0);
  });
});

test.describe('Auth API: sign-up and login rules', () => {
  test('FR-02-AC1 the server refuses a password shorter than 8 characters @security @regression', async ({
    api,
    emailsToCleanUp,
  }) => {
    // Arrange: a new address and a 7-character password.
    const email = uniqueEmail('shortpw');
    emailsToCleanUp.push(email);

    // Act: sign up straight through the API (skipping the screen's own check).
    const response = await api.trySignUp(email, 'Abc1234');

    // Assert: refused as a weak password, and no account was created.
    expect(response.status()).toBe(422);
    expect(((await response.json()) as AuthError).error_code).toBe('weak_password');
    expect(await api.findUserIdByEmail(email)).toBeUndefined();
  });

  test('FR-02-AC1 a new account cannot log in before the email is confirmed @security @regression', async ({
    api,
    emailsToCleanUp,
  }) => {
    // Arrange: sign up (the account exists but the email is NOT confirmed yet).
    const email = uniqueEmail('unconfirmed');
    const password = uniquePassword();
    emailsToCleanUp.push(email);
    const signUp = await api.trySignUp(email, password);
    expect(signUp.status()).toBe(200);

    // Act: try to log in with the right password.
    const response = await api.tryLogIn(email, password);

    // Assert: refused with "email_not_confirmed".
    expect(response.status()).toBe(400);
    expect(((await response.json()) as AuthError).error_code).toBe('email_not_confirmed');
  });

  test('FR-02-AC3 wrong password and unknown email get exactly the same answer @security @regression', async ({
    api,
    userA,
  }) => {
    // Act 1: a real account with a wrong password.
    const wrongPassword = await api.tryLogIn(userA.email, 'Wrong-password-123');
    // Act 2: an email that has no account.
    const unknownEmail = await api.tryLogIn(uniqueEmail('nobody'), 'Wrong-password-123');

    // Assert: same status and same body, so nobody can tell which emails have accounts.
    expect(wrongPassword.status()).toBe(400);
    expect(unknownEmail.status()).toBe(wrongPassword.status());
    const wrongPasswordBody = (await wrongPassword.json()) as AuthError;
    expect(wrongPasswordBody.error_code).toBe('invalid_credentials');
    expect(await unknownEmail.json()).toEqual(wrongPasswordBody);
  });

  test('FR-02-AC3 signing up with an email that already has an account reveals nothing @security @regression', async ({
    api,
    mailpit,
    userA,
  }) => {
    // Act: try to sign up again with user A's (already confirmed) email.
    const response = await api.trySignUp(userA.email, uniquePassword());

    // Assert 1: the answer looks like a normal successful sign-up (status 200, a user-shaped
    // answer), NOT "User already registered". This depends on BOTH email and phone confirmations
    // being switched on in supabase/config.jsonc (and on the cloud projects).
    expect(response.status()).toBe(200);
    const body = (await response.json()) as { id?: string; access_token?: string };
    expect(body.id).toBeTruthy();
    // ...and it is NOT user A's real account id, and hands out no login pass.
    expect(body.id).not.toBe(userA.id);
    expect(body.access_token).toBeUndefined();

    // Assert 2: user A's password still works (the second sign-up didn't change it).
    const login = await api.tryLogIn(userA.email, userA.password);
    expect(login.status()).toBe(200);

    // Assert 3: no confirmation email was sent to A for this attempt.
    expect(await mailpit.countEmails(userA.email)).toBe(0);
  });
});
