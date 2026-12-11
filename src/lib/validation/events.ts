// events.ts (validation): the rules for the "create / edit event" form (FR-05, FR-06).
//
// Written with Zod, a library for describing "what valid input looks like".
// Each error message is a translation key (e.g. 'validation.required'); the form shows the text
// for the user's language. 'validation.tooLong' takes the limit as {{max}} (see EVENT_LIMITS).
//
// The form's field names are the same as the database columns (type, title, couple_names...),
// so the checked values can be saved as they are.
//
// The SAME rules are enforced again by the database (check constraints in
// supabase/migrations/..._create_events.sql), so skipping the form can't get around them
// (architecture AD-10). If you change a limit here, change it there too.

import { z } from 'zod';

/** The two event types in v1 (FR-05-AC1). */
export const EVENT_TYPES = ['wedding', 'homecoming'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** The languages an event's invitation wording can use (FR-21-AC3). */
export const EVENT_LANGUAGES = ['si', 'ta', 'en'] as const;
export type EventLanguage = (typeof EVENT_LANGUAGES)[number];

/** Maximum number of characters per text field. Must match the database checks. */
export const EVENT_LIMITS = {
  title: 120,
  couple_names: 120,
  venue_name: 150,
  venue_address: 300,
  map_url: 500,
} as const;

// ---------------------------------------------------------------------------------------
// Small checks used by the rules below
// ---------------------------------------------------------------------------------------

/**
 * Is this a real calendar date written as YYYY-MM-DD (the format date boxes give us)?
 * In: e.g. "2027-01-15" → true; "2027-02-30" → false (there is no 30 February); "15/01/2027" → false.
 */
export function isRealDate(value: string): boolean {
  // Step 1: the shape must be 4 digits - 2 digits - 2 digits.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Step 2: build that date and check nothing "rolled over" (30 Feb would become 2 March).
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Is this a time written as HH:MM, 24-hour (the format time boxes give us)? e.g. "16:30". */
export function isRealTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * Is this a safe map link (FR-05-AC3)? Rules:
 *   - starts with https:// (not http://, not javascript:, not just "www...")
 *   - has a real-looking website name with at least one dot (e.g. maps.app.goo.gl)
 *   - contains no spaces
 *   - has no "name@" part, which can hide the real website (https://google.com@bad.example
 *     actually goes to bad.example)
 */
export function isSafeMapUrl(value: string): boolean {
  // Step 1: quick text checks: https at the start, no spaces anywhere.
  if (!/^https:\/\//i.test(value) || /\s/.test(value)) return false;
  // Step 2: let the browser's own address reader take it apart.
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false; // not an address at all
  }
  // Step 3: check the parts.
  return (
    url.protocol === 'https:' &&
    url.hostname.includes('.') &&
    url.username === '' &&
    url.password === ''
  );
}

// ---------------------------------------------------------------------------------------
// Field rules
// ---------------------------------------------------------------------------------------

/** Turn an empty box into "nothing" (null), so the database stores "not given", not "". */
const emptyToNull = (value: string): string | null => (value === '' ? null : value);

/** A required text: spaces at both ends removed, then 1 to max characters. */
const requiredText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .max(max, { error: 'validation.tooLong' });

/** An optional text: spaces removed, at most max characters, empty → null. */
const optionalText = (max: number) =>
  z.string().trim().max(max, { error: 'validation.tooLong' }).transform(emptyToNull);

/** A required date (YYYY-MM-DD). */
const requiredDate = z
  .string()
  .trim()
  .min(1, { error: 'validation.required' })
  .refine(isRealDate, { error: 'validation.dateInvalid' });

/** An optional date (YYYY-MM-DD), empty → null. */
const optionalDate = z
  .string()
  .trim()
  .refine((value) => value === '' || isRealDate(value), { error: 'validation.dateInvalid' })
  .transform(emptyToNull);

/** An optional time (HH:MM), empty → null. */
const optionalTime = z
  .string()
  .trim()
  .refine((value) => value === '' || isRealTime(value), { error: 'validation.timeInvalid' })
  .transform(emptyToNull);

/** An optional https map link, empty → null. "HTTPS://" is saved as "https://". */
const optionalMapUrl = z
  .string()
  .trim()
  .max(EVENT_LIMITS.map_url, { error: 'validation.tooLong' })
  .refine((value) => value === '' || isSafeMapUrl(value), { error: 'events.errors.mapUrlHttps' })
  .transform((value) => emptyToNull(value.replace(/^https:\/\//i, 'https://')));

// ---------------------------------------------------------------------------------------
// The whole form
// ---------------------------------------------------------------------------------------

/**
 * Create / edit event form.
 * In:  the raw text from the form boxes.
 * Out: values ready for the database (trimmed, empty optional fields as null).
 * Required (FR-05-AC2): type, title, date, venue name.
 */
export const eventFormSchema = z
  .object({
    // Wedding or homecoming. Nothing chosen → "Please choose one."
    type: z.enum(EVENT_TYPES, { error: 'validation.chooseOne' }),
    title: requiredText(EVENT_LIMITS.title),
    couple_names: optionalText(EVENT_LIMITS.couple_names),
    event_date: requiredDate,
    start_time: optionalTime,
    venue_name: requiredText(EVENT_LIMITS.venue_name),
    venue_address: optionalText(EVENT_LIMITS.venue_address),
    map_url: optionalMapUrl,
    rsvp_deadline: optionalDate,
    language: z.enum(EVENT_LANGUAGES, { error: 'validation.chooseOne' }),
  })
  // The RSVP deadline may not be after the event (owner decision, 2026-12-10).
  // Dates written as YYYY-MM-DD sort correctly as plain text, so "<=" compares them safely.
  .refine((values) => values.rsvp_deadline === null || values.rsvp_deadline <= values.event_date, {
    error: 'events.errors.deadlineAfterEvent',
    // Show the message under the deadline box.
    path: ['rsvp_deadline'],
  });

/** What the form boxes hold (all text, before checking). */
export type EventFormInput = z.input<typeof eventFormSchema>;
/** What the form produces after checking: ready to save. */
export type EventFormValues = z.output<typeof eventFormSchema>;

/** The saved event fields the edit form needs (a saved event from the database has these). */
interface SavedEventFields {
  type: EventType;
  title: string;
  couple_names: string | null;
  event_date: string;
  start_time: string | null;
  venue_name: string;
  venue_address: string | null;
  map_url: string | null;
  rsvp_deadline: string | null;
  language: EventLanguage;
}

/**
 * Turn a saved event into starting values for the edit form (FR-06).
 * In: the event from the database. Out: text for each box.
 *   - "not given" (null) becomes an empty box
 *   - the time "16:30:00" becomes "16:30" (time boxes show hours and minutes only)
 */
export function eventToFormInput(event: SavedEventFields): EventFormInput {
  return {
    type: event.type,
    title: event.title,
    couple_names: event.couple_names ?? '',
    event_date: event.event_date,
    start_time: event.start_time?.slice(0, 5) ?? '',
    venue_name: event.venue_name,
    venue_address: event.venue_address ?? '',
    map_url: event.map_url ?? '',
    rsvp_deadline: event.rsvp_deadline ?? '',
    language: event.language,
  };
}
