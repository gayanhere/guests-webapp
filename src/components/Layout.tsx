// Layout.tsx: the frame around every page.
//
//   ┌──────────────────────────────────────────┐
//   │ Wedding Invitations     [සිංහල][தமிழ்][English] │  ← header (same on every page)
//   ├──────────────────────────────────────────┤
//   │ ...the page itself (<Outlet />)...       │  ← main content
//   └──────────────────────────────────────────┘

import { Link, Outlet } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LanguageSwitch } from './LanguageSwitch';

export function Layout() {
  const { t } = useTranslation();

  return (
    <>
      {/* <header> tells screen readers "this is the top bar of the site". */}
      <header className="site-header">
        <Link to="/" className="site-header__name" data-testid="header-home-link">
          {t('app.name')}
        </Link>
        <LanguageSwitch />
      </header>

      {/* <main> = the main content. Each page puts its own <h1> inside. */}
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
