// LoginPage.tsx: "Log in" with email and password (FR-02-AC2, FR-02-AC3).
//
// What happens when the form is sent:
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
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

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
