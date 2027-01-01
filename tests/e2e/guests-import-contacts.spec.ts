// guests-import-contacts.spec.ts: end-to-end tests for importing guests from contacts (F4b step 3,
// issue #5).
//
// Covers:
//   FR-15-AC1: a contacts file (.vcf) with many contacts (Android vCard 2.1 and iPhone vCard 3.0
//              in one file) goes straight to the preview with each name and number.
//   FR-15-AC2: a contact with several numbers gets "Which number?", with the mobile pre-selected;
//              the couple can choose another.
//   FR-15-AC3: photos and other fields in the file never reach the page or the database.
//   FR-16-AC1: where the phone has a contact picker, "Pick from your phone's contacts" opens it
//              and the ticked contacts go to the preview.
//   FR-16-AC2: where there is none (iPhone Safari, computers), the choice is hidden and a hint
//              suggests a contacts file instead.
//   FR-16-AC3: the page asks the picker for name, phone and email only, and gets only the
//              contacts the couple ticked.
//
// The contact picker exists only in Chrome on Android, which Playwright can't run. So the
// picker tests give the page a STAND-IN picker (page.addInitScript) that answers like the phone
// does and records what the page asked for. No real contacts are ever read.
// Set-up through the API; the step being tested through the screen; the database read after.
// The numbers are made up and only stored: automated tests never open WhatsApp.

import { test, expect } from '../fixtures';
import type { Page } from '@playwright/test';
import type { SupabaseApi } from '../fixtures/supabase-api';
import type { TestFile } from '../pages/ImportGuestsPage';

/** Text as vCard 2.1 "quoted-printable" codes, as Android writes Sinhala names. */
function quotedPrintable(text: string): string {
  return [...Buffer.from(text, 'utf8')]
    .map((byte) => `=${byte.toString(16).toUpperCase().padStart(2, '0')}`)
    .join('');
}

/** A made-up photo (the start of a JPEG in base64). It must never appear anywhere. */
const PHOTO = '/9j/4AAQSkZJRgABAQAAAQABAADPHOTOSECRET';

/**
 * A contacts file as a phone exports it: an Android contact (vCard 2.1, Sinhala name in
 * quoted-printable, a landline and a mobile, a photo) and an iPhone contact (vCard 3.0, Tamil
 * name, two mobiles, an email, an address and a photo).
 */
const CONTACTS_FILE: TestFile = {
  name: 'contacts.vcf',
  mimeType: 'text/vcard',
  buffer: Buffer.from(
    [
      'BEGIN:VCARD',
      'VERSION:2.1',
      `FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:${quotedPrintable('සුනිල් පෙරේරා')}`,
      'TEL;HOME:0112345678',
      'TEL;CELL;PREF:+94771234567',
      `PHOTO;ENCODING=BASE64;JPEG:${PHOTO}`,
      '',
      'END:VCARD',
      'BEGIN:VCARD',
      'VERSION:3.0',
      'FN:கமலா ராஜன்',
      'item1.TEL;type=pref:077 234 5678',
      'TEL;type=CELL;type=VOICE:+94 71 222 3344',
      'EMAIL;type=INTERNET:kamala@example.com',
      'ADR;type=HOME:;;12 Main Street;Colombo;;;Sri Lanka',
      `PHOTO;ENCODING=b;TYPE=JPEG:${PHOTO}`,
      'END:VCARD',
      '',
    ].join('\r\n'),
  ),
};

/** All of a user's guests (name, phone, email), sorted by name in plain character order. */
async function savedGuests(api: SupabaseApi, as: string) {
  const response = await api.select('guests', as, { select: 'full_name,phone_e164,email' });
  expect(response.status()).toBe(200);
  const rows = (await response.json()) as {
    full_name: string;
    phone_e164: string | null;
    email: string | null;
  }[];
  return rows.sort((a, b) => (a.full_name < b.full_name ? -1 : 1));
}

/**
 * Give the page a stand-in contact picker, like Chrome on Android's. Each tap answers with the
 * next item of `answers`: a list of contacts, or 'refuse' (the phone refuses). What the page asks
 * for is recorded in window.pickerCalls.
 */
async function standInPicker(page: Page, answers: unknown[]): Promise<void> {
  await page.addInitScript((queued: unknown[]) => {
    const calls: unknown[] = [];
    Object.assign(window, { pickerCalls: calls });
    Object.defineProperty(navigator, 'contacts', {
      value: {
        getProperties: () => Promise.resolve(['name', 'tel', 'email', 'address', 'icon']),
        select: (properties: string[], options: unknown) => {
          calls.push({ properties, options });
          const answer = queued.shift() ?? [];
          return answer === 'refuse'
            ? Promise.reject(new DOMException('Blocked', 'SecurityError'))
            : Promise.resolve(answer);
        },
      },
    });
  }, answers);
}

test.describe('Import guests from contacts', () => {
  test('FR-15-AC1 FR-15-AC2 FR-15-AC3 a contacts file goes straight to the preview; the mobile is pre-selected and can be changed @smoke @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    page,
    userA,
  }) => {
    // Arrange: logged in, on "Import guests".
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: upload the contacts file.
    await importGuestsPage.uploadFile(CONTACTS_FILE);

    // Assert 1: no column matching; the preview with one row per contact.
    await expect(importGuestsPage.previewHeading).toBeFocused();
    await expect(importGuestsPage.columnsForm).toBeHidden();
    await expect(importGuestsPage.counts).toHaveText(
      '2 rows. To add: 2. To merge: 0. To skip: 0. Need fixing: 0.',
    );
    // Row 1 (Android): the Sinhala name decoded; the mobile (+94771234567) pre-selected.
    await expect(importGuestsPage.tickBox(1)).toHaveAccessibleName(/සුනිල් පෙරේරා\s+\+94771234567/);
    const choice1 = importGuestsPage.phoneChoice(1);
    await expect(choice1.getByRole('radio', { name: '+94771234567' })).toBeChecked();
    await expect(choice1.getByRole('radio', { name: '0112345678' })).not.toBeChecked();
    // Row 2 (iPhone): the number marked CELL pre-selected; the email shown.
    await expect(
      importGuestsPage.phoneChoice(2).getByRole('radio', { name: '+94 71 222 3344' }),
    ).toBeChecked();
    await expect(importGuestsPage.details(2)).toHaveText('Email: kamala@example.com');
    // Nothing of the photos or the address reached the page (FR-15-AC3).
    await expect(page.getByText(/PHOTOSECRET|Main Street/)).toHaveCount(0);

    // Act 2: choose Kamala's other number, then Import.
    await importGuestsPage.phoneChoice(2).getByRole('radio', { name: '077 234 5678' }).check();
    await expect(importGuestsPage.tickBox(2)).toHaveAccessibleName(/077 234 5678/);
    await importGuestsPage.importButton.click();

    // Assert 2: both saved, with the chosen numbers in the standard form and Kamala's email.
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 2. Merged: 0. Skipped: 0.',
    );
    expect(await savedGuests(api, userA.accessToken)).toEqual([
      { full_name: 'கமலா ராஜன்', phone_e164: '+94772345678', email: 'kamala@example.com' },
      { full_name: 'සුනිල් පෙරේරා', phone_e164: '+94771234567', email: null },
    ]);
  });

  test('FR-15-AC1 "Choose another file" goes back to the file box; a renamed non-contacts file is refused @regression', async ({
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, the contacts file's preview showing.
    await logIn(userA);
    await importGuestsPage.goto();
    await importGuestsPage.uploadFile(CONTACTS_FILE);
    await expect(importGuestsPage.previewHeading).toBeVisible();

    // Act 1: back.
    await importGuestsPage.backToFileButton.click();

    // Assert 1: the file box again.
    await expect(importGuestsPage.fileInput).toBeVisible();

    // Act 2: choose a CSV renamed to .vcf.
    await importGuestsPage.fileInput.setInputFiles({
      name: 'contacts.vcf',
      mimeType: 'text/vcard',
      buffer: Buffer.from('Name,Phone\nAmal,0771234567\n'),
    });

    // Assert 2: refused.
    await expect(importGuestsPage.fileError).toHaveText(
      'This file can’t be used. Choose a .csv or .xlsx file.',
    );
  });

  test('FR-16-AC2 without a contact picker the choice is hidden and a contacts file is suggested @regression', async ({
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in. (Playwright's browsers have no contact picker, like iPhone Safari and
    // computers.)
    await logIn(userA);

    // Act
    await importGuestsPage.goto();

    // Assert: two choices only, and the hint about exporting a .vcf file.
    await expect(importGuestsPage.methodGroup.getByRole('radio')).toHaveCount(2);
    await expect(importGuestsPage.contactsMethod).toHaveCount(0);
    await expect(importGuestsPage.methodGroup).toContainText(
      'To add contacts from your phone, export them as a contacts file (.vcf) and upload it.',
    );
  });

  test('FR-16-AC1 FR-16-AC3 with a contact picker, the ticked contacts go to the preview and are imported @regression @security', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    page,
    userA,
  }) => {
    // Arrange: a stand-in picker; the couple will tick two contacts (one with two numbers).
    await standInPicker(page, [
      [
        { name: ['Amal Silva'], tel: ['011 234 5678', '077 123 4567'], email: [] },
        { name: ['Nimal Perera'], tel: ['+94773456789'], email: ['nimal@example.com'] },
      ],
    ]);
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: choose "Pick from your phone's contacts", then tap "Pick from contacts".
    await importGuestsPage.chooseMethod('contacts');
    await importGuestsPage.pickContactsButton.click();

    // Assert 1: the page asked for name, phone and email only (never address or photo), with
    // several allowed; the two ticked contacts are in the preview; for Amal the number the app
    // accepts (the 07X one) is pre-selected.
    expect(
      await page.evaluate(() => (window as unknown as { pickerCalls: unknown[] }).pickerCalls),
    ).toEqual([{ properties: ['name', 'tel', 'email'], options: { multiple: true } }]);
    await expect(importGuestsPage.counts).toHaveText(
      '2 rows. To add: 2. To merge: 0. To skip: 0. Need fixing: 0.',
    );
    await expect(
      importGuestsPage.phoneChoice(1).getByRole('radio', { name: '077 123 4567' }),
    ).toBeChecked();

    // Act 2: Import.
    await importGuestsPage.importButton.click();

    // Assert 2: exactly the two ticked contacts were saved.
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 2. Merged: 0. Skipped: 0.',
    );
    expect(await savedGuests(api, userA.accessToken)).toEqual([
      { full_name: 'Amal Silva', phone_e164: '+94771234567', email: null },
      { full_name: 'Nimal Perera', phone_e164: '+94773456789', email: 'nimal@example.com' },
    ]);
  });

  test('FR-16-AC1 a refused or closed picker keeps the couple on the picker, and "Pick other contacts" comes back to it @regression', async ({
    importGuestsPage,
    logIn,
    page,
    userA,
  }) => {
    // Arrange: the phone refuses the first time, the picker is closed without ticking anyone the
    // second time, and one contact is ticked the third time.
    await standInPicker(page, ['refuse', [], [{ name: ['Chamari'], tel: ['0734567890'] }]]);
    await logIn(userA);
    await importGuestsPage.goto();
    await importGuestsPage.chooseMethod('contacts');

    // Act 1 + Assert 1: refused → a message, still on the picker.
    await importGuestsPage.pickContactsButton.click();
    await expect(importGuestsPage.contactsError).toHaveText(
      'We couldn’t open your contacts. Check that this browser is allowed to use them, then try again.',
    );

    // Act 2 + Assert 2: closed without ticking → no message, still on the picker.
    await importGuestsPage.pickContactsButton.click();
    await expect(importGuestsPage.contactsError).toBeHidden();
    await expect(importGuestsPage.pickContactsButton).toBeEnabled();
    await expect(importGuestsPage.preview).toBeHidden();

    // Act 3 + Assert 3: one contact ticked → the preview; "Pick other contacts" comes back.
    await importGuestsPage.pickContactsButton.click();
    await expect(importGuestsPage.tickBox(1)).toHaveAccessibleName(/Chamari\s+0734567890/);
    await importGuestsPage.backToPickerButton.click();
    await expect(importGuestsPage.pickContactsButton).toBeVisible();
  });
});
