// LoginPage.ts: Page Object for "Log in" (/login).

import type { Locator, Page } from '@playwright/test';

export class LoginPage {
  readonly heading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  readonly forgotPasswordLink: Locator;
  /** "Continue with Google" (FR-01). */
  readonly googleButton: Locator;
  /** The whole-form error box (e.g. "Email or password is incorrect."). */
  readonly formError: Locator;
  readonly emailError: Locator;
  readonly passwordError: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Log in' });
    this.emailInput = page.getByLabel('Email', { exact: true });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.submitButton = page.getByRole('button', { name: 'Log in' });
    this.forgotPasswordLink = page.getByRole('link', { name: 'Forgot your password?' });
    this.googleButton = page.getByRole('button', { name: 'Continue with Google' });
    this.formError = page.getByTestId('form-error');
    this.emailError = page.getByTestId('login-email-error');
    this.passwordError = page.getByTestId('login-password-error');
  }

  /** Open the login page. */
  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  /**
   * Fill in email and password and press "Log in".
   * The button waits for the CAPTCHA to pass; click() waits for the button to be enabled.
   */
  async logIn(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
