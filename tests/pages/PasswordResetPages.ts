// PasswordResetPages.ts: Page Objects for the three screens of "forgot my password":
//   ForgotPasswordPage  (/forgot-password) : type your email, get a link
//   AuthConfirmPage     (/auth/confirm)    : where links in our emails land
//   ResetPasswordPage   (/reset-password)  : choose the new password

import type { Locator, Page } from '@playwright/test';

export class ForgotPasswordPage {
  readonly emailInput: Locator;
  readonly submitButton: Locator;
  /** The green "If an account exists for ..., we've sent a reset link" box. */
  readonly sentMessage: Locator;

  constructor(private readonly page: Page) {
    this.emailInput = page.getByLabel('Email', { exact: true });
    this.submitButton = page.getByRole('button', { name: 'Send reset link' });
    this.sentMessage = page.getByTestId('form-success');
  }

  async goto(): Promise<void> {
    await this.page.goto('/forgot-password');
  }

  /** Ask for a reset link (waits for the CAPTCHA, like the other forms). */
  async requestLink(email: string): Promise<void> {
    await this.emailInput.fill(email);
    await this.submitButton.click();
  }
}

export class AuthConfirmPage {
  /** "This link doesn't work" text (wrong, used or expired link). */
  readonly linkInvalid: Locator;

  constructor(private readonly page: Page) {
    this.linkInvalid = page.getByTestId('link-invalid');
  }

  /** Open a link taken from an email (or a made-up one, for negative tests). */
  async open(link: string): Promise<void> {
    await this.page.goto(link);
  }
}

export class ResetPasswordPage {
  readonly heading: Locator;
  readonly newPasswordInput: Locator;
  readonly confirmPasswordInput: Locator;
  readonly submitButton: Locator;
  readonly confirmPasswordError: Locator;
  /** "This link doesn't work" (the page was opened without a valid reset link). */
  readonly linkInvalid: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Choose a new password' });
    // exact: true matters here: "New password" is also part of "Confirm new password".
    this.newPasswordInput = page.getByLabel('New password', { exact: true });
    this.confirmPasswordInput = page.getByLabel('Confirm new password', { exact: true });
    this.submitButton = page.getByRole('button', { name: 'Save new password' });
    this.confirmPasswordError = page.getByTestId('reset-confirm-password-error');
    this.linkInvalid = page.getByTestId('link-invalid');
  }

  async goto(): Promise<void> {
    await this.page.goto('/reset-password');
  }

  /** Type the new password twice and save. */
  async setNewPassword(password: string, confirmation = password): Promise<void> {
    await this.newPasswordInput.fill(password);
    await this.confirmPasswordInput.fill(confirmation);
    await this.submitButton.click();
  }
}
