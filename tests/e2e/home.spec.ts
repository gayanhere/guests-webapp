// home.spec.ts: end-to-end tests for the home (landing) page (issues #1 and #2).
//
// Covers:
//   NFR-10: the page works in English, Sinhala and Tamil, remembers the choice,
//           and picks the phone's language automatically.
//   NFR-12: no serious or critical accessibility problems in any language.

import { test, expect } from '../fixtures';
import type { LanguageCode } from '../pages/HomePage';

// Expected app name per language (same as in src/locales/*.json).
const LANGUAGES: { code: LanguageCode; appName: string }[] = [
  { code: 'en', appName: 'Wedding Invitations' },
  { code: 'si', appName: 'මංගල ආරාධනා' },
  { code: 'ta', appName: 'திருமண அழைப்பிதழ்கள்' },
];

test.describe('Home page: languages', () => {
  test('NFR-10 shows English by default for an English browser @smoke @regression', async ({
    homePage,
  }) => {
    // Act: open the page (the browser language is English, set in playwright.config.ts).
    await homePage.goto();

    // Assert: English title, English button selected, page marked as English.
    await expect(homePage.title).toHaveText('Wedding Invitations');
    await expect(homePage.languageButton('en')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => homePage.pageLanguage()).toBe('en');
  });

  for (const language of LANGUAGES) {
    test(`NFR-10 switches the page to ${language.code} @regression`, async ({ homePage }) => {
      // Arrange: open the page.
      await homePage.goto();

      // Act: tap this language's button.
      await homePage.chooseLanguage(language.code);

      // Assert: title in that language, its button selected, page lang attribute updated.
      await expect(homePage.title).toHaveText(language.appName);
      await expect(homePage.languageButton(language.code)).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => homePage.pageLanguage()).toBe(language.code);
    });
  }

  test('NFR-10 remembers the chosen language after reload @regression', async ({ homePage }) => {
    // Arrange: open the page and choose Tamil.
    await homePage.goto();
    await homePage.chooseLanguage('ta');
    await expect(homePage.title).toHaveText('திருமண அழைப்பிதழ்கள்');

    // Act: reload the page.
    await homePage.reload();

    // Assert: still Tamil.
    await expect(homePage.title).toHaveText('திருமண அழைப்பிதழ்கள்');
    await expect(homePage.languageButton('ta')).toHaveAttribute('aria-pressed', 'true');
  });

  test.describe('with a Sinhala (Sri Lanka) browser', () => {
    // For the tests in this block only, pretend the phone's language is Sinhala.
    test.use({ locale: 'si-LK' });

    test('NFR-10 picks Sinhala automatically on the first visit @regression', async ({
      homePage,
    }) => {
      // Act: open the page with no saved choice.
      await homePage.goto();

      // Assert: Sinhala is chosen without tapping anything.
      await expect(homePage.title).toHaveText('මංගල ආරාධනා');
      await expect.poll(() => homePage.pageLanguage()).toBe('si');
    });
  });

  test.describe('with a browser in an unsupported language (French)', () => {
    // Pretend the phone's language is French, which the app doesn't support.
    test.use({ locale: 'fr-FR' });

    test('NFR-10 falls back to English and marks the page as English @regression', async ({
      homePage,
    }) => {
      // Act: open the page.
      await homePage.goto();

      // Assert: English text AND lang="en" (not "fr"), so screen readers use English voices.
      await expect(homePage.title).toHaveText('Wedding Invitations');
      await expect.poll(() => homePage.pageLanguage()).toBe('en');
    });
  });
});

test.describe('Home page: accessibility', () => {
  for (const language of LANGUAGES) {
    test(`NFR-12 has no serious accessibility issues in ${language.code} @a11y`, async ({
      homePage,
      findSeriousA11yIssues,
    }) => {
      // Arrange: open the page in this language.
      await homePage.goto();
      await homePage.chooseLanguage(language.code);
      await expect(homePage.title).toHaveText(language.appName);

      // Act: run the axe scan.
      const seriousIssues = await findSeriousA11yIssues();

      // Assert: none found. (If this fails, the report lists each problem and where it is.)
      expect(seriousIssues).toEqual([]);
    });
  }
});
