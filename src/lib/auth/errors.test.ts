// errors.test.ts: unit tests for turning Supabase errors into friendly messages.

import { describe, expect, test } from 'vitest';
import { authErrorMessageKey } from './errors';

describe('authErrorMessageKey', () => {
  test('FR-02-AC3 wrong password or unknown email gives the same neutral message', () => {
    // Supabase returns this one code for both cases, so they must map to the same text.
    expect(authErrorMessageKey({ code: 'invalid_credentials', status: 400 })).toBe(
      'auth.errors.invalidCredentials',
    );
  });

  test('FR-02-AC1 unconfirmed email asks the user to confirm first', () => {
    expect(authErrorMessageKey({ code: 'email_not_confirmed', status: 400 })).toBe(
      'auth.errors.emailNotConfirmed',
    );
  });

  test.each([
    { code: 'over_request_rate_limit', status: 429 },
    { code: 'over_email_send_rate_limit', status: 429 },
    { code: 'something_new', status: 429 },
  ])('NFR-05 rate limit ($code, $status) shows "too many attempts"', (error) => {
    expect(authErrorMessageKey(error)).toBe('auth.errors.tooManyAttempts');
  });

  test('NFR-05 failed CAPTCHA has its own message', () => {
    expect(authErrorMessageKey({ code: 'captcha_failed', status: 400 })).toBe(
      'auth.errors.captchaFailed',
    );
  });

  test.each([undefined, null, 'oops', new Error('network down'), { code: 'unknown_code' }])(
    'NFR-07 unexpected error %s shows a general message, never raw text',
    (error) => {
      expect(authErrorMessageKey(error)).toBe('auth.errors.generic');
    },
  );
});
