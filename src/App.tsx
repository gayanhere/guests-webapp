// App.tsx: the top of the app.
//
// It wraps every page in:
//   1. QueryClientProvider: the data cache, so screens can load and save data (lib/query-client.ts).
//   2. AuthProvider:        keeps track of who is logged in (useAuth() works on every page).
//   3. RouterProvider:      shows the right page for the current address (see router.tsx).

import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router/dom';
import { AuthProvider } from './lib/auth/AuthProvider';
import { queryClient } from './lib/query-client';
import { router } from './router';

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
