// local-supabase.mjs: start/stop the LOCAL Supabase (in Docker) and write the settings files.
//
// Commands (see package.json):
//   npm run db:start  → start local Supabase, then write .env.local and .env.test
//                       (extra options go to the Supabase CLI: npm run db:start -- -x studio)
//   npm run db:env    → only re-write .env.local and .env.test (Supabase already running)
//   npm run db:reset  → wipe the local database and rebuild it from supabase/migrations
//   npm run db:stop   → stop local Supabase (data is kept for next time)
//
// Docker Desktop must be running first.
//
// About the keys written here:
//   The LOCAL Supabase uses the same demo keys on every computer; they only work on this
//   computer's local copy. Still, by project rule they go ONLY into git-ignored .env files,
//   never into code. The Turnstile values are Cloudflare's PUBLIC test keys, which always pass:
//   https://developers.cloudflare.com/turnstile/troubleshooting/testing/

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

// Cloudflare's official Turnstile TEST keys (public, documented, "always passes").
const TURNSTILE_TEST_SITE_KEY = '1x00000000000000000000AA';
const TURNSTILE_TEST_SECRET_KEY = '1x0000000000000000000000000000000AA';

// Where the Supabase CLI (installed in this project by npm) lives. It is a plain JavaScript file.
const SUPABASE_CLI = 'node_modules/supabase/dist/supabase.js';

// Run the Supabase CLI with the test CAPTCHA secret available.
function runSupabase(args, { capture = false } = {}) {
  // Start it with the same Node.js that runs this script (process.execPath). No shell is used,
  // so nothing in the arguments can be mistaken for an extra command.
  return execFileSync(process.execPath, [SUPABASE_CLI, ...args], {
    stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit',
    encoding: 'utf8',
    // config.jsonc reads the CAPTCHA secret from this variable: env(TURNSTILE_SECRET_KEY).
    env: { ...process.env, TURNSTILE_SECRET_KEY: TURNSTILE_TEST_SECRET_KEY },
  });
}

// Ask the running local Supabase for its addresses and keys, then write the two .env files.
function writeEnvFiles() {
  // Step 1: get the status as JSON (the CLI may print notices around it, so cut out the {...}).
  const output = runSupabase(['status', '-o', 'json'], { capture: true });
  const json = output.slice(output.indexOf('{'), output.lastIndexOf('}') + 1);
  const status = JSON.parse(json);

  // Step 2: .env.local: read by the APP (Vite). Only public values (VITE_ names end up in the browser).
  writeFileSync(
    '.env.local',
    [
      '# Written by scripts/local-supabase.mjs: LOCAL Supabase only. Git-ignored. Do not commit.',
      `VITE_SUPABASE_URL=${status.API_URL}`,
      `VITE_SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`,
      `VITE_TURNSTILE_SITE_KEY=${TURNSTILE_TEST_SITE_KEY}`,
      '',
    ].join('\n'),
  );

  // Step 3: .env.test: read by the TESTS only (never by the app). Includes the local admin key,
  // which tests use to create and delete their own test users.
  writeFileSync(
    '.env.test',
    [
      '# Written by scripts/local-supabase.mjs: LOCAL Supabase only. Git-ignored. Do not commit.',
      `VITE_SUPABASE_URL=${status.API_URL}`,
      `SUPABASE_URL=${status.API_URL}`,
      `SUPABASE_PUBLISHABLE_KEY=${status.PUBLISHABLE_KEY}`,
      `SUPABASE_SECRET_KEY=${status.SECRET_KEY}`,
      `MAILPIT_URL=${status.MAILPIT_URL}`,
      '',
    ].join('\n'),
  );

  console.log('Wrote .env.local (app) and .env.test (tests) for the local Supabase.');
  console.log(`Supabase Studio (look inside the database): ${status.STUDIO_URL}`);
  console.log(`Mailpit (the fake inbox for test emails):   ${status.MAILPIT_URL}`);
}

// Which command was asked for?
const command = process.argv[2];

switch (command) {
  case 'start':
    // Any extra options are passed on to the CLI. CI uses this to skip parts the tests don't
    // need, e.g.: node scripts/local-supabase.mjs start -x studio,postgres-meta
    runSupabase(['start', ...process.argv.slice(3)]);
    writeEnvFiles();
    break;
  case 'env':
    writeEnvFiles();
    break;
  case 'reset':
    // Rebuild the database from the migration files (all local data is wiped).
    runSupabase(['db', 'reset']);
    break;
  case 'stop':
    runSupabase(['stop']);
    break;
  default:
    console.error('Usage: node scripts/local-supabase.mjs <start|env|reset|stop>');
    process.exit(1);
}
