# Manual Test Cases: Template and Rules

Manual test cases live in this folder as Markdown files, one file per feature. They are written and reviewed in the **same pull request** as the code and automated tests for that feature, and linked to requirements in [../../docs/traceability.md](../../docs/traceability.md).

**When they are run (owner decision 2026-12-26):** from F3b on, new cases stay `Not run` when their feature merges and are run together in the system test cycle before release ([test-plan-v1.md](../../docs/test-plan-v1.md) section 4, risk R-16).

Related: [requirements.md](../../docs/requirements.md) · [test-strategy.md](../../docs/test-strategy.md) · [test-plan-v1.md](../../docs/test-plan-v1.md)

---

## 1. Files and feature codes

| File | Feature code | Covers |
| --- | --- | --- |
| `accounts.md` | `ACCOUNT` | F1: FR-01 to FR-04 |
| `events.md` | `EVENT` | F2: FR-05 to FR-07 |
| `guests.md` | `GUEST` | F3: FR-08 to FR-12 |
| `import.md` | `IMPORT` | F4: FR-13 to FR-17, AC-IMP-1 to 5 |
| `cards.md` | `CARD` | F5: FR-18 to FR-24 |
| `sending.md` | `SEND` | F6: FR-25 to FR-28 |
| `rsvp.md` | `RSVP` | F7: FR-29 to FR-32 |
| `headcount.md` | `HEADCOUNT` | F8: FR-33 to FR-34 |
| `security.md` | `SEC` | NFR-01 to NFR-07 |
| `performance.md` | `PERF` | NFR-08, NFR-09 |
| `languages.md` | `I18N` | NFR-10 |
| `mobile-pwa.md` | `PWA`, `COMPAT` | NFR-11, NFR-14 |
| `accessibility.md` | `A11Y` | NFR-12 |
| `reliability.md` | `REL` | NFR-13 |

A new feature gets a new file and a new code. Add both to this table and to the test plan.

## 2. Naming rules

- **ID format:** `TC-<FEATURE>-<NNN>`, three-digit number: `TC-GUEST-001`, `TC-IMPORT-027`.
- Numbers go up within each feature and are **never reused or renumbered**. If a case is no longer needed, set its status to `Withdrawn` and keep it.
- Gaps are fine (e.g. after a withdrawn case). Don't renumber to "tidy up": other documents and bug reports point to these IDs.
- **Title:** one line saying *what is done* and *what should happen*. Start with the condition or action.
  - Good: `Duplicate warning when phone is typed as 077 123 4567`
  - Good: `Wrong RSVP token shows "no longer valid" and no data`
  - Bad: `Test duplicates` (too vague), `Check guest page` (no expected outcome)
- **File names:** lowercase, words joined with hyphens, `.md`.
- **Requirement IDs:** use the exact IDs from requirements.md, down to the acceptance criterion (`FR-12-AC1`, not `FR-12`). NFRs use `NFR-xx`.
- **Ticket:** link to the GitHub issue the feature or bug came from, as `[#12](https://github.com/<owner>/<repo>/issues/12)`. Use `#TBD` until the repository exists.

## 3. Priority

| Priority | Meaning | When run |
| --- | --- | --- |
| **High** | Main flows, security, data correctness, anything that blocks a couple or leaks data | Every release, on all Tier 1 devices |
| **Medium** | Important variations, common edge cases, fallbacks | Every release, on at least one Tier 1 device |
| **Low** | Rare edge cases, cosmetic checks | System test cycle when time allows |

## 4. Status values

| Status | Meaning |
| --- | --- |
| `Not run` | Not yet executed in this cycle |
| `Pass` | Actual result matches expected result |
| `Fail` | Actual result differs. **Raise a GitHub issue** and put its number in *Actual result* |
| `Blocked` | Can't be executed (e.g. environment down, another bug blocks it). Say why |
| `Withdrawn` | No longer needed; kept for history |

## 5. Template

Copy everything between the lines into the feature file and fill it in. Fields marked *(optional)* may be left out.

---

```markdown
### TC-<FEATURE>-<NNN>: <Title>

| Field | Value |
| --- | --- |
| Requirement | FR-xx-ACn, FR-yy-ACm |
| Ticket | [#NN](https://github.com/<owner>/<repo>/issues/NN) |
| Priority | High / Medium / Low |
| Type *(optional)* | Happy path / Edge case / Negative / Security / Accessibility / Real device / Language |
| Devices *(optional)* | e.g. Tier 1 all; or "Chrome Android only" |
| Automated by *(optional)* | `tests/e2e/<file>.spec.ts` (full / partial / none). Explain why it's still manual if fully automated |

**Preconditions**
- <State before the test, e.g. "Logged in as User A", "Event 'Nimali & Kasun Wedding' exists with no guests">

**Test data**
- <Exact values: names, phone numbers, files, counts>

**Steps**
1. <One action per step>
2. <...>

**Expected result**
- <Observable outcome: what is shown, saved or sent. Per step if useful: "After step 3: ...">

**Actual result**
- <Filled during execution. For a failure: what happened + issue link>

**Status:** Not run · **Last run:** <date> · <build/version or preview URL> · <device + browser> · <tester>
```

---

## 6. Writing rules

1. **One behaviour per test case.** If the title needs "and" for two different outcomes, split it. (Several checks of the same outcome are fine.)
2. **Steps are actions; expected results are observations.** "Tap *Save*" is a step; "The guest appears in the list with phone +94771234567" is an expected result. Don't write "Verify…" as a step.
3. **Exact test data.** Write the exact name, number or file, not "a long name" or "an invalid number". Anyone should get the same result by following the case.
4. **Use the standard data sets** from [test-strategy.md](../../docs/test-strategy.md) section 7. Always include, where relevant:
   - **Sinhala names**, e.g. `සුනිල් පෙරේරා`, `ශ්‍රී ප්‍රියන්ත` (has *yansaya*/*rakaransaya*-style conjuncts)
   - **Tamil names**, e.g. `சுரேஷ் குமார்`, `கார்த்திகேயன் சிவராஜா`
   - **Phone formats:** `+94771234567`, `0771234567`, `077 123 4567`, `771234567`, and an overseas number like `+447911123456`
5. **Never use real personal data.** No real guest lists, real family names with real numbers, or screenshots showing them.
6. **WhatsApp safety rule.** Made-up numbers may belong to real people. In WhatsApp, press **Send** only to the tester's own number ("Message yourself") or the agreed helper's number. For other numbers, check the opened chat and text, then go back without sending.
7. **Secrets never go in test cases.** Refer to "User A (credentials in password manager / `.env.test`)", never the actual password or key.
8. **Cover all angles** for each feature file (use as a checklist):
   - [ ] Happy path
   - [ ] Edge cases: empty list, 1 guest, 500+ guests, longest allowed name, duplicates, Sinhala/Tamil text
   - [ ] Negative cases: invalid input, wrong file type, oversized file, wrong token, expired link
   - [ ] Security: other user's data (change ids in URL), public link without token, `<script>` in name fields
   - [ ] Real device: WhatsApp, share sheet, contact picker, PWA install, as relevant
   - [ ] Languages: the screen in සිංහල, தமிழ் and English
   - [ ] Accessibility: keyboard only; screen reader on key screens
9. **Prefer automation.** If a case can be fully automated, it should be (see test strategy section 5). Keep it here as manual only if it needs a real device, a third-party app or human judgement, and say why in *Automated by*.
10. **Update traceability.** Every new case ID goes into the matching row(s) of [traceability.md](../../docs/traceability.md) in the same pull request.

## 7. Feature file layout

Each feature file follows this outline:

```markdown
# Manual test cases: <Feature name> (F<n>)

Requirements: FR-xx to FR-yy · Feature code: <CODE>

## Scope notes
<Anything a tester should know: which parts are automated, which devices matter.>

## Test cases
### TC-<CODE>-001: ...
### TC-<CODE>-002: ...

## Execution log
| Cycle | Date | Build / URL | Tester | Device(s) | Run | Pass | Fail | Blocked | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
```

## 8. Example (illustrative only)

This example shows the format. The ticket and automated file don't exist yet.

---

### TC-GUEST-010: Duplicate warning when phone is typed as 077 123 4567

| Field | Value |
| --- | --- |
| Requirement | FR-12-AC1, FR-08-AC3 |
| Ticket | #TBD |
| Priority | High |
| Type | Edge case |
| Devices | Tier 1 all |
| Automated by | `tests/e2e/guests-duplicates.spec.ts` (partial: same check on emulated devices). Kept manual to check the warning layout and Sinhala text on real phones |

**Preconditions**
- Logged in as User A.
- Event "Nimali & Kasun Wedding" exists.
- Guest list contains one guest: `සුනිල් පෙරේරා`, phone `+94771234567`.
- App language: සිංහල.

**Test data**
- New guest name: `සුනිල් අයියා`
- New guest phone: `077 123 4567` (same number, different format, with spaces)

**Steps**
1. Open **Guests**.
2. Tap **Add guest**.
3. Enter name `සුනිල් අයියා`.
4. Enter phone `077 123 4567`.
5. Tap **Save**.

**Expected result**
- After step 5: a duplicate warning appears, showing the existing guest `සුනිල් පෙරේරා` with `+94771234567`.
- The warning offers four choices: *Keep existing*, *Replace with new*, *Merge*, *Keep both* (FR-12-AC2).
- The warning text is in Sinhala, fully visible, with no "□" boxes or cut-off text at 360 px width.
- The guest list still shows only one guest (nothing saved until a choice is made).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

## 9. Exploratory testing session notes

Exploratory sessions are time-boxed (30–90 minutes) with a *charter* (a mission). Record them at the end of the feature file:

```markdown
### Session ES-<CODE>-<NN>: <Charter>

| Field | Value |
| --- | --- |
| Charter | e.g. "Explore import with messy real-world lists to find parsing and duplicate problems" |
| Requirements touched | FR-13, FR-14, FR-12 |
| Date / duration | 2027-01-10 / 60 min |
| Build / device | <preview URL> / Galaxy A15, Chrome |
| Tester | |

**Areas covered:** <what was tried>
**Bugs raised:** #NN, #NN
**Questions / ideas:** <unclear behaviour, new test case ideas>
**New test cases added:** TC-IMPORT-031, ...
```
