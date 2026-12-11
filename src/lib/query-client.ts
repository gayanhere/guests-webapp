// query-client.ts: the app's ONE "data cache" (TanStack Query).
//
// What it does, in plain words: when a screen loads data (e.g. "my events"), TanStack Query keeps
// a copy in memory, shows a loading message while waiting, retries once if the network hiccups,
// and reloads the data after a change (e.g. after an event is saved).
//
// Privacy: the cache is emptied when the user logs out (see AuthProvider.tsx), so the next person
// using the same browser can never see the previous couple's data.

import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Try once more if loading fails (a dropped mobile connection), then show the error.
      retry: 1,
      // Data loaded in the last 30 seconds is fresh enough to show without reloading.
      staleTime: 30_000,
    },
    mutations: {
      // Never repeat a save or delete automatically: the user decides whether to try again.
      retry: 0,
    },
  },
});
