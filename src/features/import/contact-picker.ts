// contact-picker.ts: "Pick from contacts" with the phone's own contact picker (F4b, FR-16).
//
// How it works: Chrome on Android has a "Contact Picker" (navigator.contacts.select). It opens
// the phone's contact list; the couple ticks contacts; ONLY those contacts are handed to the page
// (FR-16-AC3). The page never sees the rest of the address book, and the phone asks every time.
// Other browsers (iPhone Safari, computers) don't have it: there the option is hidden and the
// page suggests exporting a contacts file (.vcf) instead (FR-16-AC2).
//
// This file holds the logic only (is it supported, ask the phone, turn the answer into
// contacts), so unit tests can check it with a pretend phone.

import type { Contact } from './vcard-parser';

/** One contact as the phone hands it over: lists of names, phone numbers and emails. */
export interface PickedContact {
  name?: string[];
  tel?: string[];
  email?: string[];
}

/** The part of the browser's Contact Picker this file uses (not yet in TypeScript's lists). */
interface ContactsManager {
  getProperties(): Promise<string[]>;
  select(properties: string[], options?: { multiple?: boolean }): Promise<PickedContact[]>;
}

/** The browser's contact picker, or undefined where there is none. */
function contactsManager(): ContactsManager | undefined {
  const candidate = (navigator as Navigator & { contacts?: ContactsManager }).contacts;
  return typeof candidate?.select === 'function' ? candidate : undefined;
}

/** Whether this browser has the contact picker (Chrome on Android). */
export function contactPickerSupported(): boolean {
  return typeof navigator !== 'undefined' && contactsManager() !== undefined;
}

/**
 * Turn the phone's answer into contacts.
 * In:  the contacts the couple ticked, as the phone hands them over.
 * Out: one Contact each: the first non-empty name, every number (the phone doesn't say which
 *      one is the mobile, so the first one the app accepts is pre-selected later), the first email.
 */
export function pickedToContacts(picked: readonly PickedContact[]): Contact[] {
  const tidy = (text: string) => text.replace(/\s+/gu, ' ').trim();
  return picked
    .map((contact) => ({
      name: tidy((contact.name ?? []).find((name) => tidy(name) !== '') ?? ''),
      phones: (contact.tel ?? [])
        .map((number) => ({ number: tidy(number), mobile: false }))
        .filter((phone) => phone.number !== ''),
      email: tidy((contact.email ?? []).find((email) => tidy(email) !== '') ?? ''),
    }))
    .filter((contact) => contact.name !== '' || contact.phones.length > 0);
}

/**
 * Open the phone's contact picker (must be called straight from a tap on a button).
 * Out: the contacts the couple ticked ([] when they closed the picker without choosing).
 * Asks for the email too only when the phone offers it.
 */
export async function pickContacts(): Promise<Contact[]> {
  const manager = contactsManager();
  if (!manager) return [];
  // Step 1: which fields this phone can hand over (name and tel always; email on most phones).
  const available = await manager.getProperties();
  const wanted = ['name', 'tel', 'email'].filter((field) => available.includes(field));
  // Step 2: open the picker; several contacts may be ticked.
  const picked = await manager.select(wanted, { multiple: true });
  return pickedToContacts(picked);
}
