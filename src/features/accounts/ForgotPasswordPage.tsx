// ForgotPasswordPage.tsx: "Reset your password": ask for a reset link by email (FR-02-AC4).
//
// Security: the SAME message is shown whether or not the email has an account ("If an account
// exists for ..., we've sent a link"). Supabase also answers the same way in both cases.
// So this page can't be used to find out who has an account.

import { useState } from 'react';
import { Link } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { authErrorMessageKey } from '../../lib/auth/errors';
import { forgotPasswordSchema, type ForgotPasswordValues } from '../../lib/validation/auth';
import { FormField } from '../../components/FormField';
import { FormAlert } from '../../components/FormAlert';
import { Turnstile } from '../../components/Turnstile';

export function ForgotPasswordPage() {
  const { t } = useTranslation();

  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  // The email the link was sent to, once the request succeeded.
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = async (values: ForgotPasswordValues) => {
    setFormErrorKey(null);

    // Ask Supabase to email a reset link that leads to our /auth/confirm page.
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/auth/confirm`,
      captchaToken: captchaToken ?? undefined,
    });

    setCaptchaToken(null);
    setCaptchaAttempt((attempt) => attempt + 1);

    if (error) {
      // Only problems like "too many attempts" or "security check failed" end up here.
      setFormErrorKey(authErrorMessageKey(error));
      return;
    }

    setSentTo(values.email);
  };

  // After sending: show the neutral confirmation instead of the form.
  if (sentTo) {
    return (
      <>
        <h1>{t('auth.forgot.title')}</h1>
        <FormAlert kind="success" message={t('auth.forgot.sent', { email: sentTo })} />
        <p>
          <Link to="/login">{t('common.backToLogin')}</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>{t('auth.forgot.title')}</h1>
      <p>{t('auth.forgot.intro')}</p>

      <FormAlert message={formErrorKey ? t(formErrorKey) : null} />

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="form">
        <FormField
          id="forgot-email"
          label={t('auth.fields.email')}
          type="email"
          autoComplete="email"
          registration={register('email')}
          error={errors.email?.message ? t(errors.email.message) : undefined}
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
          {t('auth.forgot.submit')}
        </button>
      </form>

      <p>
        <Link to="/login">{t('common.backToLogin')}</Link>
      </p>
    </>
  );
}
