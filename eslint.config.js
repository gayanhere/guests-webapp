// eslint.config.js: rules for ESLint, the tool that spots likely bugs and bad patterns.
// Run it with "npm run lint". CI runs it on every pull request.
//
// Besides general checks, it ENFORCES some project rules automatically:
//   - app code: no console.log (so names/phone numbers can't be logged by accident; security rule 7)
//   - Playwright tests: no waitForTimeout, no CSS/XPath locators, no skipped or focused tests

import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import playwright from 'eslint-plugin-playwright';
import prettier from 'eslint-config-prettier';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  // Folders that are generated automatically: don't check them.
  globalIgnores([
    'dist',
    'dev-dist',
    'coverage',
    'playwright-report',
    'test-results',
    'blob-report',
  ]),

  // ---- 1. All JavaScript and TypeScript files: the standard recommended checks ----
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },

  // ---- 2. App code (runs in the browser) ----
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
    rules: {
      // Security rule 7: never log names or phone numbers. Simplest safe rule: no console.log
      // at all in app code. (console.warn / console.error are allowed for real errors.)
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },

  // ---- 3. Tool and test code (runs in Node.js) ----
  {
    files: ['tests/**/*.ts', '*.config.{js,ts}', 'scripts/**/*.mjs'],
    languageOptions: { globals: globals.node },
  },

  // ---- 3b. Edge Functions (run on Supabase's servers, in Deno) ----
  {
    files: ['supabase/functions/**/*.ts'],
    // "Deno" is the runtime's built-in toolbox (environment variables, starting the server).
    languageOptions: { globals: { Deno: 'readonly' } },
    rules: {
      // Security rule 7: logs hold only ids, status codes and timings. console.info is the one
      // place a function writes its log line (see delete-account/index.ts); no console.log.
      'no-console': ['error', { allow: ['info', 'warn', 'error'] }],
    },
  },

  // ---- 4. Playwright test code: project test rules (see CLAUDE.md section 7) ----
  {
    files: ['tests/**/*.ts'],
    // Unit tests (.test.ts) use Vitest, not Playwright, so these rules don't apply to them.
    ignores: ['tests/**/*.test.ts'],
    extends: [playwright.configs['flat/recommended']],
    rules: {
      // No fixed sleeps: use Playwright's auto-waiting instead.
      'playwright/no-wait-for-timeout': 'error',
      // Only getByRole / getByLabel / getByTestId: no page.locator('css or xpath').
      'playwright/no-raw-locators': 'error',
      // Never skip a test (fix the cause instead), and never leave test.only behind.
      'playwright/no-skipped-test': 'error',
      'playwright/no-focused-test': 'error',
      // Don't force clicks on hidden/covered elements: that hides real bugs.
      'playwright/no-force-option': 'error',
      // Old-style element handles are flaky; use locators.
      'playwright/no-element-handle': 'error',
    },
  },

  // ---- 5. Turn off style rules that Prettier handles (must be last) ----
  prettier,
]);
