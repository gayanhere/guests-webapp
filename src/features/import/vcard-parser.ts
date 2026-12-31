// vcard-parser.ts: read a contacts file (.vcf, "vCard") exported from a phone into guests:
// a name, the phone numbers and an email for each contact (F4b, FR-15-AC1 to AC3).
//
// Phones write contacts files in three versions, and this reader understands all of them:
//   - vCard 2.1 (most Android phones):  TEL;CELL:+94771234567
//       Sinhala and Tamil names are written as "quoted-printable" codes, e.g.
//       FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:=E0=B6=85=E0=B6=B8...
//   - vCard 3.0 (iPhone, Google Contacts):  item1.TEL;type=CELL;type=pref:077 123 4567
//   - vCard 4.0 (newer apps):  TEL;VALUE=uri;TYPE="cell,voice":tel:+94771234567
// A long line may be "folded" onto the next line, which then starts with a space.
//
// What is read (and nothing else): the name (FN, or else the parts of N), every phone number
// (TEL) with whether it is a mobile, and the first email (EMAIL). Photos, addresses, birthdays,
// notes and every other field are skipped without being decoded, so they are never kept (AC3).
//
// Why written here and not taken from a library: the few vCard libraries for browsers are
// unmaintained or large, and this is ~200 lines that unit tests can check line by line.

import { normalisePhone } from '../../lib/phone';
import type { PastedRow } from './paste-parser';

/** One phone number of a contact. */
export interface ContactPhone {
  /** The number as written in the file (spaces kept), e.g. "+94 77 123 4567". */
  number: string;
  /** True when the file marks it as a mobile ("CELL"). */
  mobile: boolean;
}

/** One contact read from the file. */
export interface Contact {
  /** The name ('' when the contact has none). */
  name: string;
  /** Every phone number, in file order. */
  phones: ContactPhone[];
  /** The first email address, or '' when there is none. */
  email: string;
}

/** One property line, split up: "item1.TEL;TYPE=CELL:0771234567" → name TEL, params, value. */
interface PropertyLine {
  /** The property's name in capitals, without its group ("TEL"). */
  name: string;
  /** The parameters: names in capitals; values in small letters, split at commas. */
  params: Map<string, string[]>;
  /** The value as written (not yet decoded). */
  value: string;
}

/**
 * Join folded lines back together and split the text into lines.
 * vCard 3.0 / 4.0 fold a long line by starting the next line with a space or Tab.
 * vCard 2.1 "quoted-printable" values end a line with "=" when the value goes on.
 */
function unfoldedLines(text: string): string[] {
  // Step 1: one kind of line end.
  const raw = text.replace(/\r\n|\r/g, '\n').split('\n');
  const lines: string[] = [];
  for (const line of raw) {
    const last = lines.length - 1;
    // Step 2: a line starting with a space or Tab continues the previous line.
    if (last >= 0 && /^[ \t]/.test(line)) {
      lines[last] += line.slice(1);
      continue;
    }
    // Step 3: a quoted-printable line ending in "=" continues on the next line.
    if (last >= 0 && isUnfinishedQuotedPrintable(lines[last] ?? '')) {
      lines[last] = (lines[last] ?? '').slice(0, -1) + line;
      continue;
    }
    lines.push(line);
  }
  return lines;
}

/** Whether a line is a quoted-printable value that goes on to the next line (ends with "="). */
function isUnfinishedQuotedPrintable(line: string): boolean {
  // ("ENCODING=QUOTED-PRINTABLE", or just "QUOTED-PRINTABLE" in some vCard 2.1 files.)
  return /QUOTED-PRINTABLE/i.test(line.split(':')[0] ?? '') && line.endsWith('=');
}

/**
 * Split one line into its property name, parameters and value.
 * In:  e.g. 'item1.TEL;type=CELL;type=pref:+94 77 123 4567'
 * Out: { name: 'TEL', params: { TYPE: ['cell', 'pref'] }, value: '+94 77 123 4567' },
 *      or null for a line without ":" (not a property).
 */
function splitLine(line: string): PropertyLine | null {
  // Step 1: the value starts after the first ":" that is not inside double quotes.
  let inQuotes = false;
  let colon = -1;
  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    if (character === '"') inQuotes = !inQuotes;
    else if (character === ':' && !inQuotes) {
      colon = index;
      break;
    }
  }
  if (colon === -1) return null;

  // Step 2: the name (without a group such as "item1.") and the parameters.
  const [nameWithGroup = '', ...paramTexts] = line.slice(0, colon).split(';');
  const name = (nameWithGroup.split('.').pop() ?? '').toUpperCase();
  const params = new Map<string, string[]>();
  for (const paramText of paramTexts) {
    const equals = paramText.indexOf('=');
    // vCard 2.1 may write a bare type: "TEL;CELL:..." means TYPE=CELL.
    const key = equals === -1 ? 'TYPE' : paramText.slice(0, equals).toUpperCase();
    const values = (equals === -1 ? paramText : paramText.slice(equals + 1))
      .replace(/"/g, '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    params.set(key, [...(params.get(key) ?? []), ...values]);
  }
  return { name, params, value: line.slice(colon + 1) };
}

/** Decode quoted-printable text ("=E0=B6=85" → the bytes E0 B6 85) in the given character set. */
function decodeQuotedPrintable(value: string, charset: string): string {
  const bytes: number[] = [];
  for (let index = 0; index < value.length; index++) {
    const hex = value.slice(index + 1, index + 3);
    if (value[index] === '=' && /^[0-9A-Fa-f]{2}$/.test(hex)) {
      bytes.push(parseInt(hex, 16));
      index += 2;
    } else {
      bytes.push(value.charCodeAt(index) & 0xff);
    }
  }
  try {
    return new TextDecoder(charset).decode(new Uint8Array(bytes));
  } catch {
    // An unknown character set name: read it as UTF-8, the usual one.
    return new TextDecoder('utf-8').decode(new Uint8Array(bytes));
  }
}

/** Remove vCard 3.0 / 4.0 escapes: "\," → ",", "\;" → ";", "\n" → space, "\\" → "\". */
function unescapeText(value: string): string {
  return value.replace(/\\([\\,;nN])/g, (_, character: string) =>
    character === 'n' || character === 'N' ? ' ' : character,
  );
}

/** A property's text value, with quoted-printable decoded (escapes are removed by the caller). */
function textValue(property: PropertyLine): string {
  // "ENCODING=QUOTED-PRINTABLE", or a bare "QUOTED-PRINTABLE" (read as a TYPE by splitLine).
  const quotedPrintable = [
    ...(property.params.get('ENCODING') ?? []),
    ...(property.params.get('TYPE') ?? []),
  ].includes('quoted-printable');
  const charset = property.params.get('CHARSET')?.[0] ?? 'utf-8';
  return quotedPrintable ? decodeQuotedPrintable(property.value, charset) : property.value;
}

/** Remove extra spaces: none at the ends, one between words. */
function tidy(text: string): string {
  return text.replace(/\s+/gu, ' ').trim();
}

/**
 * The name from N ("Family;Given;Middle;Prefix;Suffix"), as "Prefix Given Middle Family Suffix".
 * Used only when the contact has no FN.
 */
function nameFromParts(value: string): string {
  // Split at ";" that is not escaped ("\;").
  const parts = value.split(/(?<!\\);/).map((part) => unescapeText(part));
  const [family = '', given = '', middle = '', prefix = '', suffix = ''] = parts;
  return tidy([prefix, given, middle, family, suffix].join(' '));
}

/**
 * Read a whole contacts file.
 * In:  the file's text.
 * Out: one Contact per BEGIN:VCARD ... END:VCARD block, in file order. Contacts with neither a
 *      name nor a phone number are left out (e.g. an empty card).
 */
export function parseVcards(text: string): Contact[] {
  const contacts: Contact[] = [];
  // The contact being read (null = between contacts), and its N value in case it has no FN.
  let current: (Contact & { nameParts: string }) | null = null;

  for (const line of unfoldedLines(text)) {
    const property = splitLine(line);
    if (!property) continue;
    const upperValue = property.value.trim().toUpperCase();

    // Step 1: a new contact starts, or the current one ends.
    if (property.name === 'BEGIN' && upperValue === 'VCARD') {
      current = { name: '', phones: [], email: '', nameParts: '' };
      continue;
    }
    if (property.name === 'END' && upperValue === 'VCARD') {
      if (current) {
        const name = current.name || nameFromParts(current.nameParts);
        if (name !== '' || current.phones.length > 0) {
          contacts.push({ name, phones: current.phones, email: current.email });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;

    // Step 2: the few fields we use. Everything else (PHOTO, ADR, NOTE...) is skipped here,
    // without being decoded (FR-15-AC3).
    if (property.name === 'FN') {
      current.name = tidy(unescapeText(textValue(property)));
    } else if (property.name === 'N') {
      current.nameParts = textValue(property);
    } else if (property.name === 'TEL') {
      // vCard 4.0 may write the number as a "tel:" address.
      const number = tidy(unescapeText(textValue(property)).replace(/^tel:/i, ''));
      const types = property.params.get('TYPE') ?? [];
      if (number !== '') current.phones.push({ number, mobile: types.includes('cell') });
    } else if (property.name === 'EMAIL' && current.email === '') {
      current.email = tidy(unescapeText(textValue(property)));
    }
  }
  return contacts;
}

/**
 * Which of a contact's numbers starts chosen (FR-15-AC2, "mobile is pre-selected"):
 *   1. the first number marked as a mobile that the app accepts;
 *   2. else the first number the app accepts (e.g. a 07X number not marked as mobile);
 *   3. else the first number (it will show as needing a fix);
 *   4. no numbers → ''.
 */
export function preselectedNumber(phones: readonly ContactPhone[]): string {
  const accepted = (phone: ContactPhone) => normalisePhone(phone.number).kind === 'ok';
  return (
    (phones.find((phone) => phone.mobile && accepted(phone)) ?? phones.find(accepted) ?? phones[0])
      ?.number ?? ''
  );
}

/**
 * Turn contacts into preview rows: one row per contact, numbered from 1 in file order.
 * In:  the contacts (from parseVcards or from the phone's contact picker).
 * Out: rows with the name, the pre-selected number, every number to choose from (only when
 *      there are two or more) and the email ('' when none, so the preview shows an Email box).
 */
export function contactRows(contacts: readonly Contact[]): PastedRow[] {
  return contacts.map((contact, index) => {
    // The same number written twice in one contact is offered once.
    const numbers = [...new Set(contact.phones.map((phone) => phone.number))];
    return {
      rowNumber: index + 1,
      name: contact.name,
      phoneText: preselectedNumber(contact.phones),
      email: contact.email,
      ...(numbers.length > 1 ? { phoneOptions: numbers } : {}),
    };
  });
}
