// LoginPage.tsx: "Log in" with Google (FR-01) or with email and password (FR-02-AC2, FR-02-AC3).
//
// At the top: the "Continue with Google" button (GoogleSignInButton.tsx). If a Google sign-in
// didn't finish, /auth/callback sends the person back here with a friendly message (FR-01-AC3).
//
// What happens when the email form is sent:
//   1. The form checks the email looks valid and a password was typed.
//   2. We ask Supabase to log in, with the CAPTCHA token.
//   3. Success → go to the page the user wanted (or the dashboard).
//      Failure → show a friendly message. A wrong password and an unknown email show the SAME
//      message, so nobody can find out which emails have accounts (FR-02-AC3).

import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { authErrorMessageKey } from '../../lib/auth/errors';
import { loginSchema, type LoginValues } from '../../lib/validation/auth';
import { FormField } from '../../components/FormField';
import { FormAlert } from '../../components/FormAlert';
import { Turnstile } from '../../components/Turnstile';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { GoogleNotice } from './AuthCallbackPage';

/** The friendly message for each way a Google sign-in can come back unfinished (FR-01-AC3). */
const GOOGLE_NOTICE_KEYS: Record<GoogleNotice, string> = {
  googleCancelled: 'auth.google.cancelled',
  googleFailed: 'auth.google.failed',
};

/**
 * The message /auth/callback asked us to show, if any.
 * In:  the page's navigation state. Out: a translation key, or null.
 * Only our own two known messages are accepted; anything else in the state is ignored.
 */
function googleNoticeKey(state: unknown): string | null {
  const notice = (state as { notice?: unknown } | null)?.notice;
  if (notice === 'googleCancelled' || notice === 'googleFailed') return GOOGLE_NOTICE_KEYS[notice];
  return null;
}

/**
 * Where to go after login. Only addresses inside this app (starting with one "/") are allowed,
 * so a crafted link can't send the user to another website after they log in.
 */
function safeReturnPath(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from;
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) return from;
  return '/dashboard';
}

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  // Starts with the "Google sign-in didn't finish" message when we came from /auth/callback.
  const [formErrorKey, setFormErrorKey] = useState<string | null>(() =>
    googleNoticeKey(location.state),
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginValues) => {
    setFormErrorKey(null);

    // Step 2: ask Supabase to log in.
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
      options: { captchaToken: captchaToken ?? undefined },
    });

    // The CAPTCHA token is used up: prepare a fresh one.
    setCaptchaToken(null);
    setCaptchaAttempt((attempt) => attempt + 1);

    if (error) {
      setFormErrorKey(authErrorMessageKey(error));
      return;
    }

    // Step 3: logged in. "replace" so Back doesn't return to the login form.
    navigate(safeReturnPath(location.state), { replace: true });
  };

  return (
    <>
      <h1>{t('auth.login.title')}</h1>

      <FormAlert message={formErrorKey ? t(formErrorKey) : null} />

      <GoogleSignInButton />

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="form">
        <FormField
          id="login-email"
          label={t('auth.fields.email')}
          type="email"
          autoComplete="email"
          registration={register('email')}
          error={errors.email?.message ? t(errors.email.message) : undefined}
        />
        <FormField
          id="login-password"
          label={t('auth.fields.password')}
          type="password"
          autoComplete="current-password"
          registration={register('password')}
          error={errors.password?.message ? t(errors.password.message) : undefined}
        />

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
          {t('auth.login.submit')}
        </button>
      </form>

      <p>
        <Link to="/forgot-password">{t('auth.login.forgot')}</Link>
      </p>
      <p>
        {t('auth.login.noAccount')} <Link to="/signup">{t('auth.login.signUpLink')}</Link>
      </p>
    </>
  );
}
