// GuestFormPage.ts: Page Object for "Add a guest" (/guests/new) and "Edit guest"
// (/guests/<id>/edit). Both pages use the same form, so one class serves both.
//
// Boxes are found by their visible English label (getByLabel), the way a user finds them; the
// "Invited to" tick boxes by the event's title; the greeting by its English choice ("You",
// "Both of you", "Whole family"); the household by its name in the "Household" list. Error
// messages are found by test id:
// "<box id>-error", e.g. "guest-phone-error".
//
// F3c (FR-12) adds: the "similar name" hint under the name box, the "This phone number is already
// on your list" pop-up of "Add a guest" (with its four choices), the "Another guest has this phone
// number" pop-up of "Edit guest", and the "Merge guest details" screen.

import type { Locator, Page } from '@playwright/test';

/** The greeting choices as the form shows them in English (FR-11). */
export type GreetingLabel = 'You' | 'Both of you' | 'Whole family';

/** The four answers of the duplicate pop-up on "Add a guest" (FR-12-AC2), as shown in English. */
export const DUPLICATE_CHOICE_LABELS = {
  keepExisting: 'Keep the guest on your list, and don’t add this one',
  replace: 'Replace their details with the new ones',
  merge: 'Merge: choose which details to keep',
  keepBoth: 'Keep both (for example, family members who share a phone)',
} as const;
export type DuplicateChoiceName = keyof typeof DUPLICATE_CHOICE_LABELS;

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
  /** "Similar name already on your list: ..." under the name box (empty when none, FR-12-AC3). */
  readonly similarNames: Locator;
  /** "This phone number is already on your list" ("Add a guest", FR-12-AC1, AC2). */
  readonly duplicateDialog: Locator;
  readonly duplicateContinueButton: Locator;
  readonly duplicateGoBackButton: Locator;
  /** "Please choose one." inside the duplicate pop-up. */
  readonly duplicateChoiceError: Locator;
  /** "Another guest has this phone number" ("Edit guest"). */
  readonly editDuplicateDialog: Locator;
  readonly keepBothButton: Locator;
  readonly editDuplicateGoBackButton: Locator;
  /** The "Merge guest details" screen and its buttons. */
  readonly mergeHeading: Locator;
  readonly mergeSaveButton: Locator;
  readonly mergeBackButton: Locator;
  /** "Both have the same details..." on the merge screen. */
  readonly mergeSameNote: Locator;
  /** "... stays in ..., because they are its main contact." on the merge screen. */
  readonly mergeMainContactNote: Locator;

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
    this.similarNames = page.getByTestId('guest-similar-names');
    this.duplicateDialog = page.getByRole('dialog', {
      name: 'This phone number is already on your list',
    });
    this.duplicateContinueButton = this.duplicateDialog.getByRole('button', { name: 'Continue' });
    this.duplicateGoBackButton = this.duplicateDialog.getByRole('button', { name: 'Go back' });
    this.duplicateChoiceError = page.getByTestId('duplicate-choice-error');
    this.editDuplicateDialog = page.getByRole('dialog', {
      name: 'Another guest has this phone number',
    });
    this.keepBothButton = this.editDuplicateDialog.getByRole('button', { name: 'Keep both' });
    this.editDuplicateGoBackButton = this.editDuplicateDialog.getByRole('button', {
      name: 'Go back',
    });
    this.mergeHeading = page.getByRole('heading', { name: 'Merge guest details' });
    this.mergeSaveButton = page.getByRole('button', { name: 'Save merged details' });
    this.mergeBackButton = page.getByRole('button', { name: 'Back', exact: true });
    this.mergeSameNote = page.getByTestId('merge-same');
    this.mergeMainContactNote = page.getByTestId('merge-main-contact');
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

  /** One of the four answers in the duplicate pop-up of "Add a guest". */
  duplicateChoice(choice: DuplicateChoiceName): Locator {
    return this.duplicateDialog.getByRole('radio', {
      name: DUPLICATE_CHOICE_LABELS[choice],
      exact: true,
    });
  }

  /** "Which guest?" in the duplicate pop-up (several guests have the number): one guest's name. */
  duplicateTarget(name: string): Locator {
    return this.duplicateDialog
      .getByRole('group', { name: 'Which guest?' })
      .getByRole('radio', { name, exact: true });
  }

  /** Choose an answer in the duplicate pop-up and press "Continue". */
  async answerDuplicate(choice: DuplicateChoiceName): Promise<void> {
    await this.duplicateChoice(choice).check();
    await this.duplicateContinueButton.click();
  }

  /** "Open <name>" in the "Another guest has this phone number" pop-up. */
  openOtherGuestLink(name: string): Locator {
    return this.editDuplicateDialog.getByRole('link', { name: `Open ${name}`, exact: true });
  }

  /**
   * One detail on the merge screen (its group, e.g. "Name", "Email", "Invited to", "Household",
   * "Greeting").
   */
  mergeGroup(detail: string): Locator {
    return this.page.getByTestId('merge-guest').getByRole('group', { name: detail, exact: true });
  }

  /** One choice of one detail on the merge screen, by its English words, e.g. "New: Nimal P". */
  mergeChoice(detail: string, label: string): Locator {
    return this.mergeGroup(detail).getByRole('radio', { name: label, exact: true });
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
