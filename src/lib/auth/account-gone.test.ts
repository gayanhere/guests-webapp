// account-gone.test.ts: unit tests for spotting "this account no longer exists" (FR-04).

import { describe, expect, test } from 'vitest';
import { isAccountGoneError } from './account-gone';

describe('isAccountGoneError', () => {
  test('FR-04-AC2 the login server saying "user_not_found" means the account is gone', () => {
    // Arrange: the exact answer the local login server gives for a deleted account's pass.
    const error = {
      code: 'user_not_found',
      status: 403,
      message: 'User from sub claim in JWT does not exist',
    };

    // Act + Assert
    expect(isAccountGoneError(error)).toBe(true);
  });

  test.each([
    { case: 'no error', error: null },
    { case: 'nothing', error: undefined },
    { case: 'text', error: 'user_not_found' },
    { case: 'network failure', error: new Error('Failed to fetch') },
    { case: 'logged out elsewhere', error: { code: 'session_not_found', status: 403 } },
    { case: 'expired pass', error: { code: 'bad_jwt', status: 403 } },
    { case: 'server error', error: { status: 500 } },
  ])('FR-04-AC2 $case does NOT count as a deleted account', ({ error }) => {
    // A weak signal or another problem must never log the user out as "account deleted".
    expect(isAccountGoneError(error)).toBe(false);
  });
});
