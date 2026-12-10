// auth.test.ts (validation): unit tests for the form rules.

import { describe, expect, test } from 'vitest';
import { loginSchema, resetPasswordSchema, signUpSchema, forgotPasswordSchema } from './auth';

// Helper: run a rule set and return the list of error message keys (empty = valid).
function errorKeys(schema: { safeParse: (v: unknown) => unknown }, values: unknown): string[] {
  const result = schema.safeParse(values) as {
    success: boolean;
    error?: { issues: { message: string }[] };
  };
  return result.success ? [] : (result.error?.issues.map((issue) => issue.message) ?? []);
}

describe('Sign-up rules', () => {
  test('FR-02-AC1 accepts a valid email and an 8-character password', () => {
    expect(errorKeys(signUpSchema, { email: 'nimali@example.test', password: '12345678' })).toEqual(
      [],
    );
  });

  test('FR-02-AC1 rejects a 7-character password', () => {
    expect(errorKeys(signUpSchema, { email: 'nimali@example.test', password: '1234567' })).toEqual([
      'validation.passwordTooShort',
    ]);
  });

  test('FR-02-AC1 rejects a password longer than 72 characters', () => {
    expect(
      errorKeys(signUpSchema, { email: 'nimali@example.test', password: 'a'.repeat(73) }),
    ).toEqual(['validation.passwordTooLong']);
  });

  test('FR-02-AC1 accepts a Sinhala/Tamil password (any characters allowed)', () => {
    expect(
      errorKeys(signUpSchema, { email: 'nimali@example.test', password: 'මංගලආරාධනාகடவு' }),
    ).toEqual([]);
  });

  test.each(['', 'kasun', 'kasun@', '@example.test', 'kasun perera@example.test'])(
    'FR-02-AC1 rejects the invalid email "%s"',
    (email) => {
      expect(errorKeys(signUpSchema, { email, password: '12345678' })).toEqual([
        'validation.emailInvalid',
      ]);
    },
  );

  test('FR-02-AC1 ignores spaces around a pasted email', () => {
    const result = signUpSchema.safeParse({ email: '  kasun@example.test ', password: '12345678' });
    expect(result.success && result.data.email).toBe('kasun@example.test');
  });
});

describe('Login rules', () => {
  test('FR-02-AC2 needs a password', () => {
    expect(errorKeys(loginSchema, { email: 'kasun@example.test', password: '' })).toEqual([
      'validation.required',
    ]);
  });

  test('FR-02-AC2 does not apply the length rule to existing passwords', () => {
    // The server decides whether an existing password is right; the form shouldn't guess.
    expect(errorKeys(loginSchema, { email: 'kasun@example.test', password: 'x' })).toEqual([]);
  });
});

describe('Forgot-password rules', () => {
  test('FR-02-AC4 needs a valid email', () => {
    expect(errorKeys(forgotPasswordSchema, { email: 'not-an-email' })).toEqual([
      'validation.emailInvalid',
    ]);
  });
});

describe('New-password rules', () => {
  test('FR-02-AC4 accepts two matching passwords', () => {
    expect(
      errorKeys(resetPasswordSchema, { password: 'newpass123', confirmPassword: 'newpass123' }),
    ).toEqual([]);
  });

  test('FR-02-AC4 rejects passwords that do not match', () => {
    expect(
      errorKeys(resetPasswordSchema, { password: 'newpass123', confirmPassword: 'newpass124' }),
    ).toEqual(['validation.passwordsDontMatch']);
  });

  test('FR-02-AC4 applies the 8-character rule to the new password', () => {
    expect(errorKeys(resetPasswordSchema, { password: 'short', confirmPassword: 'short' })).toEqual(
      ['validation.passwordTooShort'],
    );
  });
});
