// vite.config.ts: settings for Vite (builds and serves the app) and Vitest (unit tests).
//
// Vite:   "npm run dev"     → runs the app on your laptop with instant reload.
//         "npm run build"   → packs the app into small files in dist/ for the web.
// Vitest: "npm run test:unit" → runs the unit tests (files ending in .test.ts / .test.tsx).
//         "npm run test:coverage" → the same, plus a report of which code lines the tests ran.

import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { localPreviewHeaders } from './config/security-headers.ts';
import { COVERAGE_EXCLUDE, COVERAGE_INCLUDE } from './config/coverage-scope.ts';

export default defineConfig(({ mode }) => ({
  // "npm run preview" (the built app on your laptop, used by ALL Playwright tests) sends the
  // same security headers as Cloudflare (public/_headers), plus the local Supabase address.
  // Not for "npm run dev": its instant-reload tools need things the strict policy forbids.
  preview: {
    headers: localPreviewHeaders(loadEnv(mode, process.cwd(), 'VITE_').VITE_SUPABASE_URL),
  },

  plugins: [
    // Plugin 1: lets Vite understand React's .tsx files.
    react(),

    // Plugin 1b (our own, a few lines): writes dist/version.json = { "commit": "<git commit id>" }.
    // Why: the "Preview checks" CI job opens the pull request's preview address and must know
    // it is looking at THIS commit, not an older build (scripts/wait-for-preview.ts).
    // Cloudflare Pages tells the build its commit id in CF_PAGES_COMMIT_SHA; elsewhere
    // (laptop, GitHub CI) the file just says "local". The commit id is not secret: the
    // repository is public.
    {
      name: 'version-file',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ commit: process.env.CF_PAGES_COMMIT_SHA ?? 'local' }),
        });
      },
    },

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

    // Coverage report ("npm run test:coverage"): which lines of the logic files the unit tests
    // ran. Only switched on when asked for, so "npm run test:unit" stays fast.
    coverage: {
      // v8 = Node's own built-in line counter (no code rewriting needed).
      provider: 'v8',
      // Which files count: the logic files (list and reasons in config/coverage-scope.ts).
      include: COVERAGE_INCLUDE,
      exclude: COVERAGE_EXCLUDE,
      // Report formats: "text" = the table printed in the terminal; "lcov" = the file
      // SonarQube reads (coverage/lcov.info); "html" = a clickable report in coverage/index.html.
      reporter: ['text', 'lcov', 'html'],
      // Output folder (git-ignored).
      reportsDirectory: 'coverage',
    },
  },
}));
