// contact-picker.test.ts: unit tests for "Pick from contacts" (F4b, FR-16-AC1 to AC3), with a
// pretend phone: the browser's contact picker is replaced by a stand-in that answers as Chrome on
// Android does. Each test: Arrange (the stand-in), Act, Assert.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { contactPickerSupported, pickContacts, pickedToContacts } from './contact-picker';

/** Replace the browser's navigator with one that has (or hasn't) a contact picker. */
function pretendPhone(contacts?: {
  getProperties: () => Promise<string[]>;
  select: (properties: string[], options?: { multiple?: boolean }) => Promise<unknown[]>;
}) {
  vi.stubGlobal('navigator', contacts ? { contacts } : {});
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('contactPickerSupported (FR-16-AC1, AC2)', () => {
  it('FR-16-AC2 no contact picker (iPhone Safari, computers): not supported', () => {
    // Arrange
    pretendPhone();

    // Act + Assert
    expect(contactPickerSupported()).toBe(false);
  });

  it('FR-16-AC1 Chrome on Android (has navigator.contacts.select): supported', () => {
    // Arrange
    pretendPhone({ getProperties: () => Promise.resolve([]), select: () => Promise.resolve([]) });

    // Act + Assert
    expect(contactPickerSupported()).toBe(true);
  });
});

describe('pickContacts (FR-16-AC1, AC3)', () => {
  it('FR-16-AC3 asks for name, phone and email only, lets several be ticked, and gets only those', async () => {
    // Arrange: a phone that offers name, tel, email and address; the couple ticks two contacts.
    const select = vi.fn(() =>
      Promise.resolve([
        { name: ['Amal Silva'], tel: ['077 123 4567', '011 234 5678'], email: [] },
        { name: ['கமலா ராஜன்'], tel: ['+94712223344'], email: ['kamala@example.com'] },
      ]),
    );
    pretendPhone({
      getProperties: () => Promise.resolve(['name', 'tel', 'email', 'address']),
      select,
    });

    // Act
    const contacts = await pickContacts();

    // Assert: the address is never asked for; several may be ticked; the two come back.
    expect(select).toHaveBeenCalledWith(['name', 'tel', 'email'], { multiple: true });
    expect(contacts).toEqual([
      {
        name: 'Amal Silva',
        phones: [
          { number: '077 123 4567', mobile: false },
          { number: '011 234 5678', mobile: false },
        ],
        email: '',
      },
      {
        name: 'கமலா ராஜன்',
        phones: [{ number: '+94712223344', mobile: false }],
        email: 'kamala@example.com',
      },
    ]);
  });

  it('FR-16-AC1 a phone without email in its picker is asked for name and phone only', async () => {
    // Arrange
    const select = vi.fn(() => Promise.resolve([]));
    pretendPhone({ getProperties: () => Promise.resolve(['name', 'tel']), select });

    // Act
    const contacts = await pickContacts();

    // Assert: closing the picker without ticking anyone gives no contacts.
    expect(select).toHaveBeenCalledWith(['name', 'tel'], { multiple: true });
    expect(contacts).toEqual([]);
  });

  it('FR-16-AC2 without a contact picker, nothing is asked', async () => {
    // Arrange
    pretendPhone();

    // Act + Assert
    expect(await pickContacts()).toEqual([]);
  });
});

describe('pickedToContacts', () => {
  it('takes the first non-empty name and email, tidies spaces, drops empty contacts', () => {
    // Arrange + Act
    const contacts = pickedToContacts([
      { name: ['', '  Nimal   Perera '], tel: [' 0773456789 ', ''], email: ['', 'n@example.com'] },
      { name: [], tel: [] },
      {},
    ]);

    // Assert
    expect(contacts).toEqual([
      {
        name: 'Nimal Perera',
        phones: [{ number: '0773456789', mobile: false }],
        email: 'n@example.com',
      },
    ]);
  });
});
