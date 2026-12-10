// ResetPasswordPage.tsx: "Choose a new password" after opening a reset link (FR-02-AC4).
//
// Safety: this page only works when the user arrived STRAIGHT from a valid reset link
// (AuthConfirmPage passes a "recovery" flag and the link logged them in). Opening the page
// directly, even while logged in, shows "This link doesn't work" instead of the form.

import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth/auth-context';
import { authErrorMessageKey } from '../../lib/auth/errors';
import { resetPasswordSchema, type ResetPasswordValues } from '../../lib/validation/auth';
import { FormField } from '../../components/FormField';
import { FormAlert } from '../../components/FormAlert';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { session, loading } = useAuth();
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({ resolver: zodResolver(resetPasswordSchema) });

  // Did we come straight from a reset link?
  const cameFromResetLink = (location.state as { recovery?: unknown } | null)?.recovery === true;

  const onSubmit = async (values: ResetPasswordValues) => {
    setFormErrorKey(null);

    // Save the new password for the logged-in (recovering) user.
    const { error } = await supabase.auth.updateUser({ password: values.password });
    if (error) {
      setFormErrorKey(authErrorMessageKey(error));
      return;
    }

    navigate('/dashboard', { replace: true, state: { notice: 'passwordChanged' } });
  };

  if (loading) return <p role="status">{t('common.loading')}</p>;

  // Not from a reset link, or the link didn't log them in: explain and offer a new link.
  if (!cameFromResetLink || !session) {
    return (
      <>
        <h1>{t('auth.confirm.invalidTitle')}</h1>
        <p data-testid="link-invalid">{t('auth.confirm.invalidBody')}</p>
        <p>
          <Link to="/forgot-password">{t('auth.confirm.requestNew')}</Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>{t('auth.reset.title')}</h1>

      <FormAlert message={formErrorKey ? t(formErrorKey) : null} />

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="form">
        <FormField
          id="reset-password"
          label={t('auth.fields.newPassword')}
          type="password"
          autoComplete="new-password"
          hint={t('auth.fields.passwordHint')}
          registration={register('password')}
          error={errors.password?.message ? t(errors.password.message) : undefined}
        />
        <FormField
          id="reset-confirm-password"
          label={t('auth.fields.confirmPassword')}
          type="password"
          autoComplete="new-password"
          registration={register('confirmPassword')}
          error={errors.confirmPassword?.message ? t(errors.confirmPassword.message) : undefined}
        />

        <button type="submit" className="button button--primary" disabled={isSubmitting}>
          {t('auth.reset.submit')}
        </button>
      </form>
    </>
  );
}
