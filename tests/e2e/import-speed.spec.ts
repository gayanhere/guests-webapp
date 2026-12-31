// import-speed.spec.ts: speed checks for big lists (F4a step 3, issue #5).
//
// Covers:
//   FR-13-AC3: a paste of 1,000 lines shows its preview within 3 seconds "on a mid-range phone".
//   NFR-08:    ticking a row in that 1,000-row preview reacts within 200 ms (Interaction to Next
//              Paint target); changing the guest list filter with 1,000 guests shows its result
//              within 300 ms (the "search/filter" target), risk K-19.
//   NFR-09:    with 2,000 guests (the most one account should hold) every card can be reached by
//              scrolling and the filter still works; those times are reported, with no limit.
// Long lists are drawn in parts (owner decision 2026-12-29): the first rows and the counts appear
// at once. The import preview adds the rest in the background (the time until all are drawn is
// reported too). The guest list adds the rest AS YOU SCROLL (owner decision 2026-12-31): with
// all 1,000 cards drawn, changing the filter took over 300 ms on GitHub's machines, because the
// browser has to take every drawn card away. So the timed filter test starts from the list as
// it opens (the first 50 cards); the filter time after scrolling through all 1,000 cards is
// reported too, with no limit (risk K-61).
//
// How "a mid-range phone" is imitated: Chrome's developer tools can slow the page's processor
// down ("CPU throttling"). A fixed "4x slower" is the usual stand-in, but it is 4x slower than
// the computer AT THAT MOMENT: on a busy laptop (or a busy CI machine) the page becomes much
// slower than a phone, and timings jumped from 160 ms to 800 ms between runs. So the slowdown is
// CALIBRATED, as Lighthouse recommends: just before timing, a small fixed workload is run in the
// page and the slowdown is adjusted until it takes PHONE_WORKLOAD_MS, the time a mid-range phone
// needs. This only works in Chromium, so this file runs on the Desktop Chrome project only
// (playwright.config.ts). A real phone check stays manual (TC-IMPORT-005).
//
// How the time is measured: inside the page, from the tap (or filter change) until the frame
// that shows the result is painted, so Playwright's own delays don't count.

import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { eventRow, uniqueTag } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';
import type { GuestListPage } from '../pages/GuestListPage';

// How long "a mid-range phone" takes for the calibration workload (calibrationWorkload below):
// 4x this project's development laptop when quiet (about 29 ms, measured 2026-12-29), the usual
// stand-in for a mid-range Android phone (Lighthouse). To be compared with the real reference
// phone in TC-IMPORT-005.
const PHONE_WORKLOAD_MS = 120;
// How many timed rounds the filter test takes (after one warm-up round).
const ROUNDS = 5;

/**
 * The calibration workload, run inside the page: sort 20,000 names, turn them into text and
 * back, and build 2,000 page elements (the kinds of work the app does with a big list).
 * Out: how long it took, in milliseconds.
 */
function calibrationWorkload(): number {
  const start = performance.now();
  const items = Array.from({ length: 20000 }, (_, i) => ({
    name: `Guest ${(i * 7919) % 20000}`,
    n: i,
  }));
  items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const copy = JSON.parse(JSON.stringify(items)) as unknown[];
  const box = document.createElement('div');
  for (let i = 0; i < 2000; i += 1) {
    const paragraph = document.createElement('p');
    paragraph.textContent = String(i);
    box.appendChild(paragraph);
  }
  // (Using the results, so the browser can't skip the work.)
  return performance.now() - start + copy.length * 0 + box.childElementCount * 0;
}

/** Run the calibration workload 3 times in the page; out: the middle time (milliseconds). */
async function workloadMs(page: Page): Promise<number> {
  const times: number[] = [];
  for (let run = 0; run < 3; run += 1) times.push(await page.evaluate(calibrationWorkload));
  return median(times);
}

/**
 * Slow the page down to "mid-range phone" speed (Chromium only), calibrated as described at the
 * top: Step 1 warms the workload up (the first runs are slower while the browser compiles it);
 * Step 2 starts at 4x and adjusts the slowdown three times so the workload takes
 * PHONE_WORKLOAD_MS. (Kept between 1x, "no slowdown", and 20x.)
 * Out: a function that switches the slowdown off again (rate 1 = normal speed). The slowdown
 * used is written to the report.
 */
async function slowDownCpu(page: Page): Promise<() => Promise<void>> {
  const session = await page.context().newCDPSession(page);
  const setRate = (rate: number) => session.send('Emulation.setCPUThrottlingRate', { rate });

  // Step 1: warm up at normal speed.
  await setRate(1);
  for (let run = 0; run < 3; run += 1) await page.evaluate(calibrationWorkload);

  // Step 2: adjust. If the workload is twice too fast, double the slowdown, and so on.
  let rate = 4;
  for (let step = 0; step < 3; step += 1) {
    await setRate(rate);
    const measured = await workloadMs(page);
    rate = Math.min(20, Math.max(1, (rate * PHONE_WORKLOAD_MS) / measured));
  }
  await setRate(rate);
  test.info().annotations.push({ type: 'slowdown used (x)', description: rate.toFixed(1) });

  return async () => {
    await setRate(1);
  };
}

/** The middle value of some measurements (half are lower, half higher). */
function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

/** What to wait for after an action: the element with this test id showing this text. */
interface DoneWhen {
  testId: string;
  text: string;
}

/**
 * Do one action inside the page and measure how long until its result is painted.
 * In:  an element, what to do with it, and what the page shows when the result is there.
 * Out: milliseconds, from the action until the frame showing the result is painted.
 * (The page may update a moment after the action, e.g. after the address changes, so we
 * wait for the result itself, checking once per frame.)
 */
async function timeInPage(
  element: Locator,
  action: 'click' | { selectValue: string },
  doneWhen: DoneWhen,
): Promise<number> {
  return element.evaluate(
    async (node, { what, done }) => {
      // Is the result on the page? (Found by its test id, like the tests' own locators.)
      const isDone = () =>
        document
          .querySelector(`[data-testid="${done.testId}"]`)
          ?.textContent?.includes(done.text) ?? false;
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

      const start = performance.now();
      if (what === 'click') {
        (node as HTMLElement).click();
      } else {
        // A drop-down: choose the value and tell the page, as a person choosing it would.
        const select = node as HTMLSelectElement;
        select.value = what.selectValue;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      // Check once per frame until the result is there (at most about 10 seconds).
      for (let frame = 0; frame < 600 && !isDone(); frame += 1) await nextFrame();
      // One more frame: the frame that shows the result has been painted.
      await nextFrame();
      return performance.now() - start;
    },
    { what: action, done: doneWhen },
  );
}

/**
 * Wait until a list has all its items drawn (the app draws long lists in parts).
 * Checks once a second: checking all the time slows the page down itself, which a person
 * looking at the screen never does.
 */
async function waitUntilDrawn(items: Locator, count: number): Promise<void> {
  await expect.poll(() => items.count(), { intervals: [1000], timeout: 30_000 }).toBe(count);
}

/** Create `count` guests for a user (no phone, no email), at most 1,000 per API call. */
async function createGuests(api: SupabaseApi, accessToken: string, count: number): Promise<void> {
  const tag = uniqueTag();
  for (let first = 0; first < count; first += 1000) {
    const rows = Array.from({ length: Math.min(1000, count - first) }, (_, i) =>
      guestRow({ full_name: `Guest ${first + i} ${tag}`, phone_e164: null, email: null }),
    );
    expect(await api.createGuests(accessToken, rows)).toBe(rows.length);
  }
}

/**
 * On the guest list: filter by an event nobody is invited to, then back to all guests.
 * Out: the time each change took until its result was painted (in milliseconds).
 */
async function filterThereAndBack(
  guestListPage: GuestListPage,
  eventId: string,
  allCountText: string,
): Promise<{ toEventMs: number; toAllMs: number }> {
  const toEventMs = await timeInPage(
    guestListPage.filter,
    { selectValue: eventId },
    { testId: 'guests-empty-for-event', text: '' },
  );
  await expect(guestListPage.emptyForEventMessage).toBeVisible();
  const toAllMs = await timeInPage(
    guestListPage.filter,
    { selectValue: '' },
    { testId: 'guest-count', text: allCountText },
  );
  await expect(guestListPage.count).toHaveText(allCountText);
  return { toEventMs, toAllMs };
}

test.describe('Big lists: speed on a mid-range phone (imitated)', () => {
  test('FR-13-AC3 NFR-08 a 1,000-line paste is previewed within 3 seconds, and a tap reacts within 200 ms @regression @slow', async ({
    api,
    page,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    test.slow();

    // Arrange: 1,000 guests already on the list (so every row is checked against them), logged
    // in, on the import page, with 1,000 lines in the paste box (half of them matching the list).
    const tag = uniqueTag();
    const onList = Array.from({ length: 1000 }, (_, i) =>
      guestRow({
        full_name: `On List ${i} ${tag}`,
        phone_e164: `+9477${String(i).padStart(7, '0')}`,
        email: null,
      }),
    );
    expect(await api.createGuests(userA.accessToken, onList)).toBe(1000);
    await logIn(userA);
    await importGuestsPage.goto();
    const lines = Array.from(
      { length: 1000 },
      (_, i) => `Pasted Guest ${i}, 07${i % 2 === 0 ? '7' : '1'}${String(i).padStart(7, '0')}`,
    );
    await importGuestsPage.pasteBox.fill(lines.join('\n'));
    await slowDownCpu(page);

    // Act 1: show the preview, timing until the 1,000-row counts line is painted. (The rows are
    // drawn in parts: the counts and the first rows come at once, the rest in the background.)
    const previewMs = await timeInPage(importGuestsPage.showPreviewButton, 'click', {
      testId: 'import-counts',
      text: '1000 rows.',
    });
    // Then wait until all 1,000 rows are drawn, and note how long that took (no limit).
    const allStart = Date.now();
    await waitUntilDrawn(importGuestsPage.rows, 1000);
    const allDrawnMs = Date.now() - allStart + previewMs;

    // Act 2: tick off a row in the middle (one of the 500 new numbers), timing until the counts
    // line shows it skipped. Before: 500 to add, 500 to skip (their numbers are on the list).
    const tapMs = await timeInPage(importGuestsPage.tickBox(500), 'click', {
      testId: 'import-counts',
      text: 'To skip: 501.',
    });
    await expect(importGuestsPage.tickBox(500)).not.toBeChecked();

    // Assert: within the targets. The times are written to the report for comparison.
    test.info().annotations.push(
      { type: 'preview (ms)', description: String(Math.round(previewMs)) },
      {
        type: 'all 1,000 rows drawn (ms, no limit)',
        description: String(Math.round(allDrawnMs)),
      },
      { type: 'tap (ms)', description: String(Math.round(tapMs)) },
    );
    expect(previewMs, 'preview of 1,000 lines (FR-13-AC3)').toBeLessThan(3000);
    expect(tapMs, 'tick a row in a 1,000-row preview (NFR-08)').toBeLessThan(200);
  });

  test('NFR-08 with 1,000 guests the list filter reacts within 300 ms @regression @slow', async ({
    api,
    page,
    guestListPage,
    logIn,
    userA,
  }) => {
    test.slow();

    // Arrange: an event and 1,000 guests (the list size NFR-08 names), logged in, on the guest
    // list as it opens: all 1,000 counted, the first 50 cards drawn (the rest come as you scroll).
    const event = await api.createEvent(userA.accessToken, eventRow());
    await createGuests(api, userA.accessToken, 1000);
    await logIn(userA);
    await guestListPage.goto();
    await expect(guestListPage.count).toHaveText('1000 guests', { timeout: 30_000 });
    await expect(guestListPage.guestCards).toHaveCount(50);

    // Act 1: filter by the event (nobody is invited: the list empties) and back to all guests,
    // ROUNDS times, with the "mid-range phone" slowdown on while timing. Single timings on a
    // busy computer jump around (one run 160 ms, the next 800 ms), so the first round is a
    // warm-up that doesn't count and the middle value (median) of the others is used. Each round
    // starts from the list as it opens (50 cards drawn).
    const oneRound = async () => {
      await expect(guestListPage.guestCards).toHaveCount(50);
      const normalSpeed = await slowDownCpu(page);
      const times = await filterThereAndBack(guestListPage, event.id, '1000 guests');
      await normalSpeed();
      return times;
    };
    await oneRound(); // the warm-up round
    const toEventTimes: number[] = [];
    const toAllTimes: number[] = [];
    for (let round = 1; round <= ROUNDS; round += 1) {
      const { toEventMs, toAllMs } = await oneRound();
      toEventTimes.push(toEventMs);
      toAllTimes.push(toAllMs);
    }

    // Act 2 (reported only, risk K-61): scroll through all 1,000 cards first, then filter there
    // and back once. This is the slowest case: every drawn card has to be taken away.
    await guestListPage.scrollUntilDrawn(1000);
    const normalSpeed = await slowDownCpu(page);
    const afterScrolling = await filterThereAndBack(guestListPage, event.id, '1000 guests');
    await normalSpeed();

    // Assert: the middle values are within the 300 ms target. All the times are written to the
    // report.
    const list = (times: number[]) => times.map((ms) => Math.round(ms)).join(', ');
    test.info().annotations.push(
      { type: 'filter to event, each round (ms)', description: list(toEventTimes) },
      { type: 'filter to all 1,000, each round (ms)', description: list(toAllTimes) },
      {
        type: 'after scrolling through all 1,000: filter to event (ms, no limit)',
        description: String(Math.round(afterScrolling.toEventMs)),
      },
      {
        type: 'after scrolling through all 1,000: filter to all (ms, no limit)',
        description: String(Math.round(afterScrolling.toAllMs)),
      },
    );
    expect(median(toEventTimes), 'filter to one event, median (NFR-08)').toBeLessThan(300);
    expect(median(toAllTimes), 'filter back to all 1,000 guests, median (NFR-08)').toBeLessThan(
      300,
    );
  });

  test('NFR-09 with 2,000 guests every card can be reached by scrolling and the filter still works @regression @slow', async ({
    api,
    page,
    guestListPage,
    logIn,
    userA,
  }) => {
    test.slow();

    // Arrange: an event and 2,000 guests (the most one account should hold, NFR-09), logged in,
    // on the guest list, scrolled down until all 2,000 cards are drawn (every guest can be
    // reached); then the "mid-range phone" slowdown.
    const event = await api.createEvent(userA.accessToken, eventRow());
    await createGuests(api, userA.accessToken, 2000);
    await logIn(userA);
    await guestListPage.goto();
    await expect(guestListPage.count).toHaveText('2000 guests', { timeout: 30_000 });
    await guestListPage.scrollUntilDrawn(2000);
    const normalSpeed = await slowDownCpu(page);

    // Act: filter by the event and back to all guests (timed with the slowdown on), then scroll
    // through all 2,000 cards again (the list is drawn as you scroll, owner decision 2026-12-31).
    // The scrolling is at normal speed: with the slowdown on it took over 20 seconds, which only
    // risks the test's time limit, and it checks the 1-second scroll rounds more than the app.
    const { toEventMs, toAllMs } = await filterThereAndBack(guestListPage, event.id, '2000 guests');
    await normalSpeed();
    const allStart = Date.now();
    await guestListPage.scrollUntilDrawn(2000);
    const allDrawnMs = Date.now() - allStart;

    // Assert: all 2,000 cards can be reached again (checked above). NFR-08's 300 ms target is for
    // 1,000 guests, so these times have no limit: they are written to the report for comparison.
    test.info().annotations.push(
      { type: 'filter to event (ms, no limit)', description: String(Math.round(toEventMs)) },
      { type: 'filter to all 2,000 (ms, no limit)', description: String(Math.round(toAllMs)) },
      {
        type: 'scrolled through all 2,000 cards again, normal speed (ms, no limit)',
        description: String(Math.round(allDrawnMs)),
      },
    );
  });
});
