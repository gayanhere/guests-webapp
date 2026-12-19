// DeleteAccountPages.ts: Page Objects for deleting an account (FR-04):
//   - SettingsPage:       /settings, with the "Delete my account" section,
//   - AccountDeletedPage: /account-deleted, "Your account has been deleted".
// Tests run in English, so elements are found by their English names.

import type { Locator, Page } from '@playwright/test';

export class SettingsPage {
  readonly heading: Locator;
  /** The whole "Delete my account" section. */
  readonly deleteSection: Locator;
  /** "Account: name@example.test", which account is about to be deleted. */
  readonly accountEmail: Locator;
  /**
   * The box where the user types DELETE: the only text box in the section. Found by its role,
   * not its label, so it also works when the page is in Sinhala or Tamil.
   * (That the box HAS the English label is checked by the "label" test in delete-account.spec.ts.)
   */
  readonly confirmBox: Locator;
  /** The red button (named "Delete my account", or "Deleting…" while it works). */
  readonly deleteButton: Locator;
  /** The red error box ("We couldn't delete your account..."). */
  readonly error: Locator;
  readonly backToEventsLink: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Settings', level: 1 });
    this.deleteSection = page.getByTestId('delete-account-section');
    this.accountEmail = page.getByTestId('delete-account-email');
    this.confirmBox = this.deleteSection.getByRole('textbox');
    this.deleteButton = this.deleteSection.getByRole('button');
    this.error = page.getByTestId('form-error');
    this.backToEventsLink = page.getByRole('link', { name: 'Back to my events' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/settings');
  }

  /** Type a word in the confirmation box (replacing what was there). */
  async typeConfirmation(word: string): Promise<void> {
    await this.confirmBox.fill(word);
  }

  /** Type DELETE and press the red button. */
  async deleteAccount(): Promise<void> {
    await this.typeConfirmation('DELETE');
    await this.deleteButton.click();
  }
}

export class AccountDeletedPage {
  readonly heading: Locator;
  readonly homeLink: Locator;

  constructor(page: Page) {
    this.heading = page.getByRole('heading', { name: 'Your account has been deleted' });
    this.homeLink = page.getByRole('link', { name: 'Go to the home page' });
  }
}
