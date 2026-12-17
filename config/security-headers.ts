// security-headers.ts: reads our security headers from public/_headers, so the LOCAL copy of the
// app sends exactly the same headers as Cloudflare does on preview links and the live site.
//
// Why: all Playwright tests run against the local copy ("npm run preview"). If it sends the same
// strict rules (Content-Security-Policy etc.), every test run proves those rules don't break the
// app, on every pull request. One file (public/_headers) stays the single source of truth.
//
// Used by vite.config.ts (preview server). Tested by tests/config/security-headers.test.ts.

import { readFileSync } from 'node:fs';

/** Where the headers file lives (Vite copies everything in public/ into the built app). */
export const HEADERS_FILE = 'public/_headers';

/**
 * Read the headers for "/*" (every page) from the text of a _headers file.
 * In: the file's text. Out: { 'Header-Name': 'value', ... }.
 * Throws if the file has no "/*" block, or a line it doesn't understand, so a typo can't
 * silently switch protection off.
 */
export function parseHeadersFile(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  // Which address pattern the current indented lines belong to (null = none seen yet).
  let currentPattern: string | null = null;
  let sawEverythingBlock = false;

  for (const rawLine of text.split(/\r?\n/)) {
    // Step 1: skip empty lines and notes (lines starting with #).
    const trimmed = rawLine.trim();
    if (trimmed === '' || trimmed.startsWith('#')) continue;

    // Step 2: a line WITHOUT indentation starts a new address pattern, e.g. "/*".
    if (!/^\s/.test(rawLine)) {
      currentPattern = trimmed;
      if (currentPattern === '/*') sawEverythingBlock = true;
      continue;
    }

    // Step 3: an indented "Name: value" line. We only support the "/*" block for now: our app
    // has one set of rules for everything. Anything else is refused, so nobody adds a rule
    // here that the local copy would quietly ignore.
    if (currentPattern !== '/*') {
      throw new Error(
        `${HEADERS_FILE}: only the "/*" block is supported, found "${currentPattern}"`,
      );
    }
    const colon = trimmed.indexOf(':');
    if (colon <= 0) throw new Error(`${HEADERS_FILE}: can't read the line "${trimmed}"`);
    const name = trimmed.slice(0, colon).trim();
    const value = trimmed.slice(colon + 1).trim();
    if (value === '') throw new Error(`${HEADERS_FILE}: "${name}" has no value`);
    headers[name] = value;
  }

  if (!sawEverythingBlock) throw new Error(`${HEADERS_FILE}: the "/*" block is missing`);
  return headers;
}

/**
 * The headers for the LOCAL copy of the app: the same as public/_headers, with ONE addition.
 * In: the Supabase address the app uses (from VITE_SUPABASE_URL), if any.
 * Out: the headers to send.
 *
 * The one addition: the local Supabase runs at http://127.0.0.1:54321, which the cloud rule
 * "https://*.supabase.co" doesn't cover. Without it, the strict policy would block every call
 * to the local database. Only that one address is added; cloud addresses are already covered.
 */
export function localPreviewHeaders(
  supabaseUrl: string | undefined,
  fileText: string = readFileSync(HEADERS_FILE, 'utf8'),
): Record<string, string> {
  // Step 1: start from exactly what Cloudflare sends.
  const headers = parseHeadersFile(fileText);
  const policy = headers['Content-Security-Policy'];
  if (!supabaseUrl || !policy) return headers;

  // Step 2: is the app's Supabase already allowed? (https://<id>.supabase.co is.)
  const supabase = new URL(supabaseUrl);
  if (supabase.protocol === 'https:' && supabase.hostname.endsWith('.supabase.co')) return headers;

  // Step 3: add the local Supabase address to "connect-src" (the "may talk to" list) only.
  headers['Content-Security-Policy'] = policy.replace(
    /connect-src ([^;]*)/,
    (_match, sources: string) => `connect-src ${sources} ${supabase.origin}`,
  );
  return headers;
}
