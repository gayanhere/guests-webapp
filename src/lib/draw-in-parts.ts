// draw-in-parts.ts: draw a long list a part at a time, so a phone never freezes (NFR-08).
//
// Why: drawing 1,000+ cards at once froze a mid-range phone for seconds (risk K-19, measured in
// tests/e2e/import-speed.spec.ts). Owner decision 2026-12-29: draw the list in parts. The first
// FIRST_PART items appear straight away; then NEXT_PART more are added at a time in the
// background until all are on the page. React treats the background parts as "can wait" work
// (startTransition), so taps and typing always come first.
//
// Used by the guest list (features/guests/GuestListPage.tsx) and the import preview
// (features/import/ImportPreview.tsx). Only the DRAWING is in parts: counts, filters, Select mode
// and Import always work on the whole list.

import { startTransition, useEffect, useState } from 'react';

/**
 * How many items are drawn straight away: more than a phone screen shows (about 6 guest cards),
 * few enough to be quick. 50 instead of 100 halved the time to show "all guests" again after a
 * filter (about 125 ms instead of 230 ms on the imitated phone, NFR-08's limit is 300 ms).
 */
export const FIRST_PART = 50;
/** How many more are drawn in each background part. */
export const NEXT_PART = 200;

/**
 * How many items of a list to draw now.
 * In:  total    = how many items the list has;
 *      startKey = something that, when it changes, means "a different list": drawing starts
 *                 again from the first part (e.g. the guest list's filter).
 * Out: [drawCount, drawAtLeast]: draw the first drawCount items; call drawAtLeast(n) to have at
 *      least the first n drawn straight away (e.g. to move the focus to item n).
 */
export function useDrawInParts(total: number, startKey: string): [number, (count: number) => void] {
  const [drawCount, setDrawCount] = useState(FIRST_PART);

  // A different list: back to the first part. (Changing state while drawing, when an input
  // changed, is React's recommended way to reset it.)
  const [drawnFor, setDrawnFor] = useState(startKey);
  if (drawnFor !== startKey) {
    setDrawnFor(startKey);
    setDrawCount(FIRST_PART);
  }

  // While items are still missing: once this drawing is on screen, add the next part. The 0 ms
  // timer lets the browser paint first; startTransition lets taps and typing go first.
  useEffect(() => {
    if (drawCount >= total) return;
    const timer = setTimeout(() => {
      startTransition(() => setDrawCount((count) => count + NEXT_PART));
    }, 0);
    return () => clearTimeout(timer);
  }, [drawCount, total]);

  /** Draw at least the first `count` items now (no waiting for the background parts). */
  const drawAtLeast = (count: number) => setDrawCount((current) => Math.max(current, count));

  return [drawCount, drawAtLeast];
}
