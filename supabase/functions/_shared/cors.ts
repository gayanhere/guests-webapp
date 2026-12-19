// cors.ts: which web addresses may call our Edge Functions from a browser (CORS).
//
// Plain words: a browser only lets a page read a function's answer if the function says "I accept
// calls from that page's address". This file holds our list of accepted addresses, and the
// answer headers that say so. All our functions share it.
//
// Note: CORS is a browser rule, not a lock. Scripts outside a browser ignore it, so every
// function still checks the login token itself. CORS only stops OTHER websites from making a
// visitor's browser call our functions and read the answer.

/** Exact addresses that may call: the local app (dev and preview ports) and the main site. */
const ALLOWED_EXACT = new Set([
  'http://localhost:4173', // "npm run preview" (used by all Playwright tests)
  'http://127.0.0.1:4173',
  'http://localhost:5173', // "npm run dev"
  'http://127.0.0.1:5173',
  'https://guests-webapp.pages.dev', // the Cloudflare Pages main address
]);

/**
 * Cloudflare preview addresses: https://<branch alias or build id>.guests-webapp.pages.dev
 * (letters, digits and "-" only, at most 28 characters: see config/preview-address.ts).
 */
const PREVIEW_ADDRESS = /^https:\/\/[a-z0-9-]{1,28}\.guests-webapp\.pages\.dev$/;

/**
 * Is this page address allowed to call our functions?
 * In: the browser's "Origin" header (null when there is none). Out: true or false.
 */
export function isAllowedOrigin(origin: string | null): boolean {
  if (origin === null) return false;
  return ALLOWED_EXACT.has(origin) || PREVIEW_ADDRESS.test(origin);
}

/**
 * The CORS headers to send back.
 * In: the browser's "Origin" header. Out: headers that accept that address if it is on our
 * list; for any other address, no "Allow-Origin" header at all (so the browser blocks it).
 */
export function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    // Which request headers supabase-js sends with a function call.
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    // Our functions only take POST (plus the browser's OPTIONS "may I?" pre-check).
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    // The answer depends on the Origin header, so caches must not mix answers up.
    Vary: 'Origin',
  };
  if (isAllowedOrigin(origin)) headers['Access-Control-Allow-Origin'] = origin as string;
  return headers;
}
