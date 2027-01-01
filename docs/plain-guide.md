# What we are building, in plain words

| Item | Value |
| --- | --- |
| Document | Plain-language guide (a summary for quick reference) |
| Version | 0.14 |
| Date | 2026-12-31 |
| Status | Draft: waiting for owner review |
| Related docs | [requirements.md](requirements.md) (the official "what"), [architecture.md](architecture.md) (the official "how"), [risks.md](risks.md) (what could go wrong, what not to forget) |

This page is a short summary with as little jargon as possible. If it ever disagrees with [requirements.md](requirements.md) or [architecture.md](architecture.md), **those documents win**, and this page gets corrected.

---

## 1. The app in one sentence

A website that works like a phone app. Sri Lankan couples use it to:
- put their guest list in;
- make a personal invitation card for every guest (the guest's name printed on the couple's own card design);
- send the cards by WhatsApp, the phone's share button or email;
- count who is coming, so they can give the hotel a headcount.

It works in **Sinhala, Tamil and English** and is designed for phones first.

## 2. Who uses it

| Person | What they do | Do they log in? |
| --- | --- | --- |
| **The couple** (or a parent helping them) | Owns everything: events, guest list, card design, sending, headcount | Yes: email + password, or their Google account |
| **A family helper** | Gets a link from the couple and adds names to the guest list (for example the groom's aunt adds her side of the family) | No: they use a secret link |
| **A guest** | Opens their personal link, sees the invitation, answers "coming / not coming" and how many people | No: they use a secret link |

A "secret link" contains a long random code that nobody can guess, like a lottery ticket number with 22+ characters. Whoever has the link can use it, so it is personal to one guest (or one helper).

## 3. The journey, step by step (the 8 features)

| Step | Feature | What it means for the couple | Status (2026-12-27) |
| --- | --- | --- | --- |
| 1 | **F1 Accounts** | Create an account, log in, log out, reset a forgotten password, **delete the account and everything in it**, or simply **Continue with Google** | **Done**: email accounts (PR #11), delete account (merged 2026-12-19), Google login (PR #24, merged 2026-12-22) |
| 2 | **F2 Events** | Create the wedding and/or homecoming: date, time, venue, map link, last day to reply | **Done** (PR #12) |
| 3 | **F3 Guests** | Add guests by hand; group families into households; mark who is invited to which event; choose "you / both of you / whole family" for the card; warn about the same phone number twice | **Done** (issue #4, three parts, last one merged 2026-12-29): guest list with phone numbers and event tick boxes; households, greetings and changing many guests at once; duplicate phone warnings and the "similar name" hint |
| 4 | **F4 Import** | Bring in guests faster: paste a list, upload Excel/CSV or a contacts file, pick from phone contacts (Android), or send family helpers an "add guests" link | **Being built** in three parts (issue #5): **F4a** paste a list and the preview screen is done; **F4b** files and phone contacts is being built on branch `feature/5-file-import` (all 3 steps written: the database takes a household and events for each imported row; couples can upload a CSV or Excel file, match its columns and download a sample CSV; and they can upload a contacts file from their phone or, on Android, pick contacts directly; the guest list now shows more guests as you scroll, which fixes a speed test that failed on GitHub); F4c the family link |
| 5 | **F5 Cards** | Upload the couple's card design (picture or PDF), mark where the name goes, pick font and colour, preview, then make one card per guest; download all as a ZIP | Not started |
| 6 | **F6 Sending** | Send each guest their card: a WhatsApp list where one tap opens the next guest's chat (the couple presses Send themselves), the share button, or automatic email; see who was sent and who opened it | Not started |
| 7 | **F7 RSVP** | The guest's personal page: the card, map, "add to calendar", and the reply form (adults, children, drivers, vegetarian meals) | Not started |
| 8 | **F8 Headcount** | Totals per event for the hotel, and a download of the list | Not started |

The behind-the-scenes setup is done: the automatic checks on every change, the test copy in the cloud, preview links, code-quality scanning (issue #1, PRs #10 and #16).

### What is deliberately NOT in version 1

SMS, seating plans, QR codes at the door, a gift list, events other than weddings and homecomings, and payments.

## 4. How it's built, in plain words

Think of a restaurant:

| Piece | Restaurant comparison | What it really is |
| --- | --- | --- |
| **The app** (what people see) | The dining room and menu | A website built with React. It can be "installed" on a phone's home screen like an app (that's what **PWA** means). Cards are made **on the couple's own phone or computer**, not on a server |
| **Supabase** | The kitchen, the store room and the door staff | One service that gives us: the **database** (where guest lists live), **logins** (who is who), **file storage** (card designs and finished cards), and **Edge Functions**: small programs that run on Supabase's computers for jobs the app must never do itself, like deleting an account or sending email |
| **Cloudflare Pages** | The building's street address | Puts the website on the internet. Every pull request gets its own **preview link** to try changes before they go live |
| **Two Supabase copies** | A training kitchen and the real one | `invite-test` for testing, and `invite-live` for real couples (not created yet). **Tests never touch live.** |
| **GitHub + GitHub Actions** | The head chef checking every plate | Stores the code. Every change runs the automatic checks (tests, security scans) before it can be merged |
| **SonarQube Cloud** | The health inspector | Scans the code for bugs, security weak spots and copy-paste |

## 5. How couples' data is kept safe (the short version)

1. **Each couple sees only their own data.** The database itself checks every request ("is this row yours?"). This is called **RLS**, Row Level Security. It's like a bank vault where each box opens only with its owner's key, whatever the app's screen does. Every table has a test proving user A can't read, add, change or delete user B's data.
2. **The master key never leaves the kitchen.** One key can open everything (the "admin" or "service role" key). It lives only inside Supabase's own programs (Edge Functions), never in the app, never in the code, never in logs.
3. **Guest links can't be guessed.** They are long random codes, not numbers like 1, 2, 3.
4. **Robots are kept out** of public pages with a CAPTCHA (Cloudflare Turnstile, mostly invisible) and limits on how often something can be tried.
5. **No personal details in logs.** Names, phone numbers, emails and links are never written to logs.
6. **WhatsApp is never automated.** The app only opens WhatsApp with the message ready; the couple presses Send for each guest. (Automating a personal WhatsApp account can get it banned.)
7. **Couples can delete everything** (F1b). Typing `DELETE` removes the login and all data at once. Other phones or computers still logged in are logged out the next time they open the app. Supabase's backup copies expire within 7 days.
8. **Data doesn't stay forever.** Event data is deleted automatically 180 days after the last event (built later, NFR-04).

## 6. How we test (the short version)

| Kind | Who / what | Selenium/Java comparison |
| --- | --- | --- |
| **Unit tests** | Small checks of single pieces of logic (Vitest for the app, Deno test for Edge Functions) | JUnit tests |
| **API tests** | Calling the database and Edge Functions directly, without a browser | RestAssured |
| **Access-control tests** | User A tries to touch user B's data; must always fail | Negative security tests |
| **End-to-end tests** | Real browser journeys on emulated Chrome desktop, Android (Pixel) and iPhone | Selenium WebDriver with Page Objects, on a 3-node grid |
| **Accessibility scans** | Automatic check for screen-reader and contrast problems, in all three languages | axe with Selenium |
| **Manual test cases** | What automation can't judge: real phones, real WhatsApp, emails, wording, screen readers | Your test case sheets |

Everything runs automatically on every pull request. Details: [test-strategy.md](test-strategy.md). Which test covers which requirement: [traceability.md](traceability.md). Manual cases: [tests/manual/](../tests/manual/). From F3b on (your decision, 2026-12-26), manual cases are written with each feature but run all together near the end of v1, in the system test cycle (test plan section 4).

## 7. Words you'll see a lot

| Word | Plain meaning |
| --- | --- |
| **Login pass** (JWT, access token) | The "visitor badge" the app gets after logging in. It's sent with every request so the server knows who is asking. It expires after 1 hour and is renewed automatically |
| **Edge Function** | A small program that runs on Supabase's computers, for jobs that need the master key or must not be trusted to the phone |
| **Migration** | A numbered script that builds or changes the database tables, run in order, so every copy (local, test, live) ends up identical |
| **Cascade delete** | "Delete together": when a login is deleted, every row that belongs to it is deleted in the same step |
| **Service worker** | A helper inside the browser that makes the app installable and quick to start. It sits between the page and the internet |
| **CORS** | The browser rule that decides which websites may call our server. Ours allows only our own app's addresses |
| **Preview link** | A private test copy of the website for one pull request, e.g. `feature-2-delete-account.guests-webapp.pages.dev` |
| **CI** (Continuous Integration) | The automatic checks GitHub runs on every change |
| **Squash and merge** | Joining all commits of a pull request into one tidy commit on `main` |

## 8. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-19 | First version, written during F1b (delete account) at the owner's request. |
| 0.2 | 2026-12-22 | F1 status: delete account merged; Google login being built. |
| 0.3 | 2026-12-22 | F1 Accounts done (Google login merged); F3 Guests being built (F3a first). |
| 0.4 | 2026-12-24 | F3a guest list merged; F3b households and greetings being built. |
| 0.5 | 2026-12-26 | F3b: greeting and "Select guests" screens built; household screens next. |
| 0.6 | 2026-12-26 | F3b: household screens built; manual tests now run near the end of v1 (owner decision). |
| 0.7 | 2026-12-27 | F3b merged; F3c duplicate warnings built, waiting for review. |
| 0.8 | 2026-12-29 | F3 done (F3c merged); F4 Import started: F4a paste a list, step 1 (database) written. |
| 0.9 | 2026-12-29 | F4a step 2: paste and preview screens written. |
| 0.10 | 2026-12-29 | F4a step 3: speed with big lists (lists drawn in parts, timed tests); F4a ready for review. |
| 0.11 | 2026-12-30 | F4a done; F4b files and contacts started (step 1, database). |
| 0.12 | 2026-12-30 | F4b step 2: CSV and Excel upload written. |
| 0.13 | 2026-12-30 | F4b step 3: contacts files and the Android contact picker written; F4b ready for review. |
| 0.14 | 2026-12-31 | The guest list is drawn as you scroll (a "Show more guests" button for keyboard users), fixing the speed test that failed in CI since F4a. |
