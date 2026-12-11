// dates.ts: show event dates and times in the user's language (NFR-10).
//
//   2027-01-15 → "15 January 2027" (English), "2027 ජනවාරි 15" (Sinhala), "15 ஜனவரி 2027" (Tamil)
//   16:30      → "4:30 pm" (English),        "ප.ව. 4.30" (Sinhala),       "பி.ப. 4:30" (Tamil)
//
// Why not the browser's built-in date formatter? Browsers don't agree on Sinhala month names
// (some write January as the traditional "දුරුතු", others "ජනවාරි"), so the same page could look
// different on two phones. The month names and the order of day / month / year come from the
// translation files instead (src/locales, "dates"), where native speakers can review them.
//
// Time zones: event dates and times are stored as plain Sri Lankan "wall-clock" values
// (no time zone). They are only re-arranged as text here, never converted, so a relative in
// London sees exactly the same Sri Lankan date and time as the couple in Colombo.

/** The translation function (i18next's t), passed in so these helpers are easy to test. */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

/**
 * Format a date stored as YYYY-MM-DD for display.
 * In: "2027-01-15" and the translation function. Out: e.g. "15 January 2027".
 * Anything not shaped like YYYY-MM-DD is returned unchanged (never throws).
 */
export function formatEventDate(isoDate: string, t: Translate): string {
  // Step 1: split the date into year, month and day.
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const [, year, month, day] = match;

  // Step 2: put them in the language's order, with the month's name in that language.
  // Number("01") = 1, which removes the leading zero ("01" → "1", and month "01" → January).
  return t('dates.date', {
    year,
    month: t(`dates.months.${Number(month)}`),
    day: Number(day),
  });
}

/**
 * Format a time stored as HH:MM or HH:MM:SS (the database adds seconds) for display.
 * In: "16:30:00" and the translation function. Out: e.g. "4:30 pm".
 * Anything not shaped like a time is returned unchanged (never throws).
 */
export function formatEventTime(time: string, t: Translate): string {
  // Step 1: take the hours and minutes.
  const match = /^(\d{2}):(\d{2})/.exec(time);
  if (!match) return time;
  const hour24 = Number(match[1]);
  const minute = match[2];

  // Step 2: turn the 24-hour clock into a 12-hour clock with am / pm.
  //   00:30 → 12:30 am,  09:05 → 9:05 am,  12:00 → 12:00 pm,  16:30 → 4:30 pm.
  const period = hour24 < 12 ? t('dates.am') : t('dates.pm');
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;

  // Step 3: put the parts in the language's order.
  return t('dates.time', { hour: hour12, minute, period });
}
