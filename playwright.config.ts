// playwright.config.ts: settings for all Playwright tests (E2E, API, access, visual).
//
// Selenium/Java comparison: this is like testng.xml + your WebDriver setup class:
// which tests to run, on which browsers/devices, where the app is, what to keep on failure.

import { defineConfig, devices } from '@playwright/test';
import { assertSafeTestTargets } from './tests/fixtures/safe-targets';

// ---- Step 1: read local test settings ----
// If a git-ignored file called .env.test exists, load its values (e.g. test user passwords).
// If it doesn't exist yet, that's fine: just carry on.
try {
  process.loadEnvFile('.env.test');
} catch {
  // No .env.test file: nothing to load.
}

// Are we running in GitHub Actions (CI)? GitHub sets CI=true automatically.
const isCI = Boolean(process.env.CI);

// ---- Step 2: where is the app? ----
// By default we start the app on this computer at port 4173.
// To test a Cloudflare preview instead, set BASE_URL to the preview link.
const PORT = 4173;
const baseURL = process.env.BASE_URL ?? `http://localhost:${PORT}`;

// ---- Step 3: the safety guard ----
// Stops the whole run if the app or database address could be LIVE.
// Two database addresses are checked:
//   VITE_SUPABASE_URL = the one the APP (in the browser) talks to;
//   SUPABASE_URL      = the one the TESTS call directly (to create/delete test users).
for (const supabaseUrl of [process.env.VITE_SUPABASE_URL, process.env.SUPABASE_URL]) {
  assertSafeTestTargets({
    baseURL,
    supabaseUrl,
    testProjectRef: process.env.INVITE_TEST_PROJECT_REF,
    previewHostSuffix: process.env.PREVIEW_HOST_SUFFIX ?? 'guests-webapp.pages.dev',
  });
}

export default defineConfig({
  // Where the tests are. Only files ending in .spec.ts are Playwright tests
  // (.test.ts files are unit tests for Vitest).
  testDir: './tests',
  testMatch: '**/*.spec.ts',

  // Run tests in parallel to save time (each test has its own data, so this is safe).
  fullyParallel: true,
  // In CI, fail if someone left "test.only" in the code (it would skip all other tests).
  forbidOnly: isCI,
  // Retries: none on your laptop. One in CI, ONLY to detect flaky tests:
  // a test that passes on retry is reported as "flaky" and gets a bug ticket.
  retries: isCI ? 1 : 0,
  // Number of tests running at the same time in CI.
  workers: isCI ? 2 : undefined,

  // Reports: a readable list in the terminal (or GitHub annotations in CI) plus an HTML report.
  reporter: isCI
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],

  // Settings shared by every test.
  use: {
    baseURL,
    // Browser language for tests. Fixed to English so results are predictable;
    // tests that need Sinhala or Tamil set their own.
    locale: 'en-US',
    // On failure, keep a trace (step-by-step recording), a screenshot and a video.
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    // API and access-control tests call Supabase directly, without a browser screen,
    // so they run ONCE (not once per device).
    {
      name: 'API',
      testMatch: ['api/**/*.spec.ts', 'access/**/*.spec.ts'],
    },

    // "Preview checks" (tests/preview/): only when BASE_URL points at a Cloudflare preview link.
    // They check what can only be seen there (real security headers, real CAPTCHA, invite-test)
    // and need NO login and NO admin key: invite-test has a real CAPTCHA, so automated logins
    // can't work there (decision 2026-12-16). Logged-in journeys run on the local copy instead.
    // Run: npx playwright test --project=Preview  (CI job "Preview checks" in ci.yml).
    ...(process.env.BASE_URL
      ? [
          {
            name: 'Preview',
            testMatch: 'preview/**/*.spec.ts',
            use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } },
          },
        ]
      : []),

    // The three device setups every pull request is tested on, for the screen (E2E) tests.
    // (Like running a TestNG suite on three Selenium Grid nodes.)
    {
      name: 'Desktop Chrome',
      testIgnore: ['api/**', 'access/**', 'preview/**'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 768 } },
    },
    {
      // Android phone emulation (Chrome engine).
      name: 'Pixel',
      // The big-list speed tests run on Desktop Chrome only: they imitate a mid-range phone by
      // slowing Chrome's processor down, so running them here too would only repeat them.
      testIgnore: ['api/**', 'access/**', 'preview/**', 'e2e/import-speed.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
    {
      // iPhone emulation (Safari's WebKit engine). Not a real iPhone: real devices are
      // still tested manually (test plan risk R-10).
      name: 'iPhone',
      // The speed tests also need Chrome's processor slowdown, which WebKit doesn't have.
      testIgnore: ['api/**', 'access/**', 'preview/**', 'e2e/import-speed.spec.ts'],
      use: { ...devices['iPhone 13'] },
    },
  ],

  // Start the app automatically before the tests, unless BASE_URL points elsewhere.
  // It builds the app exactly as it would go live, then serves it at port 4173.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npm run build && npm run preview',
        url: baseURL,
        // On your laptop, reuse the app if it's already running; in CI always start fresh.
        reuseExistingServer: !isCI,
        // Building can take a while on a slow machine: allow up to 3 minutes.
        timeout: 180_000,
      },
});
