// route-guards.tsx: "doormen" for pages.
//
//   RequireAuth:        only logged-in users get in. Everyone else is sent to the login page.
//                       (FR-03-AC2: after logout, Back or a saved link shows login, not data.)
//                       Exception (FR-04): if this device just found out the account was
//                       deleted, it shows "Your account has been deleted" instead.
//   RedirectIfLoggedIn: pages like "log in" or "sign up" make no sense when already logged in,
//                       so logged-in users are sent to their dashboard instead.
//
// Important: these guards only decide which SCREEN to show. The real protection of data is
// Row Level Security in the database, which checks every request no matter what the app shows.

import { Navigate, Outlet, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from './auth-context';

/** Shown for a moment while we check whether someone is logged in. */
function CheckingLogin() {
  const { t } = useTranslation();
  // role="status" makes screen readers announce the text politely.
  return <p role="status">{t('common.loading')}</p>;
}

export function RequireAuth() {
  const { session, loading, accountGone } = useAuth();
  const location = useLocation();

  if (loading) return <CheckingLogin />;

  // The account was deleted (here or on another device): say so, instead of a login form that
  // could make the user think they were simply logged out.
  if (!session && accountGone) return <Navigate to="/account-deleted" replace />;

  // Not logged in: go to login, and remember where they wanted to go (to return after login).
  // "replace" swaps the history entry, so Back doesn't bounce them into this page again.
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // Logged in: show the requested page.
  return <Outlet />;
}

export function RedirectIfLoggedIn() {
  const { session, loading } = useAuth();

  if (loading) return <CheckingLogin />;
  if (session) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
