// GuestListPage.ts: Page Object for the guest list (/guests), F3 Guests.
//
// It knows how to find: the heading, notices, the "Add guest" and "My events" buttons, the
// "Show" filter and the "12 guests" line, the guest cards with their Edit / Delete buttons and
// greeting, the empty-list messages and the "Delete this guest?" dialog.
// And for "Select guests" mode (FR-10-AC2, FR-11-AC1): the bar with "3 selected", "Select all
// shown", "Clear selection" and the three change buttons, each card's "Select" tick box, and the
// pop-ups that ask which event or greeting.
// And for households (FR-09): "Make a household…" in the bar, each household's group (its name,
// "Edit household", its members' cards with the "Main contact" marker), and the delete dialog
// that refuses to delete a main contact.
// And for long lists (drawn as you scroll, NFR-08 / NFR-09): the "Show more guests" button, and
// scrolling down like a person until a number of cards is drawn.
// Tests run in English, so buttons are found by their English names.

import { expect, type Locator, type Page } from '@playwright/test';

/** The details shown on a guest card, by their test ids. */
export type GuestCardDetail =
  | 'guest-phone'
  | 'guest-email'
  | 'guest-events'
  | 'guest-greeting'
  | 'guest-own-greeting'
  | 'guest-main-contact';

/** The three changes of Select mode, and the title of the pop-up each one opens. */
export const BULK_DIALOG_TITLES = {
  invite: 'Invite to an event',
  uninvite: 'Remove from an event',
  greeting: 'Set the greeting',
} as const;
export type BulkAction = keyof typeof BULK_DIALOG_TITLES;

/** The action button inside each pop-up. */
const BULK_CONFIRM_LABELS: Record<BulkAction, string> = {
  invite: 'Invite',
  uninvite: 'Remove',
  greeting: 'Set greeting',
};

export class GuestListPage {
  readonly heading: Locator;
  /** Green notice, e.g. "Guest added.". */
  readonly notice: Locator;
  readonly addGuestLink: Locator;
  /** "Import guests" (paste a list, F4). */
  readonly importGuestsLink: Locator;
  readonly myEventsLink: Locator;
  /** The "Show" drop-down: all guests, or one event's guests (FR-10-AC3). */
  readonly filter: Locator;
  /** "12 guests" or "3 guests invited to <event>". */
  readonly count: Locator;
  /** Every guest card shown. */
  readonly guestCards: Locator;
  /** "Show more guests (N not shown yet)" under a long list (only while some aren't drawn). */
  readonly showMoreButton: Locator;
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
  /** "Select guests" (switches Select mode on) and "Done" (switches it off). */
  readonly selectGuestsButton: Locator;
  readonly doneSelectingButton: Locator;
  /** The Select mode bar, its "3 selected" line and its buttons. */
  readonly selectBar: Locator;
  readonly selectedCount: Locator;
  readonly selectAllShownButton: Locator;
  readonly clearSelectionButton: Locator;
  readonly inviteToEventButton: Locator;
  readonly removeFromEventButton: Locator;
  readonly setGreetingButton: Locator;
  /** Every "Select <name>" tick box shown. */
  readonly selectBoxes: Locator;
  /** "2 selected guests have their own greeting..." in the greeting pop-up. */
  readonly ownGreetingWarning: Locator;
  /** "Make a household…" in the Select mode bar. */
  readonly makeHouseholdButton: Locator;
  /** Every household group shown. */
  readonly householdGroups: Locator;
  /** "This guest can't be deleted yet" (a main contact) and its two buttons. */
  readonly blockedDeleteDialog: Locator;
  readonly blockedEditHouseholdButton: Locator;
  readonly blockedCloseButton: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Guests', exact: true });
    this.notice = page.getByTestId('form-success');
    this.addGuestLink = page.getByRole('link', { name: 'Add guest' });
    this.importGuestsLink = page.getByRole('link', { name: 'Import guests' });
    this.myEventsLink = page.getByRole('link', { name: 'My events' });
    this.filter = page.getByLabel('Show', { exact: true });
    this.count = page.getByTestId('guest-count');
    this.guestCards = page.getByTestId('guest-card');
    this.showMoreButton = page.getByRole('button', { name: /^Show more guests/ });
    this.emptyMessage = page.getByTestId('guests-empty');
    this.emptyForEventMessage = page.getByTestId('guests-empty-for-event');
    this.loading = page.getByText('Loading your guests…');
    this.deleteDialog = page.getByRole('dialog', { name: 'Delete this guest?' });
    this.confirmDeleteButton = this.deleteDialog.getByRole('button', { name: 'Delete guest' });
    this.cancelDeleteButton = this.deleteDialog.getByRole('button', { name: 'Cancel' });
    this.selectGuestsButton = page.getByRole('button', { name: 'Select guests', exact: true });
    this.doneSelectingButton = page.getByRole('button', { name: 'Done', exact: true });
    this.selectBar = page.getByRole('region', { name: 'Selected guests' });
    this.selectedCount = page.getByTestId('selected-count');
    this.selectAllShownButton = this.selectBar.getByRole('button', { name: 'Select all shown' });
    this.clearSelectionButton = this.selectBar.getByRole('button', { name: 'Clear selection' });
    this.inviteToEventButton = this.selectBar.getByRole('button', { name: 'Invite to event…' });
    this.removeFromEventButton = this.selectBar.getByRole('button', {
      name: 'Remove from event…',
    });
    this.setGreetingButton = this.selectBar.getByRole('button', { name: 'Set greeting…' });
    this.selectBoxes = page.getByRole('checkbox', { name: /^Select / });
    this.ownGreetingWarning = page.getByTestId('own-greeting-warning');
    this.makeHouseholdButton = this.selectBar.getByRole('button', { name: 'Make a household…' });
    this.householdGroups = page.getByTestId('household-group');
    this.blockedDeleteDialog = page.getByRole('dialog', {
      name: "This guest can't be deleted yet",
    });
    this.blockedEditHouseholdButton = this.blockedDeleteDialog.getByRole('button', {
      name: 'Edit household',
    });
    this.blockedCloseButton = this.blockedDeleteDialog.getByRole('button', { name: 'Close' });
  }

  /** Open the guest list, optionally already filtered to one event (/guests?event=<id>). */
  async goto(eventId?: string): Promise<void> {
    await this.page.goto(eventId ? `/guests?event=${eventId}` : '/guests');
  }

  /**
   * Scroll down like a person until `count` guest cards are drawn (long lists are drawn as you
   * scroll: 200 more each time the end comes near the screen). Each round brings the last drawn
   * card into view, then checks the number. Checks once a second, like the other long-list
   * tests: checking all the time slows the page down itself (tests/e2e/import-speed.spec.ts).
   */
  async scrollUntilDrawn(count: number): Promise<void> {
    await expect
      .poll(
        async () => {
          await this.guestCards.last().scrollIntoViewIfNeeded();
          return this.guestCards.count();
        },
        { intervals: [1000], timeout: 60_000 },
      )
      .toBe(count);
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

  /** One detail shown on a guest's card: phone, email, events, greeting or "Own greeting". */
  cardDetail(name: string, detail: GuestCardDetail): Locator {
    return this.guestCard(name).getByTestId(detail);
  }

  /** One household's group on the list, found by the household's exact name. */
  householdGroup(name: string): Locator {
    return this.page.getByRole('region', { name, exact: true });
  }

  /** The names on the member cards of one household, in the order shown. */
  memberCardsOf(householdName: string): Locator {
    return this.householdGroup(householdName).getByRole('article');
  }

  /** "Edit household" of one household (screen readers hear "Edit household <name>"). */
  editHouseholdLink(name: string): Locator {
    return this.page.getByRole('link', { name: `Edit household ${name}`, exact: true });
  }

  /** The "Select" tick box of one guest (screen readers hear "Select <name>"). */
  selectBox(name: string): Locator {
    return this.page.getByRole('checkbox', { name: `Select ${name}`, exact: true });
  }

  /** The pop-up of one Select mode change, found by its title. */
  bulkDialog(action: BulkAction): Locator {
    return this.page.getByRole('dialog', { name: BULK_DIALOG_TITLES[action] });
  }

  /** One choice (an event's title, or "You" / "Both of you" / "Whole family") in a pop-up. */
  bulkChoice(action: BulkAction, label: string): Locator {
    return this.bulkDialog(action).getByRole('radio', { name: label, exact: true });
  }

  /** The action button of a pop-up ("Invite", "Remove" or "Set greeting"). */
  bulkConfirmButton(action: BulkAction): Locator {
    return this.bulkDialog(action).getByRole('button', {
      name: BULK_CONFIRM_LABELS[action],
      exact: true,
    });
  }

  /** The bar button that opens a change's pop-up. */
  bulkButton(action: BulkAction): Locator {
    return {
      invite: this.inviteToEventButton,
      uninvite: this.removeFromEventButton,
      greeting: this.setGreetingButton,
    }[action];
  }

  /**
   * Apply one change to the ticked guests, like a user: press the bar button, choose the event
   * or greeting in the pop-up, press its action button, and wait until the pop-up has closed.
   */
  async applyBulkChange(action: BulkAction, choice: string): Promise<void> {
    await this.bulkButton(action).click();
    await this.bulkChoice(action, choice).check();
    await this.bulkConfirmButton(action).click();
    await this.bulkDialog(action).waitFor({ state: 'hidden' });
  }
}
