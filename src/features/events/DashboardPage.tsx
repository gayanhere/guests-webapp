// DashboardPage.tsx: "My events" (placeholder) for logged-in users, with the Log out button.
//
// Real event lists arrive in F2. For now it shows who is logged in, an optional notice
// ("email confirmed" / "password changed"), and the Log out button (FR-03).

import { useNavigate, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth/auth-context';
import { FormAlert } from '../../components/FormAlert';

// The notices other pages may ask us to show, and their translation keys.
const NOTICE_KEYS: Record<string, string> = {
  emailConfirmed: 'dashboard.notices.emailConfirmed',
  passwordChanged: 'dashboard.notices.passwordChanged',
};

export function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  // A notice passed by the previous page, if any.
  const notice = (location.state as { notice?: unknown } | null)?.notice;
  const noticeKey = typeof notice === 'string' ? NOTICE_KEYS[notice] : undefined;

  const logOut = async () => {
    // Step 1: end the login in THIS browser only ("local"), removing the saved session.
    // (Other devices stay logged in; logging out of a shared computer shouldn't log out a phone.)
    await supabase.auth.signOut({ scope: 'local' });
    // Step 2: go to the login page. "replace" so Back doesn't show this page again (FR-03-AC2).
    navigate('/login', { replace: true });
  };

  return (
    <>
      <h1>{t('dashboard.title')}</h1>

      <FormAlert kind="success" message={noticeKey ? t(noticeKey) : null} />

      <p data-testid="logged-in-as">{t('dashboard.loggedInAs', { email: user?.email ?? '' })}</p>
      <p>{t('dashboard.comingSoon')}</p>

      <button type="button" className="button" onClick={() => void logOut()}>
        {t('dashboard.logOut')}
      </button>
    </>
  );
}
