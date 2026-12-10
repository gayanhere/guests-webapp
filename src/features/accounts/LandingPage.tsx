// LandingPage.tsx: the welcome page at "/" for visitors who are not logged in.
// Shows the app name, a one-line introduction and two buttons: create an account / log in.

import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';

export function LandingPage() {
  const { t } = useTranslation();

  return (
    <>
      <h1 data-testid="app-title">{t('app.name')}</h1>
      <p data-testid="home-intro">{t('home.intro')}</p>

      <div className="actions">
        <Link to="/signup" className="button button--primary">
          {t('home.signUp')}
        </Link>
        <Link to="/login" className="button">
          {t('home.logIn')}
        </Link>
      </div>
    </>
  );
}
