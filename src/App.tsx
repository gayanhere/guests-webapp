// App.tsx: the top of the app.
//
// It wraps every page in:
//   1. AuthProvider:   keeps track of who is logged in (useAuth() works on every page).
//   2. RouterProvider: shows the right page for the current address (see router.tsx).

import { RouterProvider } from 'react-router/dom';
import { AuthProvider } from './lib/auth/AuthProvider';
import { router } from './router';

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
