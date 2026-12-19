// config/coverage-scope.ts: which files count towards the "80% of new code is tested" rule.
//
// Owner decision (2026-12-17): the 80% rule counts LOGIC files only (rules, parsers, phone
// numbers, text fitting...). Those must have unit tests (Vitest). Files that only show screens
// or only talk to Supabase / the browser are left out of the coverage NUMBER, because the
// Playwright browser and API tests cover them and SonarQube can't see Playwright's coverage.
// SonarQube still checks the left-out files for bugs, security weak spots and copy-paste.
//
// Two places use this list:
//   1. vite.config.ts: "npm run test:coverage" measures only these files.
//   2. sonar-project.properties: SonarQube's "sonar.coverage.exclusions" must list exactly
//      COVERAGE_EXCLUDE. A unit test (tests/config/coverage-scope.test.ts) fails if the two drift
//      apart, so the number you see locally is the number SonarQube uses.
//
// Patterns are written out one by one (no {ts,tsx} shortcuts) because SonarQube's patterns
// only understand * , ** and ?.

// Where the app's own code lives (these folders are measured).
export const COVERAGE_INCLUDE = ['src/**/*.ts', 'src/**/*.tsx', 'config/**/*.ts'];

// Files left out of the coverage number, and why.
export const COVERAGE_EXCLUDE = [
  // Unit test files themselves are not app code.
  '**/*.test.ts',
  '**/*.test.tsx',
  // Type declarations: no code runs.
  'src/vite-env.d.ts',
  // Screens and React building blocks (pages, forms, buttons): covered by Playwright E2E tests.
  'src/**/*.tsx',
  // Files that only send requests to Supabase: covered by Playwright API and E2E tests.
  // (Naming rule: a file that talks to Supabase for one feature is called <feature>-api.ts.)
  'src/**/*-api.ts',
  // Setup files that only connect the app to Supabase, translations and React: no own logic.
  'src/lib/supabase.ts',
  'src/lib/i18n.ts',
  'src/lib/query-client.ts',
  'src/lib/auth/auth-context.ts',
];

// Edge Functions (Deno, "npm run test:functions:coverage"): the same rule. Each function's
// index.ts only connects its handler to the real Supabase (covered by the Playwright API and
// E2E tests); the decisions live in handler.ts and _shared/, which the Deno unit tests cover.
export const FUNCTIONS_COVERAGE_EXCLUDE = ['supabase/functions/**/index.ts'];
