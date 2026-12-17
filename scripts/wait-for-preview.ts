// wait-for-preview.ts: waits until Cloudflare has built THIS commit of a pull request, then
// prints its preview address for the next CI steps ("Preview checks" job in ci.yml).
//
// How it works, in plain words:
//   1. Work out the branch's preview address (config/preview-address.ts),
//      e.g. https://chore-1-cloud-setup.guests-webapp.pages.dev
//   2. Every 15 seconds, open <address>/version.json. Each build writes its commit id there
//      (vite.config.ts). Cloudflare builds in parallel with our CI, so at first the address
//      shows an older build (or nothing yet).
//   3. As soon as version.json shows OUR commit id, write the address to GitHub's step output
//      and stop. After 15 minutes without it (PREVIEW_WAIT_MINUTES), stop with a clear error.
//
// Run: BRANCH=<branch> COMMIT_SHA=<full commit id> node scripts/wait-for-preview.ts
// The values come in through environment variables, not the command line, so a branch name
// with odd characters can never be run as a shell command.
// Prints only public things: the address, OUR commit id and fixed status words. It never
// prints text it received from the internet (a page could put fake GitHub commands or
// confusing text into the CI log that way). No keys exist in this script.

import { appendFileSync } from 'node:fs';
import { previewUrl } from '../config/preview-address.ts';

/** How long to wait at most (default 15 minutes; PREVIEW_WAIT_MINUTES can change it), and how often to look. */
const WAIT_MINUTES = Number(process.env.PREVIEW_WAIT_MINUTES ?? 15);
const MAX_WAIT_MS = WAIT_MINUTES * 60 * 1000;
const POLL_EVERY_MS = 15 * 1000;

/** Read a required setting, or stop with a message saying which one is missing. */
function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

/**
 * Ask the preview which commit it was built from, and compare it with ours.
 * In: the preview address and our commit id.
 * Out: 'ready' when the preview shows our commit; otherwise a short status made only of our
 * own words and the HTTP status number (never text from the page, see the top of this file).
 */
async function previewStatus(address: string, commit: string): Promise<string> {
  try {
    // "no-store" + a changing "?t=" so no cache anywhere hands us an old answer.
    const response = await fetch(`${address}/version.json?t=${Date.now()}`, { cache: 'no-store' });
    // No build at this address yet (Cloudflare answers 404), or another server error.
    if (!response.ok) return `no build yet (HTTP ${response.status})`;
    const body = (await response.json()) as { commit?: unknown };
    // Compare inside this function, so the page's text never leaves it.
    return body.commit === commit ? 'ready' : 'an older build';
  } catch {
    // Address not reachable yet, a network hiccup, or a reply that isn't JSON: keep waiting.
    return 'not reachable yet';
  }
}

async function main(): Promise<void> {
  // Step 1: which commit, and where its preview will appear.
  const branch = requiredEnv('BRANCH');
  const commit = requiredEnv('COMMIT_SHA');
  const address = previewUrl(branch);
  console.log(`Waiting for Cloudflare to build commit ${commit.slice(0, 7)} at ${address}`);

  // Step 2: look every 15 seconds until the preview shows our commit, or time runs out.
  const deadline = Date.now() + MAX_WAIT_MS;
  while (Date.now() < deadline) {
    const status = await previewStatus(address, commit);
    if (status === 'ready') {
      // Step 3: found it. Hand the address to the next steps of the CI job.
      console.log(`Preview is ready: ${address}`);
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `url=${address}\n`);
      return;
    }
    console.log(`  not yet (preview shows ${status}), checking again in 15 s`);
    await new Promise((resolve) => setTimeout(resolve, POLL_EVERY_MS));
  }

  // Step 4: gave up. Say where to look.
  throw new Error(
    `After ${WAIT_MINUTES} minutes ${address} still doesn't show commit ${commit.slice(0, 7)}. ` +
      'Check the Cloudflare dashboard (Workers & Pages → guests-webapp → Deployments): ' +
      'did the build fail, or is the branch address different from the one above?',
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
