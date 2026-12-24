// GuestListPage.ts: Page Object for the guest list (/guests), F3 Guests.
//
// It knows how to find: the heading, notices, the "Add guest" and "My events" buttons, the
// "Show" filter and the "12 guests" line, the guest cards with their Edit / Delete buttons, the
// empty-list messages and the "Delete this guest?" dialog.
// Tests run in English, so buttons are found by their English names.

import type { Locator, Page } from '@playwright/test';

/** The details shown on a guest card, by their test ids. */
export type GuestCardDetail = 'guest-phone' | 'guest-email' | 'guest-events';

export class GuestListPage {
  readonly heading: Locator;
  /** Green notice, e.g. "Guest added.". */
  readonly notice: Locator;
  readonly addGuestLink: Locator;
  readonly myEventsLink: Locator;
  /** The "Show" drop-down: all guests, or one event's guests (FR-10-AC3). */
  readonly filter: Locator;
  /** "12 guests" or "3 guests invited to <event>". */
  readonly count: Locator;
  /** Every guest card shown. */
  readonly guestCards: Locator;
  /** "You have no guests yet..." (no guests at all). */
  readonly emptyMessage: Locator;
  /** "No guests are invited to this event yet." (filter shows nobody). */
  readonly emptyForEventMessage: Locator;
  /** "Loading your guests…". */
  readonly loading: Locator;
  /** The "Delete this guest?" pop-up and its two buttons. */
  readonly deleteDialog: Locator;
  readonly confirmDeleteButton: Locator;
  readonly cancelDeleteButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Guests', exact: true });
    this.notice = page.getByTestId('form-success');
    this.addGuestLink = page.getByRole('link', { name: 'Add guest' });
    this.myEventsLink = page.getByRole('link', { name: 'My events' });
    this.filter = page.getByLabel('Show', { exact: true });
    this.count = page.getByTestId('guest-count');
    this.guestCards = page.getByTestId('guest-card');
    this.emptyMessage = page.getByTestId('guests-empty');
    this.emptyForEventMessage = page.getByTestId('guests-empty-for-event');
    this.loading = page.getByText('Loading your guests…');
    this.deleteDialog = page.getByRole('dialog', { name: 'Delete this guest?' });
    this.confirmDeleteButton = this.deleteDialog.getByRole('button', { name: 'Delete guest' });
    this.cancelDeleteButton = this.deleteDialog.getByRole('button', { name: 'Cancel' });
  }

  /** Open the guest list, optionally already filtered to one event (/guests?event=<id>). */
  async goto(eventId?: string): Promise<void> {
    await this.page.goto(eventId ? `/guests?event=${eventId}` : '/guests');
  }

  /** The card of one guest, found by their exact name (the card is named after the guest). */
  guestCard(name: string): Locator {
    return this.page.getByRole('article', { name, exact: true });
  }

  /** The Edit button of one guest (screen readers hear "Edit <name>"). */
  editButton(name: string): Locator {
    return this.page.getByRole('link', { name: `Edit ${name}`, exact: true });
  }

  /** The Delete button of one guest (screen readers hear "Delete <name>"). */
  deleteButton(name: string): Locator {
    return this.page.getByRole('button', { name: `Delete ${name}`, exact: true });
  }

  /** One detail shown on a guest's card: phone, email, or the events they are invited to. */
  cardDetail(name: string, detail: GuestCardDetail): Locator {
    return this.guestCard(name).getByTestId(detail);
  }
}
