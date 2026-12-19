// cors_test.ts: unit tests (Deno test) for which web addresses may call our Edge Functions.
// Run: npm run test:functions

import assert from 'node:assert/strict';
import { corsHeaders, isAllowedOrigin } from './cors.ts';

Deno.test('NFR-07 the local app, the main site and Cloudflare previews may call', () => {
  // Arrange: addresses our own app runs at.
  const ours = [
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'http://localhost:5173',
    'https://guests-webapp.pages.dev',
    'https://chore-1-cloud-setup.guests-webapp.pages.dev', // branch preview
    'https://cba40b25.guests-webapp.pages.dev', // one build's own preview address
  ];
  // Act + Assert: each one is allowed.
  for (const origin of ours) assert.equal(isAllowedOrigin(origin), true, origin);
});

Deno.test('NFR-07 other websites and look-alike addresses may not call', () => {
  // Arrange: addresses an attacker could use, including tricks that only LOOK like ours.
  const others = [
    null, // no Origin header
    'https://evil.example',
    'http://guests-webapp.pages.dev', // http, not https
    'https://guests-webapp.pages.dev.evil.example', // our name as the start of another domain
    'https://evil.example/guests-webapp.pages.dev',
    'https://a.b.guests-webapp.pages.dev', // two levels deep (Cloudflare never makes these)
    'https://UPPER.guests-webapp.pages.dev', // aliases are lower case
    'https://this-alias-is-far-too-long-to-be-real.guests-webapp.pages.dev', // over 28 characters
    'https://chore-1.guests-webapp.pages.dev:8443', // other port
    'http://localhost:3000', // a different local program
  ];
  // Act + Assert: none is allowed.
  for (const origin of others) assert.equal(isAllowedOrigin(origin), false, String(origin));
});

Deno.test('NFR-07 an allowed address gets its own address back; others get no Allow-Origin', () => {
  // Arrange + Act: headers for one allowed and one other address.
  const allowed = corsHeaders('http://localhost:4173');
  const other = corsHeaders('https://evil.example');

  // Assert: only the allowed one is accepted (never "*", which would accept everyone).
  assert.equal(allowed['Access-Control-Allow-Origin'], 'http://localhost:4173');
  assert.equal('Access-Control-Allow-Origin' in other, false);
  // Both say the answer depends on the caller's address, and list what supabase-js sends.
  assert.equal(other.Vary, 'Origin');
  assert.match(allowed['Access-Control-Allow-Headers'], /authorization/);
  assert.match(allowed['Access-Control-Allow-Headers'], /apikey/);
});
