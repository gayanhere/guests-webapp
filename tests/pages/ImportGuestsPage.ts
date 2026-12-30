// ImportGuestsPage.ts: Page Object for "Import guests" (/guests/import), F4a paste a list.
//
// It knows how to find: the paste box, "Show preview" and its message; then on the preview: the
// "Check your guests" heading, the counts line, "Invite everyone imported to" and the greeting
// choice, each row (by its number) with its tick box, Edit / Done, Name and Phone boxes, problems,
// "Same number as row N" and the Skip / Merge / Keep both choice; and Import, "Change the pasted
// list" and the message above Import.
// Tests run in English, so buttons are found by their English names.

import type { Locator, Page } from '@playwright/test';

export class ImportGuestsPage {
  readonly heading: Locator;
  /** Stage 1: the paste box, its button and its message ("Paste at least one guest."). */
  readonly pasteBox: Locator;
  readonly showPreviewButton: Locator;
  readonly pasteError: Locator;
  /** Stage 2: the preview. */
  readonly preview: Locator;
  readonly previewHeading: Locator;
  /** "5 rows. To add: 3. To merge: 1. To skip: 1. Need fixing: 0." */
  readonly counts: Locator;
  /** "Invite everyone imported to (optional)" and the greeting for the new guests. */
  readonly eventsGroup: Locator;
  readonly greetingGroup: Locator;
  /** Every row of the preview. */
  readonly rows: Locator;
  readonly importButton: Locator;
  readonly backButton: Locator;
  readonly cancelLink: Locator;
  /** The red message above Import ("2 rows need fixing...", "Nothing to import..."). */
  readonly message: Locator;

  constructor(private readonly page: Page) {
    this.heading = page.getByRole('heading', { name: 'Import guests', level: 1 });
    this.pasteBox = page.getByLabel('Paste your list');
    this.showPreviewButton = page.getByRole('button', { name: 'Show preview' });
    this.pasteError = page.getByTestId('import-paste-error');
    this.preview = page.getByTestId('import-preview');
    this.previewHeading = page.getByRole('heading', { name: 'Check your guests' });
    this.counts = page.getByTestId('import-counts');
    this.eventsGroup = page.getByRole('group', { name: 'Invite everyone imported to (optional)' });
    this.greetingGroup = page.getByRole('group', { name: 'Greeting for the new guests' });
    this.rows = this.preview.getByRole('listitem');
    this.importButton = page.getByTestId('import-submit');
    this.backButton = page.getByRole('button', { name: 'Change the pasted list' });
    this.cancelLink = page.getByRole('link', { name: 'Cancel' });
    this.message = page.getByTestId('form-error');
  }

  /** Open the import page directly. */
  async goto(): Promise<void> {
    await this.page.goto('/guests/import');
  }

  /** Paste a list (one guest per line) and press "Show preview". */
  async pasteAndPreview(lines: readonly string[]): Promise<void> {
    await this.pasteBox.fill(lines.join('\n'));
    await this.showPreviewButton.click();
  }

  /** One row of the preview, by its number (1 = the first non-empty line). */
  row(rowNumber: number): Locator {
    return this.page.getByTestId(`import-row-${rowNumber}`);
  }

  /** A row's tick box ("Row 3 Amal Silva 077 123 4567"). */
  tickBox(rowNumber: number): Locator {
    return this.row(rowNumber).getByRole('checkbox');
  }

  /** A row's problems, in red ("Add a name, or untick this row."). */
  problems(rowNumber: number): Locator {
    return this.page.getByTestId(`import-row-${rowNumber}-problems`);
  }

  /** "Same number as row N..." on a row. */
  sameAsNote(rowNumber: number): Locator {
    return this.page.getByTestId(`import-row-${rowNumber}-same-as`);
  }

  /** A row's "Already on your list: ... What should happen to this row?" choice. */
  choiceGroup(rowNumber: number): Locator {
    return this.page.getByTestId(`import-row-${rowNumber}-action`);
  }

  /**
   * Choose what happens to a row whose number is on the list.
   * choice: 'Skip', 'Keep both', or the name of the guest to merge into.
   */
  async chooseForRow(rowNumber: number, choice: string): Promise<void> {
    const group = this.choiceGroup(rowNumber);
    const label =
      choice === 'Skip'
        ? /^Skip:/
        : choice === 'Keep both'
          ? /^Keep both:/
          : new RegExp(`^Merge into ${choice}:`);
    await group.getByRole('radio', { name: label }).check();
  }

  /** Correct a row: open Edit if needed, change the name and/or phone, then press Done. */
  async editRow(rowNumber: number, changes: { name?: string; phone?: string }): Promise<void> {
    const row = this.row(rowNumber);
    const editButton = row.getByRole('button', { name: `Edit row ${rowNumber}` });
    if (await editButton.isVisible()) await editButton.click();
    if (changes.name !== undefined) {
      await row.getByLabel('Name', { exact: true }).fill(changes.name);
    }
    if (changes.phone !== undefined) {
      await row.getByLabel('Phone number', { exact: true }).fill(changes.phone);
    }
    await row.getByRole('button', { name: 'Done' }).click();
  }

  /** Tick one of the events in "Invite everyone imported to". */
  async inviteAllTo(eventTitle: string): Promise<void> {
    await this.eventsGroup.getByRole('checkbox', { name: eventTitle }).check();
  }

  /** Choose the greeting for the new guests ("You", "Both of you" or "Whole family"). */
  async chooseGreeting(label: string): Promise<void> {
    await this.greetingGroup.getByRole('radio', { name: label, exact: true }).check();
  }
}
