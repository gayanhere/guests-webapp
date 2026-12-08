# Manual test cases: Accessibility (NFR-12)

Requirements: NFR-12 · Feature code: A11Y

## Scope notes

- Automated axe scans ([tests/e2e/home.spec.ts](../e2e/home.spec.ts)) check every page in every language for serious and critical WCAG problems.
- axe can't judge what a screen reader actually **says** or whether keyboard use **feels** right, so these are checked manually.
- How to turn screen readers on: Android **TalkBack**: Settings → Accessibility → TalkBack. iPhone **VoiceOver**: Settings → Accessibility → VoiceOver (or triple-click the side button if set up). Swipe right to move to the next item; double-tap to activate.

## Test cases

### TC-A11Y-001: Screen reader announces the language switch correctly

| Field | Value |
| --- | --- |
| Requirement | NFR-12, NFR-10 |
| Ticket | [#1](https://github.com/gayanhere/guests-webapp/issues/1) |
| Priority | High |
| Type | Accessibility, Real device |
| Devices | Samsung (Chrome + TalkBack), iPhone (Safari + VoiceOver) |
| Automated by | `tests/e2e/home.spec.ts` (partial: axe checks labels exist, not how they sound) |

**Preconditions**
- App open on the phone in English. Screen reader turned on.

**Test data**
- None.

**Steps**
1. Swipe right through the page from the top until you reach the language buttons.
2. Move onto the **English** button.
3. Move onto the **සිංහල** button and double-tap it.
4. Swipe back to the top and through the page again.

**Expected result**
- After step 1: the reader reads the title, the paragraph, then announces a group called "Language".
- After step 2: it says "English, button, selected" (or "pressed"; wording varies by phone).
- After step 3: it says the Sinhala button is now selected.
- After step 4: the Sinhala title and paragraph are read in a **Sinhala voice** if one is installed. If no Sinhala voice is installed, note what happens (expected: the phone either skips or spells the text; it must not crash or freeze).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-A11Y-002: Language switch works with the keyboard only

| Field | Value |
| --- | --- |
| Requirement | NFR-12 |
| Ticket | [#1](https://github.com/gayanhere/guests-webapp/issues/1) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Windows laptop: Chrome, Edge |
| Automated by | None yet |

**Preconditions**
- App open on the laptop in English. Don't use the mouse.

**Test data**
- None.

**Steps**
1. Press **Tab** until a language button is highlighted.
2. Keep pressing **Tab** through all three buttons.
3. On **தமிழ்**, press **Enter**.
4. Press **Tab** once more, then **Shift+Tab** to go back.
5. On **English**, press **Space**.

**Expected result**
- After steps 1–2: each button gets a clearly visible **blue outline** in turn; the order is සිංහල → தமிழ் → English.
- After step 3: the page switches to Tamil.
- After step 4: focus moves forward and back without getting stuck.
- After step 5: the page switches to English.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

## Execution log

| Cycle | Date | Build / URL | Tester | Device(s) | Run | Pass | Fail | Blocked | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
