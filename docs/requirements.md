# Requirements: Wedding Invitation Web App (v1)

| Item | Value |
| --- | --- |
| Document | Requirements specification |
| Version | 0.10 |
| Date | 2026-12-30 |
| Status | Reviewed by owner |
| Related docs | [architecture.md](architecture.md), [test-strategy.md](test-strategy.md), [test-plan-v1.md](test-plan-v1.md), [traceability.md](traceability.md) |

---

## 1. How to read this document

- **FR-xx** = Functional Requirement (what the app does). **NFR-xx** = Non-Functional Requirement (how well it does it: security, speed, languages, and so on).
- Each FR has:
  - a **user story**: who wants it, what they want, and why;
  - a **priority**: *Must* (v1 cannot ship without it) or *Should* (important, but v1 can ship with a known gap if needed);
  - **acceptance criteria (AC)** in Given / When / Then form, numbered `FR-xx-AC1`, `FR-xx-AC2` and so on. Every AC must be checkable by a test, manual or automated.
- Manual test cases (`TC-<FEATURE>-<n>`) and automated test files link back to these IDs in [traceability.md](traceability.md).
- Requirement IDs are **never reused or renumbered**. If a requirement is dropped, mark it *Withdrawn* and keep the ID.

## 2. Product summary

Sri Lankan couples use this web app (a PWA, not a store app) to:

1. import their guest list (typing, pasting, files, phone contacts, or links shared with family);
2. upload their own invitation card design and generate a personalised copy for every guest, with the guest's name placed on the card in Sinhala, Tamil or English;
3. send cards through a guided WhatsApp queue (one tap per guest), the phone's share button, or automatic email;
4. collect RSVPs through a private link per guest;
5. get an accurate headcount (adults, children, drivers, meals) for the hotel.

## 3. Users (actors)

| Actor | Description | Logs in? |
| --- | --- | --- |
| **Couple** (account owner) | Bride, groom, or a parent managing the wedding. Owns events, guests and cards. | Yes |
| **Family contributor** | A relative who receives an "add guests" link and adds names to the couple's list. | No (uses a secret link) |
| **Guest** | Person invited. Opens their personal RSVP link and replies. | No (uses a secret link) |
| **System** | Background jobs and Edge Functions (sending email, cleanup). | n/a |

## 4. Glossary

| Term | Meaning |
| --- | --- |
| **Event** | One function, such as the wedding (poruwa ceremony) or the homecoming. A couple can have several. |
| **Guest entry** | One row in the guest list: a person, or a family invited together (e.g. "Mr & Mrs Perera"). |
| **Household group** | Several guest entries who live together. One member is the **main contact**, who receives the card and answers the RSVP for the household. |
| **Tag** | A label on a guest saying which event(s) they are invited to: `wedding`, `homecoming`, or both. |
| **Greeting option** | How the card addresses the guest: *you* (single person), *both of you* (couple) or *whole family*. |
| **Card template** | The couple's uploaded card design (JPG/PNG/PDF) with the marked name area. |
| **Token** | A long random secret string inside a public link (RSVP or "add guests"). Whoever has the link can use it, so it must be impossible to guess. |
| **WhatsApp queue** | A screen that shows guests one by one; one tap opens WhatsApp with that guest's chat and a pre-filled message. |
| **wa.me link** | WhatsApp's official "click to chat" link (`https://wa.me/94771234567?text=...`). |
| **Web Share API** | The phone's built-in "Share" sheet, opened from the browser. |
| **RLS** | Row Level Security: database rules that let each user see only their own rows. |

---

## 5. Functional requirements

### F1. Accounts

#### FR-01 Sign up and log in with Google (Must)
**Story:** As a couple, I want to sign in with my Google account so that I don't need another password.

- **AC1** Given I am on the login page, when I tap "Continue with Google" and approve, then I am logged in and land on my events dashboard.
- **AC2** Given I used Google for the first time, when login completes, then a new account is created automatically.
- **AC3** Given I cancel the Google pop-up, when I return to the app, then I am still logged out and see a friendly message (no error page).

*Note (owner decision 2026-12-22):* Google's sign-in screen opens in the same tab, not in a pop-up, because phones often block pop-ups. "Cancel the Google pop-up" means pressing Cancel or Back on that screen.

#### FR-02 Sign up and log in with email (Must)
**Story:** As a couple without (or not wanting to use) Google, I want to sign up with my email so that I can still use the app.

- **AC1** Given I enter a valid email and a password of at least 8 characters, when I sign up, then I receive a confirmation email and cannot use the account until I confirm.
- **AC2** Given I have confirmed my email, when I log in with the correct password, then I reach my dashboard.
- **AC3** Given I enter a wrong password, when I submit, then I see "Email or password is incorrect" and the message does not reveal whether the email exists.
- **AC4** Given I forgot my password, when I request a reset, then I receive a reset link that expires within 1 hour and works only once.
- **AC5** Given many failed login attempts come from the same internet address (IP), then further attempts are slowed or blocked for a period, and every attempt needs a fresh CAPTCHA (see NFR-05). *(Reworded 2026-12-22, owner decision: Supabase limits login attempts per internet address, not per email, so "5 failures in 15 minutes per email" can't be set. The CAPTCHA stops automated guessing from many addresses.)*

#### FR-03 Log out (Must)
**Story:** As a couple, I want to log out so that nobody else using my phone or a shared computer can see my guest list.

- **AC1** Given I am logged in, when I tap "Log out", then I return to the login page and my session is removed from the browser.
- **AC2** Given I have logged out, when I press the browser Back button or open a saved app URL, then I see the login page, not my data.

#### FR-04 Delete account and all data (Must)
**Story:** As a couple, I want to delete my account and everything in it so that my family's personal data does not stay online after the wedding.

- **AC1** Given I am in Settings, when I choose "Delete my account", then I must type a confirmation word (e.g. `DELETE`) before the button works.
- **AC2** Given I confirm, then all my events, guests, households, tags, card templates, generated cards, uploaded files, share links, RSVPs and send history are permanently deleted, and my login is removed.
- **AC3** Given deletion completed, when anyone opens an old RSVP or "add guests" link from my events, then they see a "This link is no longer valid" page with no data.
- **AC4** Given deletion completed, then I receive a confirmation email saying the deletion is done (no guest data in the email).
- **AC5** Given deletion fails part-way, then the system retries, and no partial data stays accessible through the app.

---

### F2. Events

#### FR-05 Create an event (Must)
**Story:** As a couple, I want to create an event (wedding or homecoming) so that I can invite guests and count RSVPs for it.

- **AC1** Given I am logged in, when I create an event with: type (wedding / homecoming), title, date, start time, venue name, venue address, optional map link and optional RSVP deadline, then the event appears in my events list.
- **AC2** Given a required field (type, title, date, venue name) is empty, when I save, then the field is highlighted with a clear message and nothing is saved.
- **AC3** Given I enter a map link, then only `https://` links are accepted.
- **AC4** Given I enter the title or venue in Sinhala or Tamil, then it is saved and shown correctly.

#### FR-06 Edit an event (Must)
**Story:** As a couple, I want to edit an event so that I can fix mistakes or update the venue or time.

- **AC1** Given an existing event, when I change any field and save, then the new values are shown in the app and on all RSVP pages for that event.
- **AC2** Given guests have already replied, when I change the date or time, then I see a warning that guests who already received cards will see the new details on their RSVP page, but the card image they received will not change.

#### FR-07 Delete an event (Must)
**Story:** As a couple, I want to delete an event I no longer need.

- **AC1** Given an event, when I choose Delete, then I must confirm in a dialog that shows how many guests and RSVPs will be removed.
- **AC2** Given I confirm, then the event, its RSVPs, generated cards and send history are deleted. Guests tagged only for that event stay in my guest list without that tag (they are not deleted).
- **AC3** Given an event is deleted, then its RSVP links show "This link is no longer valid".

---

### F3. Guests

#### FR-08 Add, edit and delete a guest manually (Must)
**Story:** As a couple, I want to add guests one by one so that I can build my list.

- **AC1** Given I am on the guest list, when I add a guest with a name (required) and optional phone, email, household and tags, then the guest appears in the list.
- **AC2** Given a name in Sinhala (e.g. `සුනිල් පෙරේරා`), Tamil (e.g. `சுரேஷ் குமார்`) or English, then it is saved and displayed exactly as typed.
- **AC3** Given a phone number in any of these forms: `0771234567`, `077 123 4567`, `+94771234567`, `94771234567`, then it is stored in one standard form (`+94771234567`). Overseas numbers starting with `+` are kept as entered (spaces removed).
- **AC4** Given an invalid phone number (wrong length, letters), when I save, then I see a clear message and the guest is not saved.
- **AC5** Given an invalid email format, when I save, then I see a clear message.
- **AC6** Given an existing guest, when I edit or delete them (with confirmation), then the change is saved, and a deleted guest's RSVP link stops working.
- **AC7** Given a name up to 100 characters, then it is accepted. Longer names are rejected with a message.

*Note (owner decision 2026-12-22, F3a):* Sri Lankan numbers must be **mobile** numbers (`07X`, 10 digits); landlines (`011…`, `081…`) are refused with a message, because they can't receive WhatsApp. Also accepted for AC3: hyphens, dots and brackets, a lost leading 0 (`771234567`, as Excel stores numbers), and `0094…` for `+94…`.

#### FR-09 Household groups (Must)
**Story:** As a couple, I want to group family members into a household so that one card and one RSVP covers the whole family.

- **AC1** Given several guest entries, when I group them into a household and choose one main contact, then the list shows them together under the household name.
- **AC2** Given a household, then only the main contact appears in the sending queue and receives a card and RSVP link.
- **AC3** Given the main contact replies to the RSVP, then the household's adult/children counts come from that reply.
- **AC4** Given I remove the main contact from the household, then I must choose a new main contact before saving.
- **AC5** Given a guest entry, then it can belong to at most one household.

*Note (owner decision 2026-12-24, F3b):* a guest who is the main contact of a household with other members **can't be deleted** until a new main contact is chosen: the delete dialog says so and links to the household. If they are the only member, the household is deleted with them. Deleting a household keeps its guests. A household name is required, at most 100 characters (see Q14).

*Note (owner decisions 2026-12-26, F3b screens, risks K-47):*
- On the guest list a household is sorted **among the guests by its name**, with the main contact first inside it.
- A guest is **added** to an existing household on that guest's Edit page (the "Household" list), or by making a new household from ticked guests. "Edit household" can only take members **out**. Adding several guests to an existing household at once is not offered in v1.
- A main contact's household is **locked** on their guest form (shown as text with an "Edit household" link).
- "Make a household" starts with **no main contact chosen**; the couple must pick one.

#### FR-10 Event tags (Must)
**Story:** As a couple, I want to tag guests as `wedding`, `homecoming` or both so that each guest is invited only to the right events.

- **AC1** Given a guest, when I set tags, then the guest appears in the sending queue and headcount only for the tagged events.
- **AC2** Given I select many guests, when I apply or remove a tag in bulk, then all selected guests are updated in one action.
- **AC3** Given I filter the guest list by tag, then only guests with that tag are shown, with a count.

*Note (owner decision 2026-12-26, F3b, risks K-46):* in Select mode, a ticked guest that the "Show" filter hides is **left out** of a bulk change (applies to AC2 and FR-11-AC1).

#### FR-11 Greeting option (Must)
**Story:** As a couple, I want to choose how each guest is addressed (you / both of you / whole family) so that the card and message wording is correct.

- **AC1** Given I select many guests, when I set a greeting option in bulk, then all selected guests get it.
- **AC2** Given a guest with the bulk greeting, when I change only that guest's greeting, then the override is kept even if I later apply a different bulk greeting to a group that guest is not selected in.
- **AC3** Given a guest has an override, then the list shows a small marker so I can see it differs from the default.
- **AC4** Given the greeting option, then the card text and the WhatsApp/email message use the matching wording in the chosen language (Sinhala, Tamil or English).
- **AC5** Given a new guest, then the default greeting is *you*, unless they are added to a household, in which case it is *whole family*.

*Note (owner decisions 2026-12-24, F3b):*
- The three choices are labelled **You**, **Both of you** and **Whole family** in English (Sinhala and Tamil labels are drafts for native review).
- A guest has their **own greeting** (the marker of AC3) when the couple chose it on that guest's own form.
- A bulk greeting (AC1) also changes ticked guests that have their own greeting. The app warns with their number first, and they lose the marker. Guests who are not ticked are never changed (AC2).
- Joining a household switches the greeting to *whole family*, and leaving switches it back to *you*, unless the guest has their own greeting.
- *(owner decision 2026-12-26, risks K-46)* A guest with their own greeting gets a **"Use the automatic greeting"** button on their form, which removes the marker and gives back the default.

#### FR-12 Duplicate detection by phone number (Must)
**Story:** As a couple, I want the app to warn me about duplicate phone numbers so that no one gets two invitations.

- **AC1** Given a guest with `+94771234567` exists, when I add another guest with `077 123 4567`, then I see a duplicate warning showing the existing guest's name.
- **AC2** Given a duplicate warning, then I can choose: *Keep existing*, *Replace with new*, *Merge* (combine fields, choosing which value wins), or *Keep both* (e.g. two family members sharing one phone).
- **AC3** Given guests without a phone number, then no duplicate check by phone is made (names alone are not treated as duplicates, but similar names are shown as a hint).
- **AC4** Given an import (F4), then duplicate detection works across the imported rows themselves and against the existing list.

*Note (owner decisions 2026-12-27, F3c):*
- The check runs in the browser when **Save** is pressed, against the guest list read fresh from the database. The number is never sent to the server in a web address, because web addresses end up in the server's request logs (security rule 7).
- On **Add a guest**, AC2's choices work like this:
  - **Keep existing** adds nothing.
  - **Replace with new** writes the typed details onto the guest already on the list (no second guest).
  - **Merge** shows only the details that differ and saves the result onto the guest already on the list. It starts with the existing value (or the typed one where the existing guest has none), and with *both* sets of events, so no one loses an invitation.
  - **Keep both** adds the new guest.
  - **Go back** returns to the form with everything typed. With several guests on one number, Replace and Merge ask which one.
  - A household's main contact stays in their household (FR-09-AC4).
- On **Edit guest**, only a **changed** number is checked. The warning names the other guest (with a link to open them) and offers **Keep both** or **Go back**. Merging two guests who are both already saved is not in v1 (risks K-49).
- "Similar names" (AC3) means the same words ignoring capitals, extra spaces, punctuation and word order, or at most 2 letters different when both names have 6 or more letters. Up to 3 are shown under the name box as a hint; it never stops saving.

---

### F4. Import

Common rules for every import method (apply to FR-13 to FR-17):

- **AC-IMP-1** Before saving, I see a **preview** with each row's name, phone, detected problems (invalid phone, missing name) and duplicates.
- **AC-IMP-2** I can fix or untick rows in the preview, then confirm. Nothing is saved until I confirm.
- **AC-IMP-3** After import, I see a summary: *X added, Y merged, Z skipped*.
- **AC-IMP-4** I can choose the tags and greeting to apply to all imported rows.
- **AC-IMP-5** Sinhala and Tamil text in imported data is kept correctly (UTF-8).

*Note (owner decisions 2026-12-29, F4a):*
- F4 is built in three parts: F4a paste a list and the preview screen shared by every method (FR-13), F4b files and phone contacts (FR-14 to FR-16), F4c the family "add guests" link (FR-17).
- **A row whose number is already on the list** (FR-12-AC4) starts as **Skip**. In that row the couple can switch it to **Merge** or **Keep both**.
- **Merge in an import only adds:** the guest already on the list gets the import's events, and the imported email only if they have none. Their name, phone, household and greeting are never changed.
- **The same number twice in one import:** the later row starts unticked, marked "same number as row N". Ticking it again keeps both.
- **A row with a phone number that isn't valid** blocks Import until the number is corrected in the row or the row is unticked. Nothing is dropped silently.
- One import holds at most 1,000 rows (the paste size of FR-13-AC3). The whole import is saved in one step: if anything is refused, nothing is saved and the preview stays on screen.

#### FR-13 Paste a list (Must)
**Story:** As a couple, I want to paste a list (e.g. from WhatsApp notes or a document) so that I can add many guests quickly.

- **AC1** Given text with one guest per line in the form `Name, phone` or `Name phone` or `Name` only, when I paste it, then each line becomes a preview row with the name and phone separated correctly.
- **AC2** Given empty lines or extra spaces, then they are ignored.
- **AC3** Given a paste of up to 1,000 lines, then the preview appears within 3 seconds on a mid-range phone.

#### FR-14 CSV / Excel upload (Must)
**Story:** As a couple, I want to upload a CSV or Excel file so that I can reuse a list I already made.

- **AC1** Given a `.csv` or `.xlsx` file up to 5 MB, when I upload it, then I can map columns (name, phone, email, household, tag) to the app's fields.
- **AC2** Given a file of another type (e.g. `.exe`, `.docx`) or over 5 MB, then it is rejected with a clear message.
- **AC3** Given an Excel file that stores phone numbers as numbers (losing the leading 0, e.g. `771234567`), then the app still recognises them as Sri Lankan mobile numbers.
- **AC4** Given a file with a header row, then the app suggests column mapping automatically.
- **AC5** A downloadable sample CSV template is offered.

*Note (owner decisions 2026-12-30, F4b):*
- **Household column:** rows with the same household name (ignoring capitals and extra spaces) go into one household. If the couple already has a household with that name, the new guests join it and its main contact stays; otherwise a new household is made and the first such row becomes its main contact. Guests added into a household are greeted "Whole family" (the FR-11-AC5 rule); a row merged into a guest already on the list never changes that guest's household.
- **Event column:** names are matched to the couple's events ignoring capitals and spaces, and added to that row on top of "Invite everyone imported to". A name that matches no event is shown as a note on the row and ignored; it does not block Import.
- **Sample CSV:** the header row plus two example rows (a Sinhala and a Tamil name) with the phone written as `07X XXX XXXX`. That is not a valid number, so importing the sample by mistake is blocked until those rows are deleted or unticked (no made-up number that might belong to a real person).
- **Excel files** are read with the read-excel-file library (see architecture section 6.2). Old `.xls` files are not supported: save them as `.xlsx` or CSV.

#### FR-15 .vcf (contact card) upload (Must)
**Story:** As a couple, I want to upload contacts exported from my phone (`.vcf`) so that I don't retype them.

- **AC1** Given a `.vcf` file with one or many contacts (vCard 2.1, 3.0 or 4.0), then each contact's name and phone numbers appear in the preview.
- **AC2** Given a contact with several phone numbers, then I can choose which one to use (mobile is pre-selected).
- **AC3** Given contact photos or other fields in the file, then they are ignored and not stored.

#### FR-16 Android contact picker (Should)
**Story:** As a couple on Android, I want to pick contacts straight from my phone so that adding guests is fast.

- **AC1** Given I use Chrome on Android (where the Contact Picker API is supported), then I see "Pick from contacts"; tapping it opens the phone's contact picker and selected contacts go to the preview.
- **AC2** Given a browser that doesn't support it (e.g. iPhone Safari, desktop), then the button is hidden and the `.vcf` upload is suggested instead.
- **AC3** The app only receives the contacts I select, never my whole address book.

#### FR-17 Family "add guests" share link (Must)
**Story:** As a couple, I want to send relatives a link where they can add their side's guests so that I don't have to collect lists by hand.

- **AC1** Given an event set, when I create an "add guests" link, then the app generates a link with a long random token, an optional label (e.g. "Amma's side") and an expiry (default 14 days, maximum 60 days).
- **AC2** Given a family contributor opens the link, then they can add guests (name, phone, optional household and note) without logging in, after passing a CAPTCHA.
- **AC3** The contributor **cannot see** the couple's existing guest list or other contributors' entries; they only see what they added in their own session.
- **AC4** Given contributors submit guests, then the entries go to a **"Pending review"** list for the couple, marked with the link label. They are not added to the main list until the couple approves.
- **AC5** Given pending entries, then duplicates (against the main list and other pending entries) are flagged, and the couple can approve, merge or reject each entry, or approve all non-duplicates at once.
- **AC6** Given I revoke the link or it expires, when anyone opens it, then they see "This link is no longer valid".
- **AC7** Given a wrong or made-up token, then the page shows the same "no longer valid" message and reveals no data.
- **AC8** A contributor can submit at most 300 entries per link per day (protects against spam).

---

### F5. Cards

#### FR-18 Upload card template (Must)
**Story:** As a couple, I want to upload my card design so that the app can place each guest's name on it.

- **AC1** Given a JPG, PNG or PDF file up to 10 MB, when I upload it, then it is stored privately and shown as a preview.
- **AC2** Given a PDF with several pages, then I choose which page holds the name (the other pages are kept unchanged in PDF output).
- **AC3** Given another file type, a file renamed to look like an image (e.g. `virus.exe` renamed to `card.jpg`), or a file over 10 MB, then it is rejected with a clear message.
- **AC4** Given an image smaller than 1000 px on its shortest side, then I see a warning that the printed or zoomed card may look blurry (I can still continue).

#### FR-19 Mark the name area (Must)
**Story:** As a couple, I want to draw a box where the name goes so that names appear in the right place.

- **AC1** Given a template, when I drag on the preview, then a rectangle shows where the name goes, and I can move and resize it by touch and mouse.
- **AC2** Given the box is set, then I can set horizontal alignment (left / centre / right).
- **AC3** Given I can optionally mark a second box for the greeting line (e.g. "and family"), then it follows the greeting option from FR-11.
- **AC4** The box position is saved relative to the card size, so it stays correct at any zoom level.

#### FR-20 Font, size and colour (Must)
**Story:** As a couple, I want to choose the font, size and colour so that the name matches my card design.

- **AC1** I can choose from bundled fonts that support each script: at least Noto Sans Sinhala, Noto Sans Tamil, and two English fonts (one serif, one script-style).
- **AC2** I can set the font size and colour (colour picker plus hex value).
- **AC3** Given a long name that doesn't fit the box at the chosen size, then the text shrinks automatically to fit, down to a minimum size; below that, the guest is flagged "Name too long" in the preview list.

#### FR-21 Sinhala, Tamil and English on cards (Must)
**Story:** As a couple, I want names written in Sinhala, Tamil or English so that each guest sees their name in the right language.

- **AC1** Given a guest's name in Sinhala or Tamil, then it is drawn with correct letter shaping (vowel signs, conjuncts and *yansaya*/*rakaransaya* rendered correctly, no empty boxes "□").
- **AC2** Given a name in a mixed script (e.g. English name, Sinhala greeting), then each part uses a font that supports it.
- **AC3** I choose the card language per event (Sinhala / Tamil / English) for the greeting wording.

#### FR-22 Preview (Must)
**Story:** As a couple, I want to preview cards before generating them all so that I can catch layout problems early.

- **AC1** Given a template with name area set, then I can preview with any guest from my list, and with test names (shortest, longest, Sinhala, Tamil).
- **AC2** The preview matches the generated output exactly (same position, font and size).

#### FR-23 Generate one card per guest (Must)
**Story:** As a couple, I want a personalised card for every invited guest so that each guest gets their own card.

- **AC1** Given an event and template, when I click Generate, then one card is created for every guest tagged for that event (main contacts only for households), in the same format as the template (image → PNG/JPG, PDF → PDF).
- **AC2** Generation happens in the browser (no guest names are sent to a server for this step).
- **AC3** I see a progress bar (`120 / 350`) and can cancel.
- **AC4** Given 500 guests, then generation finishes without the browser crashing on a mid-range Android phone (see NFR-08 for time targets).
- **AC5** Given I edit a guest or the template after generating, then the affected cards are marked "Needs regenerating".

#### FR-24 Download ZIP (Must)
**Story:** As a couple, I want to download all cards as a ZIP so that I can keep them or send them another way.

- **AC1** Given generated cards, when I click "Download ZIP", then I get one ZIP file with one card per guest.
- **AC2** File names are safe and readable: `<number>-<name>.<ext>`, with Sinhala/Tamil names kept where the operating system supports them, and characters like `/ \ : * ? " < > |` removed.
- **AC3** Two guests with the same name get different file names (the number prefix keeps them apart).

---

### F6. Sending

#### FR-25 Guided WhatsApp queue (Must)
**Story:** As a couple, I want to send invitations through WhatsApp one guest at a time with a single tap each, so that sending 300 invites is fast but still comes from my own WhatsApp.

- **AC1** Given an event with generated cards, when I open the WhatsApp queue, then I see the next unsent guest (name, phone, greeting) and a big "Send on WhatsApp" button.
- **AC2** When I tap it, then WhatsApp opens via a `wa.me` link to that guest's number with a pre-filled message in the event language, containing the greeting and the guest's personal RSVP link (which shows the card).
- **AC3** When I come back to the app, then the guest is marked **Sent (WhatsApp)** with the time, and the next guest is shown. I can also mark "Skip" or "Not sent".
- **AC4** The app never sends WhatsApp messages by itself, never controls WhatsApp Web, and never asks for WhatsApp login details (see NFR-03 / security rule 8).
- **AC5** Guests without a phone number are not in the queue; they are listed separately ("Needs email or share").
- **AC6** I can leave the queue and resume later from where I stopped.

> **Note for testers:** a `wa.me` link can carry text and a link but **not an image**. The card image is seen by opening the RSVP link, or sent with the share button (FR-26).

#### FR-26 Share button (Must)
**Story:** As a couple, I want to share a guest's card image through my phone's share menu so that I can send the actual image on WhatsApp, Viber, Messenger or anything else.

- **AC1** Given a phone/browser that supports sharing files (Web Share API Level 2), when I tap "Share" on a guest, then the phone's share sheet opens with the card image and the message text.
- **AC2** Given a browser that can't share files, then the button falls back to sharing the text and RSVP link only, or downloading the card.
- **AC3** After sharing, I can mark the guest as **Sent (Shared)**.

#### FR-27 Automatic email (Must)
**Story:** As a couple, I want to email invitations to all guests who have an email address so that I don't have to send each one manually.

- **AC1** Given guests with email addresses, when I click "Email all unsent" and confirm the count, then the system sends one email per guest with the greeting, event details, card (attached or embedded, max 2 MB) and their RSVP link.
- **AC2** Emails come from the app's sending address with the couple's display name, and "Reply-To" set to the couple's email.
- **AC3** Each guest's status changes to **Sent (Email)**, or **Failed (Email)** with a reason (e.g. bounced, invalid address).
- **AC4** A couple can send at most 500 emails per event per day (protects the sending domain from abuse).
- **AC5** Each email includes a line telling the guest who invited them and how to ask for their details to be removed.

#### FR-28 Sent and opened status (Must for Sent, Should for Opened)
**Story:** As a couple, I want to see who has been sent an invitation and who has opened it so that I can follow up.

- **AC1** The guest list shows a status per event: *Not sent*, *Sent (WhatsApp / Shared / Email)*, *Failed*, *Opened*, *Replied*.
- **AC2** *Opened* means the guest's RSVP link was opened at least once (first-opened time is shown). The app does **not** use hidden email tracking pixels.
- **AC3** Visits by link-preview bots (e.g. WhatsApp creating a link preview) do not count as *Opened*.
- **AC4** I can filter by status (e.g. "Sent but not opened") to follow up.

---

### F7. RSVP

#### FR-29 Personal RSVP page via token link (Must)
**Story:** As a guest, I want to open my personal link and see my invitation so that I know the details and can reply.

- **AC1** Given a valid RSVP link, then the page shows my personalised card, the event(s) I'm invited to with date, time, venue and the couple's names, in the event language with a language switch (සිංහල / தமிழ் / English).
- **AC2** No login is needed. The link contains a random token of at least 22 URL-safe characters (≈128 bits), never a sequential number or the guest's name/phone.
- **AC3** Given a wrong, made-up, expired or deleted token, then the page shows "This link is no longer valid" and returns no guest or event data.
- **AC4** The page shows only my own data: never other guests' names, counts or the couple's guest list.
- **AC5** Link previews (e.g. in WhatsApp) show the event title and couple names only, never the guest's name.
- **AC6** The page has a short privacy note and a "Remove my details" option (see NFR-04).

#### FR-30 Reply attending yes / no with counts (Must)
**Story:** As a guest, I want to say whether I'm coming and how many people are coming so that the couple can plan.

- **AC1** For each event I'm invited to, I can choose **Attending** or **Not attending**.
- **AC2** If attending, I enter the number of adults (min 1), children, and drivers. Each count is a whole number from 0 to a maximum set by the couple for that guest (default: adults 10, children 10, drivers 3).
- **AC3** I can choose meal needs: number of vegetarian meals (0 to adults + children), plus an optional free-text note (max 200 characters) for other needs (e.g. allergies).
- **AC4** When I submit, then I see a confirmation message, and the couple's headcount updates.
- **AC5** I can change my reply until the RSVP deadline. After the deadline, the form is read-only and shows "Please contact the couple to change your reply".
- **AC6** The form is protected by rate limiting and a CAPTCHA that is invisible for normal users (see NFR-05).

#### FR-31 Map link (Must)
**Story:** As a guest, I want a map link to the venue so that I can find it easily.

- **AC1** Given the event has a map link, then the RSVP page shows "Open in Maps", which opens the link in a new tab or the maps app.
- **AC2** Given no map link, then the venue address is shown as text and the button is hidden.

#### FR-32 Add to calendar (Must)
**Story:** As a guest, I want to add the event to my calendar so that I don't forget.

- **AC1** The RSVP page offers "Add to Google Calendar" (link) and "Download calendar file" (`.ics`, works with iPhone and Outlook).
- **AC2** The calendar entry has the correct title, date, start time in Sri Lanka time (Asia/Colombo, UTC+05:30), venue and the RSVP link, and contains no other guests' data.

---

### F8. Headcount report

#### FR-33 Headcount totals per event (Must)
**Story:** As a couple, I want live totals per event so that I can give the hotel an accurate number.

- **AC1** For each event, I see: guests invited, replied, attending, not attending, no reply yet; and totals of adults, children, drivers, vegetarian meals and non-vegetarian meals (adults + children − vegetarian).
- **AC2** Totals count households once (from the main contact's reply).
- **AC3** Totals match the sum of individual RSVPs exactly (the same numbers appear in the export).
- **AC4** I can see a list of meal notes (e.g. allergies) with guest names, visible only to me.

#### FR-34 Export headcount (Must)
**Story:** As a couple, I want to export the headcount so that I can send it to the hotel.

- **AC1** I can export per event as CSV and Excel (`.xlsx`) with: summary totals, and one row per invited guest (name, household, status, adults, children, drivers, vegetarian, note).
- **AC2** Sinhala and Tamil names display correctly when the file is opened in Excel (CSV saved as UTF-8 with BOM).
- **AC3** I can choose "Totals only" for sharing with the hotel without guest names.
- **AC4** Exported cells that start with `=`, `+`, `-` or `@` are escaped so the file can't run formulas in Excel (CSV injection protection).

---

## 6. Non-functional requirements

### Security

#### NFR-01 Data isolation (Must)
- Every database table has Row Level Security enabled, with policies that allow a user to access only rows they own (`auth.uid()`), and explicit API grants.
- **Verified by:** Playwright access-control tests: user A cannot read, insert, update or delete user B's data, for every table.

#### NFR-02 Secrets (Must)
- The Supabase `service_role` key and email/API keys exist only in Edge Functions and environment variables: never in frontend code, never in Git, never in logs.
- `.env` files are listed in `.gitignore`. Secret scanning runs in CI.

#### NFR-03 Public links and WhatsApp (Must)
- RSVP and "add guests" links use cryptographically random tokens of at least 128 bits (≥ 22 URL-safe characters). Tokens are never sequential, never derived from names, phones or IDs.
- WhatsApp is used only through `wa.me` links or the Web Share API. No automation of personal WhatsApp accounts.

#### NFR-04 Privacy and data retention (Must)
- The app follows the principles of Sri Lanka's **Personal Data Protection Act, No. 9 of 2022** (collect only what's needed, use it only for the invitation, keep it only as long as needed, let people ask for removal).
- **Minimum data:** guests: name, phone and/or email, household, tags, RSVP answers. No dates of birth, addresses of guests, photos or national ID numbers.
- **Retention:** each couple's event data (guests, cards, RSVPs, uploaded files) is automatically deleted **180 days after the last event date**. The couple gets an email reminder 14 days before, with an option to export first or extend once by 90 days.
- **Account deletion** (FR-04) removes data from the live database and storage immediately. Database backups are kept by Supabase for at most their standard backup period (7 days on the planned plan) and then expire.
- **Guest removal:** a guest can tap "Remove my details" on their RSVP page; their personal data (name, phone, email, note) is removed and they appear as "Removed guest" in the couple's counts.
- **Logs:** never contain guest names, phone numbers, emails or tokens. Error reports strip these fields.
- **Data location:** data is stored in the Supabase region chosen in [architecture.md](architecture.md) (proposed: Singapore, closest to Sri Lanka). A privacy policy page states this.
- **Family contributors** see a notice that they should only add people who would expect to be invited.

#### NFR-05 Abuse protection (Must)
- All public pages (RSVP, "add guests", login, sign-up, password reset) have rate limiting and a CAPTCHA (invisible/managed for normal users).
- Proposed limits (to be tuned during testing): RSVP submit max 10 per token per hour; "add guests" max 300 entries per link per day; login and sign-up: Supabase's per-address limit (default 30 requests per 5 minutes per IP address on the cloud projects) plus a CAPTCHA on every attempt; a per-email limit isn't available (owner decision 2026-12-22, FR-02-AC5).
- Exceeding a limit returns a friendly "Too many attempts, please try again later" message (HTTP 429), never a crash.

#### NFR-06 Uploads (Must)
- Only JPG, PNG and PDF for card templates (max 10 MB) and CSV, XLSX and VCF for imports (max 5 MB). The real file type is checked from its content, not just its name.
- Template files are stored in a **private** storage bucket, readable only by their owner or through short-lived signed URLs.
- Import files are read in the browser and not stored on the server.

#### NFR-07 General web security (Must)
- HTTPS only (HSTS). Security headers: Content-Security-Policy, X-Content-Type-Options, Referrer-Policy (`strict-origin-when-cross-origin` or stricter, so tokens don't leak to other sites), frame-ancestors restricted.
- All user input is shown as text, never as HTML (prevents cross-site scripting).
- Dependencies are checked by Dependabot. No known *High* or *Critical* vulnerabilities in a release.
- Payments (future) only through a hosted checkout. No card details ever reach the app.

### Performance

#### NFR-08 Speed targets (Must)
Measured on a mid-range Android phone (e.g. Samsung Galaxy A15 class) over a 4G connection.

| What | Target |
| --- | --- |
| RSVP page: Largest Contentful Paint | ≤ 2.5 s (75th percentile) |
| RSVP page: total download on first visit (excluding card image) | ≤ 300 KB compressed |
| RSVP card image size | ≤ 500 KB (resized for screen) |
| App dashboard: first load | ≤ 3 s; repeat visit ≤ 1.5 s (PWA cache) |
| Guest list of 1,000 guests: search/filter response | ≤ 300 ms |
| Card generation: image template, 300 guests | ≤ 3 min on mid-range phone; ≤ 1 min on desktop |
| Card generation: 500 guests | Finishes without crash; progress shown |
| Headcount report (1,000 guests) | ≤ 2 s |
| Interaction to Next Paint (any screen) | ≤ 200 ms |

#### NFR-09 Capacity (Should)
- One account supports at least 10 events and 2,000 guest entries.
- The system supports at least 200 RSVP submissions per minute across all users (wedding-day rush) without errors.

### Languages

#### NFR-10 Sinhala, Tamil and English (Must)
- The whole user interface (couple screens, RSVP page, "add guests" page, emails, error messages) is available in Sinhala, Tamil and English.
- Language is chosen automatically from the browser setting on first visit, can be changed anytime, and the choice is remembered.
- All UI text comes from translation files: no hard-coded text in components. A missing translation falls back to English and is reported in tests.
- Sinhala and Tamil text renders correctly in the UI, on generated cards and in exports, using Noto Sans Sinhala and Noto Sans Tamil (bundled, not dependent on fonts installed on the phone).
- Dates show in a familiar format (e.g. `2027 ජනවාරි 15`, `15 ஜனவரி 2027`, `15 January 2027`) and times in Sri Lanka time.
- Translations are reviewed by a native speaker before release.

### Mobile-first and PWA

#### NFR-11 Mobile-first (Must)
- Designed for phone screens first: works from 360 px width upwards with no sideways scrolling; also works on tablets and desktop.
- Touch targets at least 44 × 44 px.
- Installable as a PWA (Add to Home Screen) on Android Chrome and iPhone Safari, with app name and icon.
- When offline, the app shows a clear "You're offline" message instead of a browser error; already-loaded screens keep showing their data. (Full offline editing is not in v1.)

### Accessibility

#### NFR-12 Accessibility (Must)
- Meets **WCAG 2.2 level AA**.
- Automated axe checks report **zero serious or critical** issues on every page.
- Everything can be done with a keyboard alone, with a visible focus outline.
- Works with screen readers (TalkBack on Android, VoiceOver on iPhone) on the RSVP page and main couple flows.
- Colour contrast at least 4.5:1 for normal text.
- Each page sets the correct `lang` attribute (`si`, `ta`, `en`) so screen readers pronounce text correctly.
- Generated cards (images) have alt text on the RSVP page, e.g. "Wedding invitation for <guest name>".
- Text can be zoomed to 200% without content being cut off.

### Reliability and quality

#### NFR-13 Reliability (Should)
- Target availability 99.5% per month (based on hosting providers' service levels).
- No guest data is lost when the couple's connection drops mid-save: the save either completes or shows an error and can be retried.
- Supabase daily backups are enabled on the live project.

#### NFR-14 Browser support (Must)
- Latest two versions of Chrome (Android and desktop), Safari (iPhone iOS 16+), Samsung Internet, Edge and Firefox. Full matrix in [test-plan-v1.md](test-plan-v1.md).

#### NFR-15 Testability and maintainability (Must)
- Key UI elements have `data-testid` attributes and accessible labels.
- Lint, type-check and all tests pass in CI before any merge. SonarQube Cloud quality gate passes (no new bugs or vulnerabilities; coverage of new code ≥ 80%).

---

## 7. Out of scope for v1 (planned for later)

| Item | Note |
| --- | --- |
| SMS sending | Needs a paid SMS gateway and sender ID registration. |
| Seating plans | |
| QR code check-in at the venue | |
| Gift log | |
| Other event types (engagement, birthdays, almsgivings, etc.) | v1 supports wedding and homecoming only. |
| Payments | When added: hosted checkout only (security rule 9). |
| Native store apps (Play Store / App Store) | v1 is a PWA. |
| Multiple users editing one couple's account (e.g. bride and groom on separate logins) | Candidate for v2. |
| WhatsApp Business API sending | Not planned; v1 uses `wa.me` and the share button only. |

## 8. Assumptions and open questions (please review)

These are defaults chosen where the feature list left a decision open. **Q1 to Q10 accepted by the owner on 2026-12-08; Q11 to Q13 on 2026-12-10 (issue #3); Q14 on 2026-12-26 (issue #4).**

| # | Question | Proposed default |
| --- | --- | --- |
| Q1 | How do households receive invitations? | One card and one RSVP link per household, sent to the **main contact** (FR-09). |
| Q2 | Email login: password or "magic link" (log in by clicking an emailed link)? | Email + password with email confirmation (FR-02). Magic link could be added later. |
| Q3 | Does the RSVP collect meal needs as "vegetarian count + note"? | Yes (FR-30 AC3). Tell me if the hotel needs other categories (e.g. halal, no beef). |
| Q4 | Maximum counts per guest (adults/children/drivers)? | Defaults 10 / 10 / 3, editable by the couple per guest (FR-30 AC2). |
| Q5 | Data retention period after the event? | 180 days after the last event date, with a reminder and one 90-day extension (NFR-04). |
| Q6 | Supabase region? | Singapore (closest region to Sri Lanka). |
| Q7 | Upload size limits? | Templates 10 MB, import files 5 MB (NFR-06). |
| Q8 | Email provider for automatic email? | **Resend** (see [architecture.md](architecture.md) section 6.2). Needs a verified sending domain. |
| Q9 | Do guests reply per event if invited to both wedding and homecoming? | Yes: one RSVP page, separate yes/no and counts per event (FR-30 AC1). |
| Q10 | "Opened" status for email? | Counted only when the RSVP link is opened, with no tracking pixels (FR-28 AC2), for privacy. |
| Q11 | Which extra fields does the event form have (FR-05)? | Also **couple's names** (optional; used on RSVP pages and link previews, FR-29 AC5) and **invitation language** (si / ta / en, FR-21 AC3; starts as the app's current language). Start time and venue address are optional. |
| Q12 | Can the RSVP deadline be after the event? | No: it must be on or before the event date. Event dates in the past are allowed (no rule forbids them). |
| Q13 | Text limits for events? | Title 120, couple's names 120, venue name 150, venue address 300, map link 500 characters (enforced by the form and the database). |
| Q14 | Text limit for a household name? (*accepted 2026-12-26, F3b*) | Required, at most 100 characters, the same as a guest's name (FR-08-AC7). Enforced by the form and the database. |

## 9. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-08 | First draft for owner review. |
| 0.2 | 2026-12-08 | Owner accepted all defaults in section 8; Q8 resolved (Resend). FR-29 AC5 kept as written. |
| 0.3 | 2026-12-10 | Issue #3 (F2 Events): owner decisions Q11 to Q13 (extra event fields, RSVP deadline rule, text limits). No acceptance criteria changed. |
| 0.4 | 2026-12-22 | Issue #2 (F1c Google login), owner decisions: FR-02-AC5 reworded to the per-address limit plus CAPTCHA (a per-email limit isn't available in Supabase), NFR-05 login limit updated to match; note under FR-01 that Google's sign-in opens in the same tab, not a pop-up. |
| 0.5 | 2026-12-22 | Issue #4 (F3a guest list), owner decision: note under FR-08 that Sri Lankan phone numbers must be mobiles, and which other ways of writing a number are accepted. |
| 0.6 | 2026-12-24 | Issue #4 (F3b households and greetings), owner decisions: notes under FR-09 (deleting a main contact is blocked while other members remain; the only member takes the household with them) and FR-11 (English labels; what "own greeting" means; bulk greeting also changes ticked guests with their own greeting; joining or leaving a household switches the default greeting). Q14 (household name limit) proposed. No acceptance criteria changed. |
| 0.7 | 2026-12-26 | Issue #4 (F3b), owner decisions: Q14 accepted; screen choices from risks K-46 (note under FR-10, extra bullet under FR-11) and K-47 (note under FR-09). No acceptance criteria changed. |
| 0.8 | 2026-12-27 | Issue #4 (F3c duplicate warnings), owner decisions: note under FR-12 (check in the browser at Save; how Keep existing / Replace / Merge / Keep both work and what Merge starts with; Edit page offers Keep both or Go back, only for a changed number; what counts as a similar name). No acceptance criteria changed. |
| 0.9 | 2026-12-29 | Issue #5 (F4a paste import), owner decisions: note under the F4 common rules (three parts; a row matching a guest on the list starts as Skip, can be Merge or Keep both; Merge only adds events and a missing email; same number twice in one import; invalid numbers must be fixed or unticked; at most 1,000 rows, saved all or nothing). No acceptance criteria changed. |
| 0.10 | 2026-12-30 | Issue #5 (F4b files and contacts), owner decisions: note under FR-14 (household and event columns, sample CSV, Excel library; old `.xls` not supported). No acceptance criteria changed. |
