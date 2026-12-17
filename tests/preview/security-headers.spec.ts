// security-headers.spec.ts: PREVIEW check. Does Cloudflare really send our security headers?
//
// Runs only against a Cloudflare preview link (project "Preview" in playwright.config.ts).
// On the laptop the local copy sends the same headers itself (config/security-headers.ts);
// this check proves CLOUDFLARE reads public/_headers too, so the protections exist where real
// people will use the app (NFR-07).
//
// Covers:
//   NFR-07: every header from public/_headers is on the home page, the login page and an inner
//           page address; inner addresses open the app (not a "not found" page).

import { readFileSync } from 'node:fs';
import { test, expect } from '../fixtures';
import { HEADERS_FILE, parseHeadersFile } from '../../config/security-headers';

// What Cloudflare must send: exactly the rules in our headers file.
const EXPECTED = parseHeadersFile(readFileSync(HEADERS_FILE, 'utf8'));

// The home page, a public page, and an inner page address someone may have bookmarked.
const ADDRESSES = ['/', '/login', '/events/new'];

test.describe('Preview link: security headers', () => {
  for (const address of ADDRESSES) {
    test(`NFR-07 ${address} comes with every security header from public/_headers @security`, async ({
      request,
    }) => {
      // Act: ask the preview link for the page, like a browser would.
      const response = await request.get(address);

      // Assert 1: the app's page arrives (inner addresses too: no "not found").
      expect(response.status()).toBe(200);
      expect(await response.text()).toContain('<title>Wedding Invitations</title>');

      // Assert 2: every header from our file is there with our value.
      // (Playwright gives header names in lower case. "toContain" because Cloudflare adds a
      // few of the same headers itself, which may show up joined with ours.)
      const headers = response.headers();
      for (const [name, value] of Object.entries(EXPECTED)) {
        expect(headers[name.toLowerCase()], `header ${name}`).toContain(value);
      }
    });
  }
});
