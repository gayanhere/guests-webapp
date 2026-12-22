// SignUpPage.tsx: "Create your account" with Google (FR-01-AC2) or with email (FR-02-AC1).
//
// At the top: the "Continue with Google" button (GoogleSignInButton.tsx). A first-time Google
// user gets an account automatically, with no confirmation email (Google has already checked
// the email address).
//
// What happens when the email form is sent:
//   1. The form rules check the email and password (at least 8 characters).
//   2. We ask Supabase to create the account, with the CAPTCHA token and the chosen language.
//   3. Supabase emails a confirmation link (the account can't be used until it's clicked).
//   4. We show the "Check your email" page.
//
// Security: if the email ALREADY has an account, Supabase still answers "OK" and sends nothing
// new, so this page can't be used to find out who has an account.

import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { authErrorMessageKey } from '../../lib/auth/errors';
import { signUpSchema, type SignUpValues } from '../../lib/validation/auth';
import { FormField } from '../../components/FormField';
import { FormAlert } from '../../components/FormAlert';
import { Turnstile } from '../../components/Turnstile';
import { GoogleSignInButton } from './GoogleSignInButton';

export function SignUpPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  // The CAPTCHA token (null until the check passes) and a counter used to get a fresh one.
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  // Translation key of a whole-form error (e.g. "too many attempts"), or null.
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  // React Hook Form: tracks the fields and checks them with our Zod rules.
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpValues>({ resolver: zodResolver(signUpSchema) });

  const onSubmit = async (values: SignUpValues) => {
    setFormErrorKey(null);

    // Step 2: ask Supabase to create the account.
    const { error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        // Where the confirmation email's link should take the user (our /auth/confirm page).
        emailRedirectTo: `${window.location.origin}/auth/confirm`,
        // Saved with the account: the profile and the emails use this language.
        data: { language: i18n.resolvedLanguage ?? 'en' },
        captchaToken: captchaToken ?? undefined,
      },
    });

    // A CAPTCHA token works only once: get a new one for any next attempt.
    setCaptchaToken(null);
    setCaptchaAttempt((attempt) => attempt + 1);

    if (error) {
      setFormErrorKey(authErrorMessageKey(error));
      return;
    }

    // Step 4: tell the user to check their email (the address is passed along to show it).
    navigate('/check-email', { state: { email: values.email } });
  };

  return (
    <>
      <h1>{t('auth.signUp.title')}</h1>

      <FormAlert message={formErrorKey ? t(formErrorKey) : null} />

      <GoogleSignInButton />

      {/* noValidate: use our own translated messages instead of the browser's pop-ups. */}
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="form">
        <FormField
          id="signup-email"
          label={t('auth.fields.email')}
          type="email"
          autoComplete="email"
          registration={register('email')}
          error={errors.email?.message ? t(errors.email.message) : undefined}
        />
        <FormField
          id="signup-password"
          label={t('auth.fields.password')}
          type="password"
          // "new-password" lets password managers suggest a strong password.
          autoComplete="new-password"
          hint={t('auth.fields.passwordHint')}
          registration={register('password')}
          error={errors.password?.message ? t(errors.password.message) : undefined}
        />

        {/* A new key re-creates the CAPTCHA box, which gets a fresh token. */}
        <Turnstile key={captchaAttempt} onToken={setCaptchaToken} />
        {!captchaToken && (
          <p className="field__hint" role="status">
            {t('auth.captcha.waiting')}
          </p>
        )}

        <button
          type="submit"
          className="button button--primary"
          disabled={!captchaToken || isSubmitting}
        >
          {t('auth.signUp.submit')}
        </button>
      </form>

      <p>
        {t('auth.signUp.haveAccount')} <Link to="/login">{t('auth.signUp.logInLink')}</Link>
      </p>
    </>
  );
}
