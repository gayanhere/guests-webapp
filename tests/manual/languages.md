# Manual test cases: Languages (NFR-10)

Requirements: NFR-10 · Feature code: I18N

## Scope notes

- Automated tests ([tests/e2e/home.spec.ts](../e2e/home.spec.ts), [src/locales/locales.test.ts](../../src/locales/locales.test.ts)) already check switching, remembering, automatic detection and that every text exists in all three languages, on **emulated** devices.
- These manual cases cover what emulation can't judge: how Sinhala and Tamil **look** on real phones, and the phone's **real** language setting.
- Until Cloudflare preview links exist (issue #1 Part 1b), open the app from a phone on the same Wi-Fi as the laptop: run `npm run dev -- --host` and open the "Network" address it prints (e.g. `http://192.168.1.20:5173`).
- Sinhala and Tamil wording is **draft** until native-speaker review (exit criterion X-09).

## Test cases

### TC-I18N-001: Sinhala and Tamil text renders correctly on real phones

| Field | Value |
| --- | --- |
| Requirement | NFR-10 |
| Ticket | [#1](https://github.com/gayanhere/guests-webapp/issues/1) |
| Priority | High |
| Type | Real device, Language |
| Devices | Tier 1: Samsung (Chrome, Samsung Internet), Redmi (Chrome), iPhone (Safari) |
| Automated by | `tests/e2e/home.spec.ts` (partial: checks the right text appears, not how it looks) |

**Preconditions**
- App open on the phone (see scope notes).

**Test data**
- Expected Sinhala title: `මංගල ආරාධනා`
- Expected Tamil title: `திருமண அழைப்பிதழ்கள்`

**Steps**
1. Tap **සිංහල**.
2. Read the title and the paragraph below it.
3. Tap **தமிழ்**.
4. Read the title and the paragraph below it.
5. Rotate the phone to landscape and back.

**Expected result**
- After step 2: Sinhala letters are joined correctly (e.g. **ද්ග** in පුද්ගලික and **ත්ත** in අමුත්තන්ට), vowel signs sit in the right place, no "□" boxes, no letters cut off at the top or bottom.
- After step 4: same for Tamil (e.g. **ழ்** in அழைப்பிதழ்கள், **ஹோ** in ஹோட்டலுக்கான).
- After step 5: text wraps neatly, no sideways scrolling.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-I18N-002: App picks the phone's language on the first visit

| Field | Value |
| --- | --- |
| Requirement | NFR-10 |
| Ticket | [#1](https://github.com/gayanhere/guests-webapp/issues/1) |
| Priority | Medium |
| Type | Real device, Language |
| Devices | Samsung (Chrome), iPhone (Safari) |
| Automated by | `tests/e2e/home.spec.ts` (partial: emulated browser language only) |

**Preconditions**
- The app has never been opened in this browser, or its site data is cleared (Chrome: ⋮ → Settings → Site settings → All sites → the app → Clear & reset; iPhone: Settings → Safari → Advanced → Website Data → remove the app).

**Test data**
- Phone language set to **සිංහල (ශ්‍රී ලංකාව)**, then **தமிழ் (இலங்கை)**, then **Français**.

**Steps**
1. Set the phone language to Sinhala (Android: Settings → General management → Language; iPhone: Settings → General → Language & Region).
2. Clear the app's site data, then open the app.
3. Repeat steps 1–2 with Tamil.
4. Repeat steps 1–2 with French.
5. Set the phone back to your usual language.

**Expected result**
- After step 2: the page opens in Sinhala, with the **සිංහල** button filled in.
- After step 3: the page opens in Tamil, with the **தமிழ்** button filled in.
- After step 4: the page opens in **English** (French isn't supported), with the **English** button filled in.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-I18N-003: Chosen language is remembered after closing the browser

| Field | Value |
| --- | --- |
| Requirement | NFR-10 |
| Ticket | [#1](https://github.com/gayanhere/guests-webapp/issues/1) |
| Priority | Medium |
| Type | Real device |
| Devices | Any one Tier 1 phone |
| Automated by | `tests/e2e/home.spec.ts` (partial: page reload, not a full browser restart) |

**Preconditions**
- App open on the phone in English.

**Test data**
- None.

**Steps**
1. Tap **தமிழ்**.
2. Close the browser completely (swipe it away from recent apps).
3. Open the browser and the app again.

**Expected result**
- After step 3: the page opens in Tamil without tapping anything.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

## Execution log

| Cycle | Date | Build / URL | Tester | Device(s) | Run | Pass | Fail | Blocked | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
