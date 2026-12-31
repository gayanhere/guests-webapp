// ImportGuestsPage.ts: Page Object for "Import guests" (/guests/import): F4a paste a list and
// F4b upload a CSV / Excel file.
//
// It knows how to find: the "How do you want to add guests?" choice; the paste box, "Show
// preview" and its message; the file box, its message and "Download a sample CSV"; "Match your
// columns" with its boxes (Name, Phone number, Email, Household, Events), the first guest's
// example under each and "The first row has column names"; then on the preview: the
// "Check your guests" heading, the counts line, "Invite everyone imported to" and the greeting
// choice, each row (by its number) with its tick box, Edit / Done, Name and Phone boxes, problems,
// "Same number as row N", a file row's details and unknown-event note, and the Skip / Merge / Keep
// both choice; and Import, the back buttons and the message above Import.
// Tests run in English, so buttons are found by their English names.

import type { Locator, Page } from '@playwright/test';

/** The ways to start an import, by their English labels on "How do you want to add guests?". */
const METHOD_LABELS = {
  paste: 'Paste a list',
  file: 'Upload a file (CSV, Excel or contacts .vcf)',
  contacts: 'Pick from your phone’s contacts',
} as const;

/** The app's fields a file column can be matched to, by their English box labels. */
export type ColumnField = 'Name (required)' | 'Phone number' | 'Email' | 'Household' | 'Events';

/** Each box label's field key, as used in the box's test ids (import-column-<key>-example). */
const FIELD_KEYS: Record<ColumnField, string> = {
  'Name (required)': 'name',
  'Phone number': 'phone',
  Email: 'email',
  Household: 'household',
  Events: 'events',
};

/** A file to "choose" in the file box: a name and its content (made up in the test). */
export interface TestFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

export class ImportGuestsPage {
  readonly heading: Locator;
  /** "How do you want to add guests?": paste, file, or (Android Chrome only) phone's contacts. */
  readonly methodGroup: Locator;
  /** The "Pick from your phone's contacts" choice (only where the phone has a contact picker). */
  readonly contactsMethod: Locator;
  /** Phone's contacts stage: "Pick from contacts" and its message. */
  readonly pickContactsButton: Locator;
  readonly contactsError: Locator;
  /** The back buttons on the preview of a contacts file and of picked contacts. */
  readonly backToFileButton: Locator;
  readonly backToPickerButton: Locator;
  /** File stage 1: the file box, its message and the sample download. */
  readonly fileInput: Locator;
  readonly fileError: Locator;
  readonly sampleButton: Locator;
  /** File stage 2: "Match your columns". */
  readonly columnsForm: Locator;
  readonly columnsHeading: Locator;
  readonly fileSummary: Locator;
  readonly hasHeaderBox: Locator;
  readonly filePreviewButton: Locator;
  readonly chooseAnotherButton: Locator;
  /** The back button on the preview of a file. */
  readonly backToColumnsButton: Locator;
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
    this.methodGroup = page.getByRole('group', { name: 'How do you want to add guests?' });
    this.contactsMethod = this.methodGroup.getByRole('radio', { name: METHOD_LABELS.contacts });
    this.pickContactsButton = page.getByRole('button', { name: 'Pick from contacts' });
    this.contactsError = page.getByTestId('import-contacts-error');
    this.backToFileButton = page.getByRole('button', { name: 'Choose another file' });
    this.backToPickerButton = page.getByRole('button', { name: 'Pick other contacts' });
    this.fileInput = page.getByLabel('Choose a CSV, Excel or contacts (.vcf) file');
    this.fileError = page.getByTestId('import-file-error');
    this.sampleButton = page.getByRole('button', { name: 'Download a sample CSV' });
    this.columnsForm = page.getByTestId('import-columns');
    this.columnsHeading = page.getByRole('heading', { name: 'Match your columns' });
    this.fileSummary = page.getByTestId('import-file-summary');
    this.hasHeaderBox = page.getByRole('checkbox', { name: 'The first row has column names' });
    this.filePreviewButton = page.getByTestId('import-file-preview');
    this.chooseAnotherButton = page.getByRole('button', { name: 'Choose another file' });
    this.backToColumnsButton = page.getByRole('button', { name: 'Change the column choices' });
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

  /** Choose how to start: 'paste', 'file' or 'contacts'. */
  async chooseMethod(method: keyof typeof METHOD_LABELS): Promise<void> {
    await this.methodGroup.getByRole('radio', { name: METHOD_LABELS[method] }).check();
  }

  /** Choose "Upload a file", then choose the file in the file box. */
  async uploadFile(file: TestFile | string): Promise<void> {
    await this.chooseMethod('file');
    await this.fileInput.setInputFiles(file);
  }

  /** A contact row's "Which number?" choice. */
  phoneChoice(rowNumber: number): Locator {
    return this.page.getByTestId(`import-row-${rowNumber}-phone-choice`);
  }

  /** A box on "Match your columns", by its field ("Phone number"). */
  columnBox(field: ColumnField): Locator {
    return this.columnsForm.getByLabel(field, { exact: true });
  }

  /** The text under a column box: "First guest: Amal Silva" or "Not imported.". */
  columnExample(field: ColumnField): Locator {
    return this.page.getByTestId(`import-column-${FIELD_KEYS[field]}-example`);
  }

  /** A row's details from a file: "Email: ... · Household: ... · Events: ...". */
  details(rowNumber: number): Locator {
    return this.page.getByTestId(`import-row-${rowNumber}-details`);
  }

  /** A row's "Not one of your events, so ignored: ..." note. */
  unknownEventsNote(rowNumber: number): Locator {
    return this.page.getByTestId(`import-row-${rowNumber}-unknown-events`);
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

  /**
   * Correct a row: open Edit if needed, change the name, phone and (file rows) email or
   * household, then press Done.
   */
  async editRow(
    rowNumber: number,
    changes: { name?: string; phone?: string; email?: string; household?: string },
  ): Promise<void> {
    const row = this.row(rowNumber);
    const editButton = row.getByRole('button', { name: `Edit row ${rowNumber}` });
    if (await editButton.isVisible()) await editButton.click();
    if (changes.name !== undefined) {
      await row.getByLabel('Name', { exact: true }).fill(changes.name);
    }
    if (changes.phone !== undefined) {
      await row.getByLabel('Phone number', { exact: true }).fill(changes.phone);
    }
    if (changes.email !== undefined) {
      await row.getByLabel('Email', { exact: true }).fill(changes.email);
    }
    if (changes.household !== undefined) {
      await row.getByLabel('Household', { exact: true }).fill(changes.household);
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
