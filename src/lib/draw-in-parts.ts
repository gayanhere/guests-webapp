// draw-in-parts.ts: draw a long list a part at a time, so a phone never freezes (NFR-08).
//
// Why: drawing 1,000+ cards at once froze a mid-range phone for seconds (risk K-19, measured in
// tests/e2e/import-speed.spec.ts). Owner decision 2026-12-29: draw the list in parts. The first
// FIRST_PART items appear straight away; then NEXT_PART more are added at a time in the
// background until all are on the page. React treats the background parts as "can wait" work
// (startTransition), so taps and typing always come first.
//
// useDrawInParts is used by the import preview (features/import/ImportPreview.tsx). Only the
// DRAWING is in parts: counts, Select mode and Import always work on the whole list.
//
// useDrawAsYouScroll (the guest list, features/guests/GuestListPage.tsx): the same first part,
// but the next parts are drawn only when the person scrolls near the end of what is drawn, not
// in the background. Why (owner decision 2026-12-31): changing the guest list's filter takes
// every drawn card off the page, and with all 1,000 cards drawn that took over 300 ms on GitHub's
// imitated phone (NFR-08's limit). Drawing as you scroll keeps the page to what the person has
// actually looked at, so the filter is quick for any list size unless the person has first
// scrolled through hundreds of cards (risk K-61). (Measured 2026-12-31: deleting, hiding or
// keeping 1,000 hidden cards all cost about the same, so fewer cards is the real fix.)

import { startTransition, useEffect, useState } from 'react';

/**
 * How many items are drawn straight away: more than a phone screen shows (about 6 guest cards),
 * few enough to be quick. 50 instead of 100 halved the time to show "all guests" again after a
 * filter (about 125 ms instead of 230 ms on the imitated phone, NFR-08's limit is 300 ms).
 */
export const FIRST_PART = 50;
/** How many more are drawn in each later part. */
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

/**
 * Draw a long list as the person scrolls: the first FIRST_PART items straight away, then
 * NEXT_PART more each time the end of the drawn part comes near the screen.
 * In:  total    = how many items the list has;
 *      startKey = something that, when it changes, means "a different list": drawing starts
 *                 again from the first part (e.g. the guest list's filter).
 * Out: drawCount = draw the first drawCount items;
 *      endMarker = give it to the element right after the drawn items (a ref): when that element
 *                  comes within one screen height of being seen, the next part is drawn;
 *      drawMore  = draw the next part now (e.g. for a "Show more" button: keyboard and
 *                  screen-reader users may never "scroll near the end").
 */
export function useDrawAsYouScroll(
  total: number,
  startKey: string,
): { drawCount: number; endMarker: (element: Element | null) => void; drawMore: () => void } {
  const [drawCount, setDrawCount] = useState(FIRST_PART);

  // A different list: back to the first part (as in useDrawInParts above).
  const [drawnFor, setDrawnFor] = useState(startKey);
  if (drawnFor !== startKey) {
    setDrawnFor(startKey);
    setDrawCount(FIRST_PART);
  }

  // The element after the drawn items (null while it isn't on the page).
  const [marker, setMarker] = useState<Element | null>(null);

  // While items are still missing: watch the marker. The browser tells us (IntersectionObserver)
  // when it comes within one screen height below the visible part ("rootMargin" 100% at the
  // bottom), so the next cards are ready before the person gets there. A new watcher is made
  // after every part, and a new watcher always reports straight away: so if the marker is still
  // near (a very tall screen), the next part follows at once. startTransition: taps and typing
  // go first.
  useEffect(() => {
    if (marker === null || drawCount >= total) return;
    const watcher = new IntersectionObserver(
      (changes) => {
        if (!changes.some((change) => change.isIntersecting)) return;
        watcher.disconnect();
        startTransition(() => setDrawCount((count) => count + NEXT_PART));
      },
      { rootMargin: '0px 0px 100% 0px' },
    );
    watcher.observe(marker);
    return () => watcher.disconnect();
  }, [marker, drawCount, total]);

  /** Draw the next part now. */
  const drawMore = () => setDrawCount((count) => count + NEXT_PART);

  return { drawCount, endMarker: setMarker, drawMore };
}
