// EventFormPage.ts: Page Object for "Create an event" (/events/new) and "Edit event"
// (/events/<id>/edit). Both pages use the same form, so one class serves both.
//
// Boxes are found by their visible English label (getByLabel), the way a user finds them.
// Error messages are found by test id: "<box id>-error", e.g. "event-title-error".

import type { Locator, Page } from '@playwright/test';

/** Values a test may type into the form. Anything left out is not touched. */
export interface EventFormData {
  type?: 'Wedding' | 'Homecoming';
  title?: string;
  coupleNames?: string;
  /** YYYY-MM-DD, e.g. "2027-01-15" (how Playwright fills date boxes on every browser). */
  date?: string;
  /** HH:MM, 24-hour, e.g. "16:30". */
  startTime?: string;
  venueName?: string;
  venueAddress?: string;
  mapUrl?: string;
  /** YYYY-MM-DD. */
  rsvpDeadline?: string;
  /** Language code of the invitation wording. */
  language?: 'si' | 'ta' | 'en';
}

export class EventFormPage {
  readonly createHeading: Locator;
  readonly editHeading: Locator;
  readonly titleInput: Locator;
  readonly coupleNamesInput: Locator;
  readonly dateInput: Locator;
  readonly startTimeInput: Locator;
  readonly venueNameInput: Locator;
  readonly venueAddressInput: Locator;
  readonly mapUrlInput: Locator;
  readonly rsvpDeadlineInput: Locator;
  readonly languageSelect: Locator;
  readonly createButton: Locator;
  readonly saveButton: Locator;
  readonly cancelLink: Locator;
  /** "Event not found" (wrong id, or another user's event). */
  readonly notFound: Locator;
  /** The whole-form error, e.g. "We couldn't save the event...". */
  readonly formError: Locator;

  constructor(private readonly page: Page) {
    this.createHeading = page.getByRole('heading', { name: 'Create an event' });
    this.editHeading = page.getByRole('heading', { name: 'Edit event' });
    this.titleInput = page.getByLabel('Event title', { exact: true });
    this.coupleNamesInput = page.getByLabel("Couple's names (optional)", { exact: true });
    this.dateInput = page.getByLabel('Date', { exact: true });
    this.startTimeInput = page.getByLabel('Start time (optional)', { exact: true });
    this.venueNameInput = page.getByLabel('Venue name', { exact: true });
    this.venueAddressInput = page.getByLabel('Venue address (optional)', { exact: true });
    this.mapUrlInput = page.getByLabel('Map link (optional)', { exact: true });
    this.rsvpDeadlineInput = page.getByLabel('Last day to reply (optional)', { exact: true });
    this.languageSelect = page.getByLabel('Invitation language', { exact: true });
    this.createButton = page.getByRole('button', { name: 'Create event' });
    this.saveButton = page.getByRole('button', { name: 'Save changes' });
    this.cancelLink = page.getByRole('link', { name: 'Cancel' });
    this.notFound = page.getByTestId('event-not-found');
    this.formError = page.getByTestId('form-error');
  }

  /** Open "Create an event". */
  async gotoCreate(): Promise<void> {
    await this.page.goto('/events/new');
  }

  /** Open "Edit event" for an event id (also used to try other users' ids). */
  async gotoEdit(eventId: string): Promise<void> {
    await this.page.goto(`/events/${eventId}/edit`);
  }

  /** A radio button for the event type, e.g. typeRadio('Wedding'). */
  typeRadio(name: 'Wedding' | 'Homecoming'): Locator {
    return this.page.getByRole('radio', { name, exact: true });
  }

  /**
   * The error message under one box. Box ids: event-type, event-title, event-couple-names,
   * event-date, event-start-time, event-venue-name, event-venue-address, event-map-url,
   * event-rsvp-deadline, event-language.
   */
  errorFor(boxId: string): Locator {
    return this.page.getByTestId(`${boxId}-error`);
  }

  /** Type the given values into the form (fields not given are left as they are). */
  async fillForm(data: EventFormData): Promise<void> {
    if (data.type) await this.typeRadio(data.type).check();
    if (data.title !== undefined) await this.titleInput.fill(data.title);
    if (data.coupleNames !== undefined) await this.coupleNamesInput.fill(data.coupleNames);
    if (data.date !== undefined) await this.dateInput.fill(data.date);
    if (data.startTime !== undefined) await this.startTimeInput.fill(data.startTime);
    if (data.venueName !== undefined) await this.venueNameInput.fill(data.venueName);
    if (data.venueAddress !== undefined) await this.venueAddressInput.fill(data.venueAddress);
    if (data.mapUrl !== undefined) await this.mapUrlInput.fill(data.mapUrl);
    if (data.rsvpDeadline !== undefined) await this.rsvpDeadlineInput.fill(data.rsvpDeadline);
    if (data.language) await this.languageSelect.selectOption(data.language);
  }
}
