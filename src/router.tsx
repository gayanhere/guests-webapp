// router.tsx: the map of the app: which address shows which page.
//
// Every page sits inside <Layout> (header + language switch). Pages are grouped by who may see them:
//   - Visitors only (logged-in users are sent to /dashboard): welcome, sign up, log in.
//   - Anyone: check-email, forgot-password, the email-link landing page, reset-password,
//             and "page not found".
//   - Logged-in users only (others are sent to /login): the dashboard.

import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { RedirectIfLoggedIn, RequireAuth } from './lib/auth/route-guards';
import { LandingPage } from './features/accounts/LandingPage';
import { SignUpPage } from './features/accounts/SignUpPage';
import { CheckEmailPage } from './features/accounts/CheckEmailPage';
import { LoginPage } from './features/accounts/LoginPage';
import { ForgotPasswordPage } from './features/accounts/ForgotPasswordPage';
import { AuthConfirmPage } from './features/accounts/AuthConfirmPage';
import { ResetPasswordPage } from './features/accounts/ResetPasswordPage';
import { DashboardPage } from './features/events/DashboardPage';
import { NotFoundPage } from './NotFoundPage';

export const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      // Visitors only.
      {
        element: <RedirectIfLoggedIn />,
        children: [
          { path: '/', element: <LandingPage /> },
          { path: '/signup', element: <SignUpPage /> },
          { path: '/login', element: <LoginPage /> },
        ],
      },

      // Anyone.
      { path: '/check-email', element: <CheckEmailPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/auth/confirm', element: <AuthConfirmPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },

      // Logged-in users only.
      {
        element: <RequireAuth />,
        children: [{ path: '/dashboard', element: <DashboardPage /> }],
      },

      // Any other address.
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
