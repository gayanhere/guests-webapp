// HomePage.ts: Page Object for the home (landing) page at "/", for visitors who are not logged in.
//
// Page Object Model (same idea as in Selenium/Java): each screen gets one class that
// knows HOW to find things on that screen. Tests only say WHAT to do
// ("choose Sinhala"), so if the screen changes, only this class needs updating.

import type { Locator, Page } from '@playwright/test';

// The language codes the app supports.
export type LanguageCode = 'si' | 'ta' | 'en';

export class HomePage {
  // The main heading (the app name).
  readonly title: Locator;
  // The one-line introduction under the title.
  readonly intro: Locator;
  // The group of language buttons, found by its role.
  readonly languageSwitch: Locator;
  // The two buttons on the page: "Create an account" and "Log in".
  readonly signUpLink: Locator;
  readonly logInLink: Locator;

  constructor(private readonly page: Page) {
    // Locators use test ids and roles only (no CSS or XPath), per project rules.
    this.title = page.getByTestId('app-title');
    this.intro = page.getByTestId('home-intro');
    this.languageSwitch = page.getByRole('group');
    // Found by role "link" plus their visible English text (tests run in English by default).
    this.signUpLink = page.getByRole('main').getByRole('link', { name: 'Create an account' });
    this.logInLink = page.getByRole('main').getByRole('link', { name: 'Log in' });
  }

  /** Open the home page. */
  async goto(): Promise<void> {
    await this.page.goto('/');
  }

  /** The button for one language, e.g. the "සිංහල" button for 'si'. */
  languageButton(code: LanguageCode): Locator {
    return this.page.getByTestId(`language-${code}`);
  }

  /** Tap a language button. */
  async chooseLanguage(code: LanguageCode): Promise<void> {
    await this.languageButton(code).click();
  }

  /** Reload the page (to check the chosen language is remembered). */
  async reload(): Promise<void> {
    await this.page.reload();
  }

  /** The page's lang attribute ("si", "ta" or "en"), used by screen readers. */
  async pageLanguage(): Promise<string> {
    return this.page.evaluate(() => document.documentElement.lang);
  }
}
