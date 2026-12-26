// GuestFormPage.ts: Page Object for "Add a guest" (/guests/new) and "Edit guest"
// (/guests/<id>/edit). Both pages use the same form, so one class serves both.
//
// Boxes are found by their visible English label (getByLabel), the way a user finds them; the
// "Invited to" tick boxes by the event's title; the greeting by its English choice ("You",
// "Both of you", "Whole family"); the household by its name in the "Household" list. Error
// messages are found by test id:
// "<box id>-error", e.g. "guest-phone-error".

import type { Locator, Page } from '@playwright/test';

/** The greeting choices as the form shows them in English (FR-11). */
export type GreetingLabel = 'You' | 'Both of you' | 'Whole family';

/** Values a test may type into the form. Anything left out is not touched. */
export interface GuestFormData {
  name?: string;
  phone?: string;
  email?: string;
  /** Titles of the events to TICK. */
  tick?: string[];
  /** Titles of the events to UNTICK. */
  untick?: string[];
  /** The greeting to choose (this makes it the guest's own greeting). */
  greeting?: GreetingLabel;
  /** The household to choose, by its name ('No household' to leave one). */
  household?: string;
}

export class GuestFormPage {
  readonly addHeading: Locator;
  readonly editHeading: Locator;
  readonly nameInput: Locator;
  readonly phoneInput: Locator;
  readonly emailInput: Locator;
  /** "You have no events yet..." (shown instead of the tick boxes). */
  readonly noEventsNote: Locator;
  readonly addButton: Locator;
  readonly saveButton: Locator;
  readonly cancelLink: Locator;
  /** "Guest not found" (wrong id, or another user's guest). */
  readonly notFound: Locator;
  /** The whole-form error, e.g. "We couldn't save the guest...". */
  readonly formError: Locator;
  /** The "Greeting" group of three choices. */
  readonly greetingGroup: Locator;
  /** "This is this guest's own greeting..." and its "Use the automatic greeting" button. */
  readonly ownGreetingNote: Locator;
  readonly useAutomaticGreetingButton: Locator;
  /** The "Household (optional)" list (FR-09). */
  readonly householdSelect: Locator;
  /** A main contact's household, shown as text with "Edit household" (FR-09-AC4). */
  readonly householdLocked: Locator;
  /** "You have no households yet..." (shown instead of the list). */
  readonly noHouseholdsNote: Locator;

  constructor(private readonly page: Page) {
    this.addHeading = page.getByRole('heading', { name: 'Add a guest' });
    this.editHeading = page.getByRole('heading', { name: 'Edit guest' });
    this.nameInput = page.getByLabel('Name', { exact: true });
    this.phoneInput = page.getByLabel('Phone number (optional)', { exact: true });
    this.emailInput = page.getByLabel('Email (optional)', { exact: true });
    this.noEventsNote = page.getByTestId('guest-no-events');
    this.addButton = page.getByRole('button', { name: 'Add guest' });
    this.saveButton = page.getByRole('button', { name: 'Save changes' });
    this.cancelLink = page.getByRole('link', { name: 'Cancel' });
    this.notFound = page.getByTestId('guest-not-found');
    this.formError = page.getByTestId('form-error');
    this.greetingGroup = page.getByRole('group', { name: 'Greeting' });
    this.ownGreetingNote = page.getByTestId('guest-own-greeting-note');
    this.useAutomaticGreetingButton = page.getByRole('button', {
      name: 'Use the automatic greeting',
    });
    this.householdSelect = page.getByLabel('Household (optional)', { exact: true });
    this.householdLocked = page.getByTestId('guest-household-locked');
    this.noHouseholdsNote = page.getByTestId('guest-no-households');
  }

  /** Open "Add a guest". */
  async gotoAdd(): Promise<void> {
    await this.page.goto('/guests/new');
  }

  /** Open "Edit guest" for a guest id (also used to try other users' ids). */
  async gotoEdit(guestId: string): Promise<void> {
    await this.page.goto(`/guests/${guestId}/edit`);
  }

  /** The "Invited to" tick box of one event, found by the event's exact title. */
  eventBox(title: string): Locator {
    return this.page.getByRole('checkbox', { name: title, exact: true });
  }

  /** One greeting choice ("You", "Both of you" or "Whole family"). */
  greetingChoice(label: GreetingLabel): Locator {
    return this.greetingGroup.getByRole('radio', { name: label, exact: true });
  }

  /** The error message under one box. Box ids: guest-name, guest-phone, guest-email. */
  errorFor(boxId: string): Locator {
    return this.page.getByTestId(`${boxId}-error`);
  }

  /** Type the given values into the form (fields not given are left as they are). */
  async fillForm(data: GuestFormData): Promise<void> {
    if (data.name !== undefined) await this.nameInput.fill(data.name);
    if (data.phone !== undefined) await this.phoneInput.fill(data.phone);
    if (data.email !== undefined) await this.emailInput.fill(data.email);
    for (const title of data.tick ?? []) await this.eventBox(title).check();
    for (const title of data.untick ?? []) await this.eventBox(title).uncheck();
    if (data.household !== undefined) {
      await this.householdSelect.selectOption({ label: data.household });
    }
    if (data.greeting !== undefined) await this.greetingChoice(data.greeting).check();
  }
}
