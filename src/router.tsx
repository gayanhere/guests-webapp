// router.tsx: the map of the app: which address shows which page.
//
// Every page sits inside <Layout> (header + language switch). Pages are grouped by who may see them:
//   - Visitors only (logged-in users are sent to /dashboard): welcome, sign up, log in.
//   - Anyone: check-email, forgot-password, the email-link landing page, reset-password,
//             "account deleted" (FR-04) and "page not found".
//   - Logged-in users only (others are sent to /login): the dashboard ("My events"),
//     create an event, edit an event, the guest list, add a guest, edit a guest, make a
//     household, edit a household (F3), settings (FR-04 "Delete my account").

import { createBrowserRouter } from 'react-router';
import { Layout } from './components/Layout';
import { RedirectIfLoggedIn, RequireAuth } from './lib/auth/route-guards';
import { LandingPage } from './features/accounts/LandingPage';
import { SignUpPage } from './features/accounts/SignUpPage';
import { CheckEmailPage } from './features/accounts/CheckEmailPage';
import { LoginPage } from './features/accounts/LoginPage';
import { ForgotPasswordPage } from './features/accounts/ForgotPasswordPage';
import { AuthConfirmPage } from './features/accounts/AuthConfirmPage';
import { AuthCallbackPage } from './features/accounts/AuthCallbackPage';
import { ResetPasswordPage } from './features/accounts/ResetPasswordPage';
import { SettingsPage } from './features/accounts/SettingsPage';
import { AccountDeletedPage } from './features/accounts/AccountDeletedPage';
import { DashboardPage } from './features/events/DashboardPage';
import { CreateEventPage } from './features/events/CreateEventPage';
import { EditEventPage } from './features/events/EditEventPage';
import { GuestListPage } from './features/guests/GuestListPage';
import { AddGuestPage } from './features/guests/AddGuestPage';
import { EditGuestPage } from './features/guests/EditGuestPage';
import { ImportGuestsPage } from './features/import/ImportGuestsPage';
import { NewHouseholdPage } from './features/households/NewHouseholdPage';
import { EditHouseholdPage } from './features/households/EditHouseholdPage';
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
      // Where Google's sign-in screen sends the browser back to (FR-01).
      { path: '/auth/callback', element: <AuthCallbackPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/account-deleted', element: <AccountDeletedPage /> },

      // Logged-in users only.
      {
        element: <RequireAuth />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/events/new', element: <CreateEventPage /> },
          { path: '/events/:eventId/edit', element: <EditEventPage /> },
          { path: '/guests', element: <GuestListPage /> },
          { path: '/guests/new', element: <AddGuestPage /> },
          { path: '/guests/import', element: <ImportGuestsPage /> },
          { path: '/guests/:guestId/edit', element: <EditGuestPage /> },
          { path: '/households/new', element: <NewHouseholdPage /> },
          { path: '/households/:householdId/edit', element: <EditHouseholdPage /> },
          { path: '/settings', element: <SettingsPage /> },
        ],
      },

      // Any other address.
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
