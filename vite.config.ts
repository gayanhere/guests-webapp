// vite.config.ts: settings for Vite (builds and serves the app) and Vitest (unit tests).
//
// Vite:   "npm run dev"     → runs the app on your laptop with instant reload.
//         "npm run build"   → packs the app into small files in dist/ for the web.
// Vitest: "npm run test:unit" → runs the unit tests (files ending in .test.ts / .test.tsx).

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    // Plugin 1: lets Vite understand React's .tsx files.
    react(),

    // Plugin 2: makes the app a PWA (Progressive Web App), so phones can
    // "install" it to the home screen and it opens like a normal app.
    VitePWA({
      // When we publish a new version, users get it automatically next time they open the app.
      registerType: 'autoUpdate',

      // The "manifest" is the app's ID card for the phone: name, colours, icons.
      manifest: {
        name: 'Wedding Invitations',
        short_name: 'Invitations',
        description: 'Invite guests, send personalised e-cards and count RSVPs.',
        lang: 'en',
        start_url: '/',
        // "standalone" = opens without the browser's address bar, like an app.
        display: 'standalone',
        theme_color: '#7a1f3d',
        background_color: '#fffaf3',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          // "maskable" lets Android crop the icon into a circle/rounded shape nicely.
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },

      // The "service worker" is a small background script that keeps a copy of the
      // app's files on the phone so it opens fast. These are the file types it keeps.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],

  // Vitest (unit test) settings.
  test: {
    // Only files ending in .test.ts(x) are unit tests.
    // (Files ending in .spec.ts are Playwright tests, so Vitest must ignore them.)
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts'],
    // Run in plain Node.js (no browser needed for these small tests).
    environment: 'node',
  },
});
