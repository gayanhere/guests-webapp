// SignUpPage.ts: Page Object for "Create your account" (/signup) and the "Check your email"
// page that follows it (/check-email).
//
// Tests run in English (playwright.config.ts sets locale en-US), so labels are matched in English.

import type { Locator, Page } from '@playwright/test';

export class SignUpPage {
  readonly heading: Locator;
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly submitButton: Locator;
  /** "Continue with Google" (FR-01-AC2: a first-time Google user gets an account). */
  readonly googleButton: Locator;
  /** Red error text under each field. */
  readonly emailError: Locator;
  readonly passwordError: Locator;
  /** The whole-form error box (e.g. "Too many attempts"). */
  readonly formError: Locator;
  /** On the next page: "We've sent a confirmation link to ...". */
  readonly checkEmailMessage: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Create your account' });
    // exact: true = the label must be exactly this text (not just contain it).
    this.emailInput = page.getByLabel('Email', { exact: true });
    this.passwordInput = page.getByLabel('Password', { exact: true });
    this.submitButton = page.getByRole('button', { name: 'Create account' });
    this.googleButton = page.getByRole('button', { name: 'Continue with Google' });
    this.emailError = page.getByTestId('signup-email-error');
    this.passwordError = page.getByTestId('signup-password-error');
    this.formError = page.getByTestId('form-error');
    this.checkEmailMessage = page.getByTestId('check-email-message');
  }

  /** Open the sign-up page. */
  async goto(): Promise<void> {
    await this.page.goto('/signup');
  }

  /**
   * Fill in the form and press "Create account".
   * The button stays disabled until the CAPTCHA has passed; click() waits for that by itself.
   */
  async signUp(email: string, password: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
