// auth.ts (validation): the rules for the sign-up, login and password forms.
//
// Written with Zod, a library for describing "what valid input looks like".
// Each error message is a translation key (e.g. 'validation.emailInvalid'); the form shows the
// text for the user's language.
//
// The SAME rules are also enforced by Supabase on the server (e.g. minimum password length 8 in
// supabase/config.jsonc), so skipping the form can't get around them (architecture AD-10).

import { z } from 'zod';

/** Minimum password length (FR-02-AC1). Must match minimum_password_length in config.jsonc. */
export const PASSWORD_MIN_LENGTH = 8;
/** Maximum password length: the password hashing method only uses the first 72 characters. */
export const PASSWORD_MAX_LENGTH = 72;

// A valid email address. Spaces around it are removed first (common when pasting).
const email = z
  .string()
  .trim()
  .pipe(z.email({ error: 'validation.emailInvalid' }));

// A new password: between 8 and 72 characters.
const newPassword = z
  .string()
  .min(PASSWORD_MIN_LENGTH, { error: 'validation.passwordTooShort' })
  .max(PASSWORD_MAX_LENGTH, { error: 'validation.passwordTooLong' });

/** Sign-up form: email + new password. */
export const signUpSchema = z.object({
  email,
  password: newPassword,
});

/** Login form: email + password. (Any non-empty password; the server decides if it's right.) */
export const loginSchema = z.object({
  email,
  password: z.string().min(1, { error: 'validation.required' }),
});

/** "Forgot password" form: just the email. */
export const forgotPasswordSchema = z.object({
  email,
});

/** "Choose a new password" form: the password twice, and both must match. */
export const resetPasswordSchema = z
  .object({
    password: newPassword,
    confirmPassword: z.string().min(1, { error: 'validation.required' }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    error: 'validation.passwordsDontMatch',
    // Show the message under the second password box.
    path: ['confirmPassword'],
  });

// TypeScript types for each form's values (so the forms can't use a wrong field name).
export type SignUpValues = z.infer<typeof signUpSchema>;
export type LoginValues = z.infer<typeof loginSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
