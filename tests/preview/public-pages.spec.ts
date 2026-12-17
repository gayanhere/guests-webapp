// public-pages.spec.ts: PREVIEW check. Do the logged-out pages work on the real cloud setup?
//
// Runs only against a Cloudflare preview link (project "Preview" in playwright.config.ts),
// where the app talks to invite-test and uses the REAL CAPTCHA (Turnstile) keys.
//
// Covers:
//   NFR-05: the real CAPTCHA box appears on log in, sign up and forgot password.
//   NFR-07: these pages load under Cloudflare's real security headers with NO blocked content
//           (checked automatically by the "page" fixture in tests/fixtures/index.ts).
//   NFR-10: each page switches to Sinhala, Tamil and English.
// No login and no form is sent: the real CAPTCHA stops robots (and so our tests) by design.

import { test, expect } from '../fixtures';

// The three public pages that carry the CAPTCHA.
const PAGES = ['/login', '/signup', '/forgot-password'];
// The three app languages.
const LANGUAGES = ['si', 'ta', 'en'] as const;

test.describe('Preview link: public pages with the real CAPTCHA', () => {
  for (const address of PAGES) {
    for (const language of LANGUAGES) {
      test(`NFR-05 ${address} in ${language} shows the real CAPTCHA box, nothing blocked @security`, async ({
        page,
        homePage,
      }) => {
        // Arrange: open the page.
        await page.goto(address);

        // Act: switch the language with the buttons at the top (they're on every page).
        await homePage.chooseLanguage(language);

        // Assert 1: the page is now in that language (the lang attribute screen readers use).
        await expect.poll(() => homePage.pageLanguage()).toBe(language);
        // Assert 2: Cloudflare's script filled the CAPTCHA box (an empty box = script blocked
        // or not loaded). The "page" fixture also fails the test on any blocked content.
        await expect(page.getByTestId('captcha')).not.toBeEmpty();
      });
    }
  }
});
