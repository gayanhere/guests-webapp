// DashboardPage.ts: Page Object for "My events" (/dashboard), the first page after login.
//
// It knows how to find: the heading, notices, the "Create event" button, the "Guest list" link,
// the event cards with
// their Edit / Delete buttons, the "Delete this event?" dialog, the Settings link and the Log out
// button.
// Tests run in English, so buttons are found by their English names.

import type { Locator, Page } from '@playwright/test';

export class DashboardPage {
  readonly heading: Locator;
  /** "Logged in as name@example.test". */
  readonly loggedInAs: Locator;
  /** Green notice, e.g. "Event created." or "Your email is confirmed. Welcome!". */
  readonly notice: Locator;
  readonly logOutButton: Locator;
  /** The "Settings" link at the bottom (where the account can be deleted, FR-04). */
  readonly settingsLink: Locator;
  /** The "Create event" button above the list. */
  readonly createEventLink: Locator;
  /** The "Guest list" link next to "Create event" (F3). */
  readonly guestListLink: Locator;
  /** Every event card in the list. */
  readonly eventCards: Locator;
  /** "You have no events yet..." (shown only when the list is empty). */
  readonly emptyMessage: Locator;
  /** The "Delete this event?" pop-up and its two buttons. */
  readonly deleteDialog: Locator;
  readonly confirmDeleteButton: Locator;
  readonly cancelDeleteButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'My events' });
    this.loggedInAs = page.getByTestId('logged-in-as');
    this.notice = page.getByTestId('form-success');
    this.logOutButton = page.getByRole('button', { name: 'Log out' });
    this.settingsLink = page.getByRole('link', { name: 'Settings' });
    this.createEventLink = page.getByRole('link', { name: 'Create event' });
    this.guestListLink = page.getByRole('link', { name: 'Guest list' });
    this.eventCards = page.getByTestId('event-card');
    this.emptyMessage = page.getByTestId('events-empty');
    this.deleteDialog = page.getByRole('dialog', { name: 'Delete this event?' });
    this.confirmDeleteButton = this.deleteDialog.getByRole('button', { name: 'Delete event' });
    this.cancelDeleteButton = this.deleteDialog.getByRole('button', { name: 'Cancel' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/dashboard');
  }

  async logOut(): Promise<void> {
    await this.logOutButton.click();
  }

  /** The card of one event, found by its exact title (the card is named after its title). */
  eventCard(title: string): Locator {
    return this.page.getByRole('article', { name: title, exact: true });
  }

  /** The Edit button of one event (screen readers hear "Edit <title>"). */
  editButton(title: string): Locator {
    return this.page.getByRole('link', { name: `Edit ${title}`, exact: true });
  }

  /** The Delete button of one event (screen readers hear "Delete <title>"). */
  deleteButton(title: string): Locator {
    return this.page.getByRole('button', { name: `Delete ${title}`, exact: true });
  }

  /** One detail shown on a card: its type, couple names, date, time or venue. */
  cardDetail(
    title: string,
    detail: 'event-type' | 'event-couple-names' | 'event-date' | 'event-time' | 'event-venue',
  ): Locator {
    return this.eventCard(title).getByTestId(detail);
  }
}
