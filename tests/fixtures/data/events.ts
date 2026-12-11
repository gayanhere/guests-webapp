// data/events.ts: made-up event data for tests (synthetic only, test strategy section 7).
//
// eventRow() gives a complete, valid event as the database expects it. Tests change only the
// field they are about, e.g. eventRow({ map_url: 'http://x.lk' }). Every title gets a short
// random ending, so tests running at the same time never mix up their events.

import { randomUUID } from 'node:crypto';

/** An event row as sent to the database API (column names). */
export type EventRowData = {
  type: string;
  title: string;
  couple_names: string | null;
  event_date: string;
  start_time: string | null;
  venue_name: string;
  venue_address: string | null;
  map_url: string | null;
  rsvp_deadline: string | null;
  language: string;
};

/** A short random tag, e.g. "3f2b8c1e", to make titles unique. */
export function uniqueTag(): string {
  return randomUUID().slice(0, 8);
}

/** A complete, valid wedding event. Pass changes to override any field. */
export function eventRow(changes: Partial<EventRowData> = {}): EventRowData {
  return {
    type: 'wedding',
    title: `Nimali & Kasun Wedding ${uniqueTag()}`,
    couple_names: 'Nimali & Kasun',
    event_date: '2027-01-15',
    start_time: '16:30',
    venue_name: 'Galle Face Hotel',
    venue_address: '2 Galle Road, Colombo 3',
    map_url: 'https://maps.app.goo.gl/AbC123',
    rsvp_deadline: '2027-01-01',
    language: 'en',
    ...changes,
  };
}

/**
 * Sinhala and Tamil test text (from the standard data sets, test strategy section 7).
 * The Sinhala texts contain "joined letters" (ශ්‍රී, ප්‍රි, ක්‍රි) that use an invisible
 * zero-width joiner character: a good test that text is kept exactly.
 */
export const SINHALA = {
  title: 'ශ්‍රී ප්‍රියන්ත සහ නිමාලිගේ විවාහ මංගල්‍යය',
  venue: 'ක්‍රිෂාන් මංගල ශාලාව, මහනුවර',
};
export const TAMIL = {
  title: 'சுரேஷ் குமார் திருமணம்',
  venue: 'கார்த்திகேயன் சிவராஜா மண்டபம், யாழ்ப்பாணம்',
};
