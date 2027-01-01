// vcard-parser.test.ts: unit tests for reading contacts files (.vcf) (F4b, FR-15-AC1 to AC3).
// The files below are made up, written the way real phones write them (Android: vCard 2.1,
// iPhone: vCard 3.0, newer apps: vCard 4.0). Each test: Arrange (a file's text), Act, Assert.

import { describe, expect, it } from 'vitest';
import { contactRows, parseVcards, preselectedNumber } from './vcard-parser';

/** Text as vCard 2.1 "quoted-printable" codes, as Android writes Sinhala and Tamil names. */
function quotedPrintable(text: string): string {
  return [...new TextEncoder().encode(text)]
    .map((byte) => `=${byte.toString(16).toUpperCase().padStart(2, '0')}`)
    .join('');
}

/** A made-up photo: the start of a JPEG picture in base64, as phones put it in contacts. */
const PHOTO_DATA = '/9j/4AAQSkZJRgABAQAAAQABAADSECRETPHOTO';

// An Android export (vCard 2.1): a Sinhala name in quoted-printable, the FN value broken over
// two lines with "=" (a "soft line break"), a landline and a mobile, and a photo over several
// lines that start with a space.
const sunilFn = quotedPrintable('සුනිල් පෙරේරා');
const ANDROID = [
  'BEGIN:VCARD',
  'VERSION:2.1',
  `N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:${quotedPrintable('පෙරේරා')};${quotedPrintable('සුනිල්')};;;`,
  `FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:${sunilFn.slice(0, 30)}=`,
  sunilFn.slice(30),
  'TEL;HOME:0112345678',
  'TEL;CELL;PREF:+94771234567',
  `PHOTO;ENCODING=BASE64;JPEG:${PHOTO_DATA}`,
  ' AAAAMOREPHOTOBYTES',
  '',
  'END:VCARD',
].join('\r\n');

// An iPhone export (vCard 3.0): a Tamil name, a grouped number marked "pref", a number marked
// CELL, an email, an address, a note with an escaped comma, and a folded photo.
const IPHONE = [
  'BEGIN:VCARD',
  'VERSION:3.0',
  'PRODID:-//Apple Inc.//iPhone OS 17.0//EN',
  'N:ராஜன்;கமலா;;;',
  'FN:கமலா ராஜன்',
  'item1.TEL;type=pref:077 234 5678',
  'TEL;type=CELL;type=VOICE:+94 71 222 3344',
  'EMAIL;type=INTERNET;type=HOME;type=pref:kamala@example.com',
  'ADR;type=HOME:;;12 Main Street;Colombo;;;Sri Lanka',
  'NOTE:Met at university\\, best friend',
  `PHOTO;ENCODING=b;TYPE=JPEG:${PHOTO_DATA}`,
  ' MOREPHOTOBYTES',
  'END:VCARD',
].join('\n');

// A vCard 4.0 contact: numbers written as "tel:" addresses, the type list in quotes.
const VERSION_4 = [
  'BEGIN:VCARD',
  'VERSION:4.0',
  'FN:Nimal Perera',
  'TEL;VALUE=uri;TYPE=work:tel:+94112345678',
  'TEL;VALUE=uri;TYPE="cell,voice":tel:+94-77-345-6789',
  'END:VCARD',
].join('\r\n');

describe('parseVcards: the three vCard versions (FR-15-AC1)', () => {
  it('FR-15-AC1 reads an Android contact (vCard 2.1, Sinhala in quoted-printable, soft line break)', () => {
    // Arrange + Act
    const [contact] = parseVcards(ANDROID);

    // Assert: the Sinhala name decoded; both numbers, the CELL one marked as mobile.
    expect(contact).toEqual({
      name: 'සුනිල් පෙරේරා',
      phones: [
        { number: '0112345678', mobile: false },
        { number: '+94771234567', mobile: true },
      ],
      email: '',
    });
  });

  it('FR-15-AC1 reads an iPhone contact (vCard 3.0, grouped numbers, email)', () => {
    // Arrange + Act
    const [contact] = parseVcards(IPHONE);

    // Assert
    expect(contact).toEqual({
      name: 'கமலா ராஜன்',
      phones: [
        { number: '077 234 5678', mobile: false },
        { number: '+94 71 222 3344', mobile: true },
      ],
      email: 'kamala@example.com',
    });
  });

  it('FR-15-AC1 reads a vCard 4.0 contact ("tel:" numbers, quoted type lists)', () => {
    // Arrange + Act
    const [contact] = parseVcards(VERSION_4);

    // Assert
    expect(contact?.phones).toEqual([
      { number: '+94112345678', mobile: false },
      { number: '+94-77-345-6789', mobile: true },
    ]);
  });

  it('FR-15-AC1 reads many contacts from one file, in file order', () => {
    // Arrange: the three contacts in one file (phones export everything into one file).
    const text = [ANDROID, IPHONE, VERSION_4].join('\r\n');

    // Act
    const contacts = parseVcards(text);

    // Assert
    expect(contacts.map((contact) => contact.name)).toEqual([
      'සුනිල් පෙරේරා',
      'கமலா ராஜன்',
      'Nimal Perera',
    ]);
  });

  it('FR-15-AC3 photos, addresses and notes are never kept', () => {
    // Arrange + Act
    const contacts = parseVcards([ANDROID, IPHONE].join('\n'));

    // Assert: nothing of the photo, the address or the note is in what was read.
    const everything = JSON.stringify(contacts);
    expect(everything).not.toContain('PHOTO');
    expect(everything).not.toContain('Main Street');
    expect(everything).not.toContain('university');
    expect(Object.keys(contacts[0] ?? {})).toEqual(['name', 'phones', 'email']);
  });
});

describe('parseVcards: names and odd files', () => {
  it('FR-15-AC1 without FN, the name is built from N (prefix, given, middle, family)', () => {
    // Arrange
    const text = 'BEGIN:VCARD\nVERSION:3.0\nN:Silva;Amal;Kumara;Mr.;\nTEL:0771234567\nEND:VCARD';

    // Act + Assert
    expect(parseVcards(text)[0]?.name).toBe('Mr. Amal Kumara Silva');
  });

  it('removes vCard escapes (\\, and \\;) from names', () => {
    // Arrange + Act
    const [contact] = parseVcards('BEGIN:VCARD\nFN:Silva\\, Amal\nEND:VCARD');

    // Assert
    expect(contact?.name).toBe('Silva, Amal');
  });

  it('accepts small letters ("begin:vcard") and old Mac line ends', () => {
    // Arrange + Act
    const contacts = parseVcards('begin:vcard\rfn:Amal\rtel;type=cell:0771234567\rend:vcard\r');

    // Assert
    expect(contacts).toEqual([
      { name: 'Amal', phones: [{ number: '0771234567', mobile: true }], email: '' },
    ]);
  });

  it('leaves out empty cards, keeps a contact with a name but no number', () => {
    // Arrange: an empty card, then a card with only a name.
    const text = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      'END:VCARD',
      'BEGIN:VCARD',
      'FN:Chamari',
      'END:VCARD',
    ].join('\n');

    // Act + Assert
    expect(parseVcards(text)).toEqual([{ name: 'Chamari', phones: [], email: '' }]);
  });

  it('reads nothing outside BEGIN:VCARD ... END:VCARD, and nothing from text that is not a vCard', () => {
    // Arrange + Act + Assert
    expect(parseVcards('FN:Outside\nTEL:0771234567')).toEqual([]);
    expect(parseVcards('')).toEqual([]);
  });
});

describe('preselectedNumber: the mobile starts chosen (FR-15-AC2)', () => {
  it('FR-15-AC2 the first number marked mobile that the app accepts', () => {
    // Arrange + Act + Assert: the landline comes first, the mobile is chosen.
    expect(
      preselectedNumber([
        { number: '0112345678', mobile: false },
        { number: '+94771234567', mobile: true },
      ]),
    ).toBe('+94771234567');
  });

  it('FR-15-AC2 without a usable "mobile" mark, the first number the app accepts', () => {
    // Arrange: a landline wrongly marked mobile, then a 07X number without a mark.
    const phones = [
      { number: '0112345678', mobile: true },
      { number: '077 234 5678', mobile: false },
    ];

    // Act + Assert
    expect(preselectedNumber(phones)).toBe('077 234 5678');
  });

  it('FR-15-AC2 no accepted number: the first one (the preview shows it needs fixing); none: empty', () => {
    // Arrange + Act + Assert
    expect(preselectedNumber([{ number: '0112345678', mobile: false }])).toBe('0112345678');
    expect(preselectedNumber([])).toBe('');
  });
});

describe('contactRows: contacts become preview rows', () => {
  it('FR-15-AC2 offers every number of a contact with two or more, each once', () => {
    // Arrange: Kamala (two numbers, one written twice), Chamari (no number).
    const rows = contactRows([
      {
        name: 'கமலா ராஜன்',
        phones: [
          { number: '077 234 5678', mobile: false },
          { number: '+94 71 222 3344', mobile: true },
          { number: '077 234 5678', mobile: false },
        ],
        email: 'kamala@example.com',
      },
      { name: 'Chamari', phones: [], email: '' },
    ]);

    // Assert: numbered from 1; the mobile pre-selected; a number list only for Kamala.
    expect(rows).toEqual([
      {
        rowNumber: 1,
        name: 'கமலா ராஜன்',
        phoneText: '+94 71 222 3344',
        email: 'kamala@example.com',
        phoneOptions: ['077 234 5678', '+94 71 222 3344'],
      },
      { rowNumber: 2, name: 'Chamari', phoneText: '', email: '' },
    ]);
  });
});
