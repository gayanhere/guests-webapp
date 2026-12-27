// HouseholdFormPage.ts: Page Object for "Make a household" (/households/new) and "Edit household"
// (/households/<id>/edit), FR-09. Both pages use the same form, so one class serves both.
//
// Boxes are found by their visible English label, the member tick boxes and main contact choices
// by the guest's name. Error messages by test id: "<field id>-error", e.g.
// "household-main-contact-error".

import type { Locator, Page } from '@playwright/test';

export class HouseholdFormPage {
  readonly newHeading: Locator;
  readonly editHeading: Locator;
  readonly nameInput: Locator;
  /** The "Members" tick boxes and the "Main contact" choices. */
  readonly membersGroup: Locator;
  readonly mainContactGroup: Locator;
  /** "Make household" (new) and "Save changes" (edit). */
  readonly createButton: Locator;
  readonly saveButton: Locator;
  readonly cancelLink: Locator;
  /** The whole-form error, e.g. "We couldn't save the household...". */
  readonly formError: Locator;
  /** "Household not found" (wrong id, or another user's household). */
  readonly notFound: Locator;
  /** "To make a household, go to the guest list..." (no ticked guests came along). */
  readonly chooseGuestsFirst: Locator;
  /** "Delete household…" and its "Delete this household?" pop-up. */
  readonly deleteHouseholdButton: Locator;
  readonly deleteDialog: Locator;
  readonly confirmDeleteButton: Locator;

  constructor(private readonly page: Page) {
    this.newHeading = page.getByRole('heading', { name: 'Make a household' });
    this.editHeading = page.getByRole('heading', { name: 'Edit household' });
    this.nameInput = page.getByLabel('Household name', { exact: true });
    this.membersGroup = page.getByRole('group', { name: 'Members' });
    this.mainContactGroup = page.getByRole('group', { name: 'Main contact' });
    this.createButton = page.getByRole('button', { name: 'Make household', exact: true });
    this.saveButton = page.getByRole('button', { name: 'Save changes', exact: true });
    this.cancelLink = page.getByRole('link', { name: 'Cancel' });
    this.formError = page.getByTestId('form-error');
    this.notFound = page.getByTestId('household-not-found');
    this.chooseGuestsFirst = page.getByTestId('household-no-members');
    this.deleteHouseholdButton = page.getByRole('button', { name: 'Delete household…' });
    this.deleteDialog = page.getByRole('dialog', { name: 'Delete this household?' });
    this.confirmDeleteButton = this.deleteDialog.getByRole('button', {
      name: 'Delete household',
      exact: true,
    });
  }

  /** Open "Make a household" by its address (no guests ticked: shows how to choose them). */
  async gotoNew(): Promise<void> {
    await this.page.goto('/households/new');
  }

  /** Open "Edit household" for a household id (also used to try other users' ids). */
  async gotoEdit(householdId: string): Promise<void> {
    await this.page.goto(`/households/${householdId}/edit`);
  }

  /**
   * The "Members" tick box of one guest. Found by the guest's name, which starts the label (a
   * guest moving from another household has "(moves from ...)" after it).
   */
  memberBox(name: string): Locator {
    return this.membersGroup.getByRole('checkbox', { name });
  }

  /** The "Main contact" choice of one ticked guest, by their exact name. */
  mainContactChoice(name: string): Locator {
    return this.mainContactGroup.getByRole('radio', { name, exact: true });
  }

  /** The error message under one field: household-name, household-members, household-main-contact. */
  errorFor(fieldId: string): Locator {
    return this.page.getByTestId(`${fieldId}-error`);
  }
}
