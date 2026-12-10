// DashboardPage.ts: Page Object for "My events" (/dashboard), the first page after login.

import type { Locator, Page } from '@playwright/test';

export class DashboardPage {
  readonly heading: Locator;
  /** "Logged in as name@example.test". */
  readonly loggedInAs: Locator;
  /** Green notice, e.g. "Your email is confirmed. Welcome!". */
  readonly notice: Locator;
  readonly logOutButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'My events' });
    this.loggedInAs = page.getByTestId('logged-in-as');
    this.notice = page.getByTestId('form-success');
    this.logOutButton = page.getByRole('button', { name: 'Log out' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/dashboard');
  }

  async logOut(): Promise<void> {
    await this.logOutButton.click();
  }
}
