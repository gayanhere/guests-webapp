// safe-targets.ts: the "never touch live" guard.
//
// Project rule: automated tests NEVER run against the live app or live database.
// playwright.config.ts calls assertSafeTestTargets() before any test starts.
// If the addresses aren't safe, it throws an error and the whole test run stops.
//
// Safe app addresses (baseURL):
//   - this computer: localhost / 127.0.0.1 / [::1]
//   - a Cloudflare PREVIEW link: <something>.<project>.pages.dev
//     (the live site <project>.pages.dev, without the extra part, is refused)
// Safe database addresses (Supabase URL), when one is set:
//   - this computer (the local Supabase copy running in Docker)
//   - the invite-test project: https://<test-project-ref>.supabase.co

// The names a computer can use for itself.
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

export interface TestTargets {
  /** Address of the app the tests open, e.g. http://localhost:4173 */
  baseURL: string;
  /** Address of the Supabase project the app talks to (not set before Supabase is added). */
  supabaseUrl?: string;
  /** The invite-test project's reference id (the part before .supabase.co). */
  testProjectRef?: string;
  /** Ending of Cloudflare preview links, e.g. "guests-webapp.pages.dev". */
  previewHostSuffix?: string;
}

// Helper: read an address safely. A badly typed address is also refused.
function readUrl(value: string, settingName: string): URL {
  try {
    return new URL(value);
  } catch {
    throw new Error(`[safety guard] ${settingName} is not a valid address: "${value}"`);
  }
}

export function assertSafeTestTargets(targets: TestTargets): void {
  // ---- Check 1: the app address ----
  const app = readUrl(targets.baseURL, 'BASE_URL');
  const appIsLocal = LOCAL_HOSTNAMES.has(app.hostname);
  // A preview link must have something BEFORE ".<suffix>" (the dot matters):
  // "abc123.guests-webapp.pages.dev" is a preview; "guests-webapp.pages.dev" is live.
  const appIsPreview =
    targets.previewHostSuffix !== undefined &&
    targets.previewHostSuffix !== '' &&
    app.hostname.endsWith(`.${targets.previewHostSuffix}`);

  if (!appIsLocal && !appIsPreview) {
    throw new Error(
      `[safety guard] Refusing to run tests against "${app.origin}". ` +
        'Tests may only run against this computer or a Cloudflare preview link, never live.',
    );
  }

  // ---- Check 2: the database address (only if one is set) ----
  if (targets.supabaseUrl === undefined || targets.supabaseUrl === '') {
    // No database yet (before Supabase is connected): nothing more to check.
    return;
  }

  const database = readUrl(targets.supabaseUrl, 'VITE_SUPABASE_URL');
  const databaseIsLocal = LOCAL_HOSTNAMES.has(database.hostname);
  const databaseIsTestProject =
    targets.testProjectRef !== undefined &&
    targets.testProjectRef !== '' &&
    database.hostname === `${targets.testProjectRef}.supabase.co`;

  if (!databaseIsLocal && !databaseIsTestProject) {
    throw new Error(
      `[safety guard] Refusing to run tests against the Supabase project at "${database.origin}". ` +
        'Tests may only use the local Supabase copy or the invite-test project ' +
        '(set INVITE_TEST_PROJECT_REF to the test project id). Never live.',
    );
  }
}
