// preview-address.ts: works out a pull request's Cloudflare preview address from its branch name.
//
// Cloudflare Pages gives every branch a fixed "branch alias" address, e.g. the branch
// "chore/1-cloud-setup" is always at https://chore-1-cloud-setup.guests-webapp.pages.dev
// (the newest build of that branch). Cloudflare's rule: lower-case letters, every character
// that isn't a-z or 0-9 becomes "-", and at most 28 characters.
//
// Used by scripts/wait-for-preview.ts (CI). Tested by tests/config/preview-address.test.ts.

/** The ending of all our preview addresses (the Cloudflare Pages project "guests-webapp"). */
export const PREVIEW_HOST_SUFFIX = 'guests-webapp.pages.dev';

/** Cloudflare keeps at most this many characters of the branch name. */
const MAX_ALIAS_LENGTH = 28;

/**
 * Drops "-" from the start and the end of a text ("--a-b--" → "a-b"); dashes in the middle stay.
 * Done with a simple loop instead of a pattern: SonarQube warned that the pattern version can
 * get very slow on long runs of "-" (it re-checks the same characters over and over).
 */
function trimDashes(text: string): string {
  // Step 1: move the start forward past any leading "-".
  let start = 0;
  while (start < text.length && text[start] === '-') start++;
  // Step 2: move the end back past any trailing "-" (never before the start).
  let end = text.length;
  while (end > start && text[end - 1] === '-') end--;
  // Step 3: keep what's in between.
  return text.slice(start, end);
}

/**
 * The branch alias Cloudflare uses in the address.
 * In: a branch name, e.g. "chore/1-cloud-setup". Out: e.g. "chore-1-cloud-setup".
 */
export function branchAlias(branch: string): string {
  const alias = branch
    // Step 1: lower case ("Feature/X" → "feature/x").
    .toLowerCase()
    // Step 2: anything that isn't a letter or digit becomes "-" ("/", "_", "." ...).
    .replace(/[^a-z0-9]/g, '-')
    // Step 3: keep at most 28 characters.
    .slice(0, MAX_ALIAS_LENGTH);
  // Step 4: an address part can't start or end with "-", so those are dropped.
  const trimmed = trimDashes(alias);
  if (trimmed === '') throw new Error(`Branch "${branch}" gives an empty preview address`);
  return trimmed;
}

/**
 * The full preview address for a branch.
 * In: branch name (and, optionally, another address ending). Out: e.g.
 * "https://chore-1-cloud-setup.guests-webapp.pages.dev".
 */
export function previewUrl(branch: string, hostSuffix: string = PREVIEW_HOST_SUFFIX): string {
  return `https://${branchAlias(branch)}.${hostSuffix}`;
}
