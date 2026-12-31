# Architecture: Wedding Invitation Web App (v1)

| Item | Value |
| --- | --- |
| Document | Architecture description |
| Version | 0.15 |
| Date | 2026-12-30 |
| Status | Reviewed by owner |
| Related docs | [requirements.md](requirements.md), [test-strategy.md](test-strategy.md), [test-plan-v1.md](test-plan-v1.md) |

---

## 1. Big picture in plain words

The app has three parts:

1. **The web app (frontend):** what couples and guests see in their browser. It runs on the person's phone or computer. It's hosted on **Cloudflare Pages**, which just serves the files fast from servers near Sri Lanka.
2. **Supabase (backend):** a hosted service that gives us:
   - a **Postgres database** (the tables: events, guests, RSVPs…);
   - **Auth** (Google and email login);
   - **Storage** (the card templates and generated card images);
   - **Edge Functions**: small pieces of server code for jobs the browser must not do itself (send email, check public links, delete an account).
3. **Outside services:** **Resend** for sending email and **Cloudflare Turnstile** for the CAPTCHA ("are you human?" check, usually invisible).

**Two important ideas:**

- **Logged-in couples talk to the database directly**, but the database itself checks every request with **Row Level Security (RLS)**. Like Selenium tests running as a specific user, every query runs "as" the logged-in couple, and the database only returns rows where `owner_id` matches that user.
- **Guests and family contributors (no login) never talk to the database directly.** Their pages call an Edge Function. The function checks the secret token, the CAPTCHA and the rate limit first, and only then reads or writes exactly the rows that token allows.

## 2. Components

```mermaid
flowchart LR
    subgraph Users["People"]
        C["Couple<br/>(logged in)"]
        G["Guest<br/>(RSVP link)"]
        F["Family contributor<br/>(add-guests link)"]
    end

    BOT["Link-preview bot<br/>(WhatsApp, Viber, etc.)"]

    subgraph CF["Cloudflare"]
        PAGES["Cloudflare Pages<br/>React PWA files"]
        PF["Pages Function<br/>link preview for /r/*"]
        TS["Turnstile<br/>CAPTCHA"]
    end

    subgraph SB["Supabase project (invite-test or invite-live)"]
        AUTH["Auth<br/>Google + email"]
        API["Data API<br/>(PostgREST)"]
        DB[("Postgres<br/>tables + RLS")]
        ST[("Storage<br/>private buckets")]
        EF["Edge Functions<br/>public-rsvp, public-add-guests,<br/>send-email, email-worker,<br/>delete-account, retention-cleanup"]
        CRON["pg_cron<br/>scheduled jobs"]
    end

    RESEND["Resend<br/>email service"]
    WA["WhatsApp app<br/>(on couple's phone)"]

    C -->|loads app| PAGES
    G -->|loads RSVP page| PAGES
    F -->|loads add-guests page| PAGES

    C -->|login| AUTH
    C -->|"read/write own data<br/>(user's JWT)"| API
    API --> DB
    C -->|"upload template,<br/>upload generated cards"| ST
    C -->|"start email send,<br/>delete account"| EF
    C -->|"wa.me link / share sheet<br/>(one tap per guest)"| WA

    BOT -->|"fetch /r/token<br/>(no JavaScript)"| PF
    PF -->|"preview request<br/>(title + couple names only)"| EF

    G -->|"token + CAPTCHA"| EF
    F -->|"token + CAPTCHA"| EF
    G -.->|solve CAPTCHA| TS
    F -.->|solve CAPTCHA| TS
    EF -->|verify CAPTCHA| TS
    EF --> DB
    EF -->|signed URL for card| ST
    EF -->|send| RESEND
    CRON -->|"every minute / daily"| EF
```

| Component | What it does | Runs where |
| --- | --- | --- |
| **React PWA** | All screens: login, events, guests, import, card designer, sending queue, headcount, RSVP page, add-guests page. Card generation happens here (canvas + pdf-lib). | Couple's or guest's browser; files served by Cloudflare Pages |
| **Pages Function (link preview)** | Runs on Cloudflare for `/r/<token>` requests only. Adds link-preview tags (event title, couple names, generic image) to the page so WhatsApp shows a nice preview. Never includes the guest's name. Wrong token = generic preview. | Cloudflare (server side) |
| **Supabase Auth** | Sign-up, login (Google, email + password), password reset, sessions (JWT tokens). CAPTCHA turned on for sign-up/login/reset. Required settings (same locally and on both cloud projects): confirm email **on**; **confirm phone on** even though phone sign-in is off (only then does sign-up hide whether an email already has an account); minimum password 8; email link expiry ≤ 1 hour; email templates from `supabase/templates/`. Local values live in `supabase/config.jsonc` and are locked in by `tests/config/supabase-config.test.ts`. | Supabase |
| **Data API (PostgREST)** | Turns database tables into a web API. Only the `authenticated` role has grants; `anon` has none on app tables. | Supabase |
| **Postgres** | Stores all data. RLS on every table. | Supabase |
| **Storage** | Private buckets: `templates` (uploaded card designs) and `cards` (generated cards). No public buckets. | Supabase |
| **Edge Functions** | Server-side code with secrets: public RSVP, public add-guests, email sending, account deletion, retention cleanup. | Supabase (Deno runtime) |
| **pg_cron** | Runs scheduled jobs: email worker every minute, retention cleanup and reminders daily. | Inside Postgres |
| **Turnstile** | Invisible/managed CAPTCHA on public pages and auth forms. | Cloudflare |
| **Resend** | Delivers invitation, reminder and confirmation emails. | Resend |

### 2.1 Edge Functions

| Function | Called by | Purpose | Requirement |
| --- | --- | --- | --- |
| `public-rsvp` | Guest's RSVP page; link-preview Pages Function | `GET`: check token, return that guest's invitation data and a short-lived signed card URL. `GET /preview`: return **only** event title(s) and couple names (for link previews; does not count as opened). `POST /open`: record first-opened time. `POST /reply`: save RSVP. `POST /remove-me`: erase guest's personal data. | FR-28 to FR-32, NFR-04 |
| `public-add-guests` | Family contributor page | Check link token and expiry, check CAPTCHA, rate-limit, insert into `pending_guests`. | FR-17 |
| `send-email` | Couple (logged in) | Check the user owns the event, queue one email job per unsent guest with an email address. | FR-27 |
| `email-worker` | pg_cron (every minute) | Send queued emails in batches of 50 through Resend, update status. | FR-27, FR-28 |
| `delete-account` | Couple (logged in) | Ask the Auth server who the caller is (the user id comes **only** from the login pass; the body must be exactly `{"confirm":"DELETE"}`). Delete storage files (step added with F5), then the auth user: database rows are removed by `ON DELETE CASCADE` in the same database transaction, so it is all-or-nothing. Up to 3 attempts. Confirmation email added with F6 (through the email queue). **Built (#2, F1b):** `supabase/functions/delete-account/`; on invite-test since 2026-12-19. | FR-04 |
| `retention-cleanup` | pg_cron (daily) | Send 14-day reminders; delete event data 180 days after the last event. | NFR-04 |

**Rules for every Edge Function:**
- Validate all input with a schema (Zod). Reject anything unexpected.
- Public functions look up rows **by token only** and touch only the rows linked to that token.
- Never log names, phone numbers, emails or tokens. Logs contain only IDs, status codes and timings.
- Return the same "not valid" answer (HTTP 404) for wrong, expired, revoked or deleted tokens, so nobody can tell them apart.
- **Logged-in functions** (F1b onwards): `verify_jwt` stays **on** in `supabase/config.jsonc` (Supabase checks the login pass's signature first), and the function **also** asks the Auth server who the caller is (`auth.getUser(token)`), because `verify_jwt` alone lets the public API keys through. The user id is taken only from that answer, never from the request body.
- **Admin key:** read from `SUPABASE_SECRET_KEYS` (Supabase's new secret keys) with `SUPABASE_SERVICE_ROLE_KEY` as fallback (`supabase/functions/_shared/admin-key.ts`). Both are provided by Supabase automatically; nobody types them in.
- **Browser access (CORS):** only our app's addresses may call the functions from a browser: `localhost`/`127.0.0.1` dev and preview ports, `https://guests-webapp.pages.dev` and its preview subdomains (`supabase/functions/_shared/cors.ts`). Caveat: the **local** Supabase gateway answers `Access-Control-Allow-Origin: *` itself, so this list only takes effect in the cloud; it is checked on invite-test by the preview checks.
- Shared code sits in `supabase/functions/_shared/`; decisions go in a `handler.ts` that gets its outside services passed in, so Deno unit tests can use fakes; `index.ts` only connects the real services.

**Deleted account on other devices (FR-04):** a deleted account's login pass keeps a valid signature until it expires (up to 1 hour), and the Supabase browser library does not notice the deletion by itself. So the app asks the Auth server "who am I?" at start-up and whenever its tab becomes visible again; the answer `403 user_not_found` logs that device out and shows "Your account has been deleted" (`src/lib/auth/AuthProvider.tsx`). The data is already gone on the server, so nothing more can be read in the meantime.

## 3. Main data flows

### 3.1 Couple builds the list and generates cards

```mermaid
sequenceDiagram
    actor Couple
    participant App as React PWA (browser)
    participant API as Supabase Data API + RLS
    participant ST as Storage (private)

    Couple->>App: Import guests (paste / CSV / XLSX / VCF / contacts)
    Note over App: File is read in the browser only.<br/>Phones normalised to +94..., duplicates found
    App->>Couple: Preview with problems and duplicates
    Couple->>App: Confirm
    App->>API: Insert guests (as the couple)
    API-->>App: OK (RLS: owner_id = auth.uid())

    Couple->>App: Upload card template, mark name box, pick font
    App->>ST: Upload template to templates/<user_id>/...
    Couple->>App: Generate cards
    loop For each invited guest (main contacts only)
        Note over App: Draw name on canvas (correct Sinhala/Tamil shaping)<br/>Image template: export PNG/JPG<br/>PDF template: embed name as image with pdf-lib
        App->>ST: Upload web-size card to cards/<user_id>/<event_id>/<guest_id>
    end
    App->>Couple: Progress bar, then "Download ZIP" (built in browser with JSZip)
```

### 3.2 Sending through WhatsApp (guided queue)

```mermaid
sequenceDiagram
    actor Couple
    participant App as React PWA
    participant API as Data API + RLS
    participant WA as WhatsApp app

    App->>API: Get next unsent invitation for event
    App->>Couple: Show guest name, phone, greeting, "Send on WhatsApp"
    Couple->>App: Tap
    App->>API: Write send_log (channel = whatsapp, status = sent)
    App->>WA: Open https://wa.me/94771234567?text=<greeting + RSVP link>
    Note over WA: Couple presses Send inside WhatsApp.<br/>The app never presses Send itself.
    Couple->>App: Return to app, next guest shown
```

### 3.3 Guest opens the RSVP link and replies

```mermaid
sequenceDiagram
    actor Guest
    participant App as RSVP page (browser)
    participant TS as Turnstile
    participant EF as Edge Function public-rsvp
    participant DB as Postgres
    participant ST as Storage

    Guest->>App: Open https://<app>/r/<token>
    App->>EF: GET invitation (token)
    EF->>EF: Rate limit check
    EF->>DB: Find guest by token (not revoked, not deleted)
    alt Token not found / expired / deleted
        EF-->>App: 404 "This link is no longer valid"
    else Token valid
        EF->>ST: Create signed URL for card (expires in 10 minutes)
        EF-->>App: Event details, greeting, card URL, existing reply
        App->>EF: POST /open (only real browsers run this script, so link-preview bots don't count)
        EF->>DB: Set first_opened_at if empty
        Guest->>App: Choose attending, adults, children, drivers, meals
        App->>TS: Get CAPTCHA token (usually invisible)
        App->>EF: POST /reply (token, answers, CAPTCHA token)
        EF->>TS: Verify CAPTCHA
        EF->>EF: Validate answers (limits, deadline)
        EF->>DB: Upsert rsvp_responses
        EF-->>App: Saved
    end
```

### 3.4 Link preview in WhatsApp

When the couple sends an RSVP link, WhatsApp's server ("bot") fetches the link to build a small preview card. Bots don't run JavaScript, so a normal single-page app would show only a blank, generic preview.

```mermaid
sequenceDiagram
    participant Bot as WhatsApp link-preview bot
    participant PF as Pages Function (/r/*)
    participant EF as Edge Function public-rsvp
    participant DB as Postgres

    Bot->>PF: GET https://<app>/r/<token>
    PF->>EF: GET /preview (token)
    EF->>EF: Rate limit check
    EF->>DB: Find event(s) for token
    alt Token valid
        EF-->>PF: Event title + couple names only
        PF-->>Bot: index.html with preview tags:<br/>title "Nimali & Kasun's Wedding", generic image
    else Token wrong / expired / deleted
        EF-->>PF: 404
        PF-->>Bot: index.html with generic tags: "You're invited"
    end
```

Rules:
- The preview **never** contains the guest's name, phone, greeting or card image.
- A wrong token gets the **same generic preview** as a missing title would, so the preview can't be used to test whether a token is real.
- The response is sent with `Cache-Control: private, no-store` so Cloudflare doesn't cache one couple's preview for another link.
- The Pages Function **never logs the URL or token**. It uses only the public (publishable) key and calls the Edge Function; it has no secrets.
- `GET /preview` does **not** set "Opened" (AD-05).

### 3.5 Family contributor adds guests

1. The couple creates a link in the app. The browser asks the database to create a `contributor_links` row; the **database** generates the random token.
2. The contributor opens `https://<app>/add/<token>`. The page calls `public-add-guests` with the token: the function checks the token is valid and not expired/revoked, then returns only the link label and the couple's display names.
3. The contributor submits names. The function checks the CAPTCHA and rate limit (max 300 entries per link per day), normalises phone numbers, and inserts rows into `pending_guests`.
4. The couple sees **Pending review**, with duplicates flagged against `guests` and other pending rows, and approves, merges or rejects.

### 3.6 Automatic email

1. The couple clicks "Email all unsent" and confirms. The app calls `send-email`, which checks ownership and the daily cap (500 per event) and inserts rows into `email_jobs`.
2. Every minute, `email-worker` (started by pg_cron) takes up to 50 queued jobs, builds each email (greeting, event details, card image under 2 MB, RSVP link, removal note) and sends it through Resend.
3. Each result is written to `send_log` and the invitation's status (`sent_email` or `failed_email` with reason).

Why a queue: 500 emails can't be sent safely inside one function call (time limits and email provider rate limits). The queue also allows retries.

## 4. Data model

### 4.1 Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "has"
    AUTH_USERS ||--o{ EVENTS : owns
    AUTH_USERS ||--o{ GUESTS : owns
    AUTH_USERS ||--o{ HOUSEHOLDS : owns
    AUTH_USERS ||--o{ CONTRIBUTOR_LINKS : owns
    HOUSEHOLDS ||--o{ GUESTS : groups
    HOUSEHOLDS |o--o| GUESTS : "main contact"
    EVENTS ||--o{ INVITATIONS : "has"
    GUESTS ||--o{ INVITATIONS : "invited via"
    INVITATIONS ||--o| RSVP_RESPONSES : "answered by"
    EVENTS ||--o{ CARD_TEMPLATES : "uses"
    INVITATIONS ||--o| GENERATED_CARDS : "gets"
    CARD_TEMPLATES ||--o{ GENERATED_CARDS : "produces"
    INVITATIONS ||--o{ SEND_LOG : "send history"
    INVITATIONS ||--o{ EMAIL_JOBS : "queued email"
    CONTRIBUTOR_LINKS ||--o{ PENDING_GUESTS : "collects"

    EVENTS {
        uuid id PK
        uuid owner_id FK
        text type "wedding | homecoming"
        text title
        date event_date
        time start_time
        text venue_name
        text map_url
        date rsvp_deadline
        text language "si | ta | en"
    }
    GUESTS {
        uuid id PK
        uuid owner_id FK
        text full_name
        text phone_e164
        text email
        uuid household_id FK
        text greeting "you | both | family"
        bool greeting_is_override
        text rsvp_token UK
        timestamptz first_opened_at
    }
    INVITATIONS {
        uuid id PK
        uuid owner_id FK
        uuid event_id FK
        uuid guest_id FK
        text send_status
        int max_adults
        int max_children
        int max_drivers
    }
    RSVP_RESPONSES {
        uuid id PK
        uuid owner_id FK
        uuid invitation_id FK
        bool attending
        int adults
        int children
        int drivers
        int vegetarian_meals
        text meal_note
    }
```

### 4.2 Tables

Every table that holds a couple's data has an `owner_id uuid not null references auth.users(id) on delete cascade` column, plus `created_at` and `updated_at`. This makes the RLS rule the same everywhere and makes account deletion automatic.

| Table | Purpose | Key fields | Relationships and constraints | Req |
| --- | --- | --- | --- | --- |
| `profiles` | One row per user | `id` (= auth user id), `display_name`, `preferred_language`, `contact_email` | `id` references `auth.users`, cascade delete | FR-01, FR-02 |
| `events` | Wedding / homecoming | `type`, `title` (≤120), `couple_names` (≤120), `event_date`, `start_time` (Sri Lanka wall-clock time, never converted), `venue_name` (≤150), `venue_address` (≤300), `map_url` (https only, ≤500), `rsvp_deadline` (not after `event_date`), `language`; `retention_until` is added with the retention work (NFR-04) | `owner_id` → user. Unique `(owner_id, id)` for composite foreign keys (4.4). Users may only write the event's own columns (column grants): never `id` or `owner_id` | FR-05 to FR-07 |
| `households` | Family groups | `name`, `main_contact_guest_id` | Main contact must be a guest in this household. **Built (F3b):** `name` (1-100 characters), `main_contact_guest_id` (required). The "is a member" rule is a composite foreign key `(owner_id, main_contact_guest_id, id)` → `guests (owner_id, id, household_id)`, checked at the end of each save (`deferrable initially deferred`) so the main contact can be swapped in one step; it also refuses deleting or moving the main contact while other members remain (owner decision 2026-12-24). A trigger deletes a household when its last member leaves or is deleted. Users may write `name` and `main_contact_guest_id` only | FR-09 |
| `guests` | Guest entries (person or family) | `full_name` (≤100 chars), `phone_e164`, `email`, `household_id`, `greeting`, `greeting_is_override`, `source`, `rsvp_token`, `first_opened_at`, `removed_by_guest` | Index on `(owner_id, phone_e164)` for duplicate checks. `rsvp_token` unique, generated by the database. **Built so far (F3a):** `full_name`, `phone_e164` (E.164 shape; a `+94` number must be a mobile, `+947` and 8 digits, owner decision 2026-12-22), `email` (≤254, basic shape). **Built in F3b:** `household_id` (same-owner foreign key; deleting the household empties it, the guest stays), `greeting` (`you` / `both` / `family`, default `you`), `greeting_is_override`. A trigger sets `family` on joining a household and `you` on leaving, unless the greeting is the guest's own (owner decision 2026-12-24). **F3c (no database change):** the duplicate warning on the guest form compares numbers in the browser, against the guest list read fresh at Save, so no number is sent in a web address (owner decision 2026-12-27). The phone index therefore comes with F4, where the server compares numbers for the add-guests link (FR-17); `rsvp_token` comes with F7 (owner decision 2026-12-22) | FR-08, FR-11, FR-12, FR-29 |
| `invitations` | Guest invited to an event (this **is** the wedding/homecoming tag) | `event_id`, `guest_id`, `send_status`, `last_sent_at`, `max_adults`, `max_children`, `max_drivers` | Unique `(event_id, guest_id)`. Composite foreign keys ensure guest and event have the **same owner** (see 4.4). Deleting the event or the guest deletes the invitation; the guest stays (FR-07-AC2). **Built so far (F3a):** `event_id`, `guest_id` only; users may insert and delete but not update rows. Sending and RSVP columns come with F6/F7 | FR-10, FR-28, FR-30 |
| `rsvp_responses` | Guest's answer per event | `invitation_id`, `attending`, `adults`, `children`, `drivers`, `vegetarian_meals`, `meal_note` (≤200), `responded_at` | Unique `invitation_id`. Check constraints on ranges. Written only by `public-rsvp`. | FR-30, FR-33 |
| `card_templates` | Uploaded design + layout | `event_id`, `storage_path`, `file_type` (jpg/png/pdf), `page_index`, `width_px`, `height_px`, `name_box` (JSON, relative 0–1 values), `greeting_box`, `font_family`, `font_size`, `color`, `align`, `version` | One active template per event | FR-18 to FR-22 |
| `generated_cards` | One per invitation | `invitation_id`, `template_id`, `template_version`, `storage_path`, `status` (`ok`, `needs_regen`, `name_too_long`) | Unique `invitation_id` | FR-23, FR-24 |
| `send_log` | Send history | `invitation_id`, `channel` (`whatsapp`, `share`, `email`), `status` (`sent`, `failed`, `skipped`), `error_code` | Append-only for the user (no update/delete policy). Contains **no** message text or phone. | FR-25 to FR-28 |
| `email_jobs` | Email queue | `invitation_id`, `status` (`queued`, `sending`, `sent`, `failed`), `attempts`, `last_error_code` | Couple can read their own; only Edge Functions write | FR-27 |
| `contributor_links` | Family add-guests links | `token`, `label`, `default_event_ids`, `expires_at` (≤60 days), `revoked_at` | `token` unique, generated by the database | FR-17 |
| `pending_guests` | Entries from contributors | `contributor_link_id`, `full_name`, `phone_e164`, `household_name`, `note`, `status` (`pending`, `approved`, `merged`, `rejected`) | Written only by `public-add-guests`; reviewed by the couple | FR-17 |
| `rate_limits` | Counters for public endpoints | `key` (hashed IP or token + route), `window_start`, `count` | **No grants** to `anon` or `authenticated`; only Edge Functions use it | NFR-05 |

Storage buckets (both **private**):

| Bucket | Path pattern | Allowed types | Max size |
| --- | --- | --- | --- |
| `templates` | `<owner_id>/<event_id>/<template_id>.<ext>` | `image/jpeg`, `image/png`, `application/pdf` | 10 MB |
| `cards` | `<owner_id>/<event_id>/<invitation_id>.<ext>` | `image/jpeg`, `image/png`, `application/pdf` | 10 MB |

Storage policies allow a user to read/write only objects whose first folder equals their own user id (`(storage.foldername(name))[1] = auth.uid()::text`). Guests see cards only through short-lived signed URLs created by `public-rsvp`.

### 4.3 How RLS works here

Every migration that creates a table does these four things together:

```sql
-- 1. Turn on the database "bouncer" for this table
alter table public.guests enable row level security;

-- 2. Nobody gets access by default (remove any automatic rights)
revoke all on table public.guests from anon, authenticated;

-- 3. Logged-in users may use the table (RLS still filters which rows)
grant select, insert, update, delete on table public.guests to authenticated;

-- 4. Policies: you only ever see and change your own rows
create policy "guests_select_own" on public.guests
  for select to authenticated
  using (owner_id = (select auth.uid()));

create policy "guests_insert_own" on public.guests
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "guests_update_own" on public.guests
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "guests_delete_own" on public.guests
  for delete to authenticated
  using (owner_id = (select auth.uid()));
```

Rules:

- **`anon` (not logged in) has no grants on any app table.** Public pages work only through Edge Functions.
- Policies always compare `owner_id` with `auth.uid()`. A rule like "any logged-in user" (`auth.role() = 'authenticated'`) is never enough on its own.
- `owner_id` defaults to `auth.uid()` and can't be changed on update (the `with check` stops moving a row to another user).
- Tables written only by Edge Functions (`rsvp_responses`, `email_jobs`, `pending_guests` inserts) give the couple only the grants they need (e.g. `select`, or `select, update` for reviewing pending guests).
- `rate_limits` has RLS on and **no** policies or grants: only the service role in Edge Functions can use it.
- Each table and policy has a matching access-control test in `tests/access/` (user A vs user B, all four operations).
- **Database functions called by the app** (e.g. `save_guest`, which saves a guest and their event tags in one transaction, F3a) are `security invoker` (they run with the caller's rights, so grants and RLS still apply inside them), use `set search_path = ''`, and have `execute` revoked from `public` and `anon` (Supabase grants it to `anon` by default). CI gate E (`npm run db:check`) fails if `anon` may call any function in `public`. Each function's refusals are covered by the access tests of the tables it touches.
  - Built so far: `save_guest` (F3a; F3b adds the household and greeting), `save_household`, `invite_guests`, `uninvite_guests` and `set_guests_greeting` (F3b, bulk changes in one step), `import_guests` (F4a: adds the new guests of an import and merges rows into guests already on the list, all in one step; at most 1,000 rows; merge only adds events and a missing email, owner decision 2026-12-29; F4b: a new row may also carry a household name, joined if the couple has a household with that name or created with the first such row as main contact, and its own events, owner decision 2026-12-30).
- **Trigger functions** have `execute` revoked from `public`, `anon` and `authenticated` (they are never called through the API). A trigger that must also work while an **account is deleted** (FR-04) needs `security definer`, because Supabase's login service removes the user's rows and has no rights on our tables. Example: `delete_empty_household` (F3b), which may only delete the one household a guest just left, and only when it is empty. Found by the FR-04-AC2 test; keep a household, or any other row with such a trigger, in that test.

### 4.4 Stopping cross-account linking

RLS checks the row you write, but not automatically that the *other* rows it points to are yours. Example attack: user A creates an invitation pointing at user B's event id.

Prevention: **composite foreign keys including `owner_id`**:

```sql
-- guests and events each get a unique (owner_id, id) pair
alter table public.events add constraint events_owner_id_id_key unique (owner_id, id);
alter table public.guests add constraint guests_owner_id_id_key unique (owner_id, id);

-- an invitation's event and guest must have the SAME owner as the invitation
alter table public.invitations
  add foreign key (owner_id, event_id) references public.events (owner_id, id) on delete cascade,
  add foreign key (owner_id, guest_id) references public.guests (owner_id, id) on delete cascade;
```

The same pattern is used for `households`, `card_templates`, `generated_cards`, `send_log`, `email_jobs`, `rsvp_responses` and `pending_guests`. Access tests cover this ("A cannot link to B's event").

### 4.5 Tokens

- Generated **inside the database**: `encode(gen_random_bytes(18), 'base64')` made URL-safe = 24 characters ≈ 144 bits of randomness. Unique index.
- The token is stored as plain text so the couple can rebuild the link for re-sending; it's protected by RLS (only the owner can read it) and never logged.
- RSVP tokens can be **regenerated** by the couple (e.g. a link was forwarded by mistake). The old link stops working immediately.
- Edge Functions look tokens up by exact match and return the same 404 for every failure case.

## 5. Key design decisions

| ID | Decision | Why | What it means for testing |
| --- | --- | --- | --- |
| AD-01 | **Cards are generated in the browser**, not on a server. | No server cost per card; guest names aren't processed by a third party; works on free tiers. | Test generation speed and memory on real mid-range phones (NFR-08). |
| AD-02 | **For PDF templates, the name is drawn on a canvas and embedded into the PDF as a high-resolution image** (300 dpi), not as PDF text. | pdf-lib can't shape Sinhala/Tamil letters correctly (vowel signs, conjuncts would break). The browser's canvas shapes them correctly. Downside: the name isn't selectable text in the PDF. **Accepted by owner 2026-12-08.** | Visual tests for Sinhala/Tamil names in both PNG and PDF output; zoom check on PDF. |
| AD-03 | **PDF preview uses pdf.js** (Mozilla's PDF viewer library) to draw the chosen page on screen. | pdf-lib edits PDFs but can't display them. **Addition to the stack, approved by owner 2026-12-08.** | Preview vs output comparison (FR-22 AC2). |
| AD-04 | **Public pages talk only to Edge Functions**; `anon` has no table grants. | One controlled door for the public: token check, CAPTCHA and rate limit happen in one place. | API tests call the functions directly with wrong/expired tokens and too many requests. |
| AD-05 | **"Opened" is recorded by a script call from the RSVP page**, not by the page request itself. | WhatsApp and other apps fetch links to build previews; those bots don't run scripts, so they won't count as "opened". No email tracking pixels. | Test: fetch the RSVP URL with a bot user agent / without JS, check status stays "Sent". |
| AD-06 | **Email goes through a queue** (`email_jobs` + worker every minute). | Function time limits, Resend rate limits, retries. | Test with 500 guests on the test project with Resend's test mode. |
| AD-07 | **WhatsApp only via `wa.me` links and the Web Share API.** | WhatsApp's terms forbid automating personal accounts; risk of the couple's number being banned. | Check the app never opens WhatsApp Web and never sends without a tap. |
| AD-08 | **RSVP link previews show event title and couple names** (FR-29 AC5), produced by a small **Cloudflare Pages Function** on `/r/*` (section 3.4). Never the guest's name. Wrong tokens get the generic preview. **Decided by owner 2026-12-08.** | A single-page app can't give bots a personalised preview by itself; the Pages Function adds the preview tags on the server. | API test: fetch `/r/<token>` without JS, check preview tags contain title/couple names and **not** the guest name; wrong token gives generic tags; "Opened" not set; `Cache-Control: no-store`. Manual: paste link in WhatsApp on Android and iPhone. |
| AD-09 | **Import files are parsed in the browser** and never uploaded. | Less personal data on the server; nothing to clean up. | Check no network request carries the file (Playwright request listener). |
| AD-10 | **Database-level checks** (check constraints, composite foreign keys, triggers) back up the UI validation. | The UI can be bypassed by calling the API directly. | API tests send invalid values directly to the Data API, not just through the UI. |

## 6. Tech choices

### 6.1 Fixed stack (from project rules)

| Area | Choice | Reason |
| --- | --- | --- |
| Frontend | **React + Vite + TypeScript**, installable **PWA** | Large ecosystem and easy hiring; TypeScript catches mistakes before running; Vite builds fast; PWA avoids app store approval and works on any phone. |
| Backend | **Supabase** (Postgres, Auth, Storage, Edge Functions) | Database, login, file storage and server functions in one service with a free tier. RLS lets the database enforce "own data only". Postgres is standard SQL. |
| Hosting | **Cloudflare Pages** | Free, fast global network (including nearby locations to Sri Lanka), automatic preview deployment for every pull request. |
| Card generation | **HTML canvas + pdf-lib** | Runs in the browser (AD-01). Canvas renders Sinhala/Tamil correctly; pdf-lib writes PDFs. |
| Fonts | **Noto Sans Sinhala, Noto Sans Tamil** (+ Noto Serif and one decorative English font, all under the SIL Open Font License) | Free, complete Unicode coverage, good shaping; bundled with the app so they don't depend on the phone's fonts. |
| E2E / API / visual / access tests | **Playwright (TypeScript)** | One tool for all test types; phone emulation; network inspection; screenshot comparison. |
| Accessibility | **axe** (`@axe-core/playwright`) | Industry-standard automated WCAG checks inside Playwright tests. |
| CI | **GitHub Actions** | Runs lint, type-check and tests on every pull request. |
| Code quality | **SonarQube Cloud** | Bugs, security hotspots, duplication and coverage on new code. |
| Dependencies | **Dependabot** | Automatic pull requests for vulnerable or outdated packages. |

### 6.2 Supporting libraries and services (Resend, Turnstile, pdf.js approved by owner 2026-12-08)

| Area | Choice | Reason | Alternatives considered |
| --- | --- | --- | --- |
| Email | **Resend** | Simple API, works from Deno Edge Functions, free tier for testing, test mode for CI. Needs a verified sending domain. | Postmark (good deliverability, no real free tier), Amazon SES (cheapest but harder setup) |
| CAPTCHA | **Cloudflare Turnstile** | Free, usually invisible, privacy-friendly, supported natively by Supabase Auth. | hCaptcha (also supported by Supabase Auth, more visible challenges) |
| PDF preview | **pdf.js** (`pdfjs-dist`) | Draws PDF pages on canvas for the card designer (AD-03). | None suitable in the browser |
| Routing | React Router | Standard for React apps. | TanStack Router |
| Server data | TanStack Query | Caching, retries and loading states for Supabase calls. | Plain `fetch` + state |
| Forms and validation | React Hook Form + **Zod** | Zod schemas are shared by forms and Edge Functions, so the same rules apply everywhere. | Formik + Yup |
| Phone numbers | **libphonenumber-js** (installed with F3a) | Reliable parsing of `07X…`, `+94…` and overseas numbers into one standard format (E.164). In `src/lib/phone.ts` the accepted Sri Lankan mobile forms are listed explicitly (owner decision 2026-12-22: mobiles only) and the library checks overseas numbers. | Hand-written regex (error-prone) |
| CSV | PapaParse | Robust CSV parsing in the browser, handles UTF-8. Loaded only when a couple picks a CSV file (about 7 KB compressed). | |
| Excel | read-excel-file | Read `.xlsx` in the browser (F4b import), loaded only when a couple picks an Excel file. MIT, maintained, no known vulnerabilities, about 18 KB compressed. We use its `universal-single-thread` version: the other versions start a helper ("worker") from a `blob:` address, which our security policy (CSP `worker-src 'self'`, `public/_headers`) blocks on purpose; a guest list of up to 1,000 rows reads fast enough on the page itself. **Owner decision 2026-12-30** replaced ExcelJS: its dependencies had 3 known vulnerabilities (2 high), which fail CI gate 12, and it was no longer updated. Writing `.xlsx` (F8 headcount export) is decided when F8 is built. | ExcelJS (vulnerable dependencies, unmaintained); SheetJS (npm version outdated; licensing/distribution concerns) |
| vCard | Small in-house parser with unit tests (`src/features/import/vcard-parser.ts`, F4b) | vCard is a simple text format; avoids an unmaintained dependency. Reads versions 2.1, 3.0 and 4.0; only the name, numbers and email are read, photos are skipped undecoded. | `vcf` npm package |
| ZIP | JSZip | Builds the ZIP in the browser. | fflate (faster, lower-level) |
| Translations | i18next + react-i18next | Mature, supports fallbacks and plurals. | FormatJS |
| PWA | vite-plugin-pwa (Workbox) | Generates the service worker and manifest. | Hand-written service worker |
| Unit tests | Vitest (+ `@vitest/coverage-v8` for the coverage report SonarQube reads, approved 2026-12-17) | Fast, works with Vite and TypeScript (for parsers, phone normalisation, text fitting). | Jest |
| Edge runtime tests | Deno test | Edge Functions run on Deno. | |
| Local backend | Supabase CLI (local stack with Docker) | Run database, migrations and functions on the laptop; migrations are files in Git. | Using only the cloud test project |
| Error tracking | Sentry (with personal data scrubbing) | Catch crashes in the field. Configured to strip names, phones, emails and tokens. | None in v1 |

## 7. Environments

| Environment | Frontend | Supabase project | Used for |
| --- | --- | --- | --- |
| **Local** | `vite dev` on the laptop | Local Supabase (CLI + Docker), with **Mailpit** as a fake inbox (no real email is sent) and Cloudflare's public Turnstile **test keys** (always pass). CI starts the same throw-away stack for every run | Development, fast test runs, CI access/API/E2E tests |
| **Preview** | Cloudflare Pages preview URL per pull request | `invite-test` | Testing a pull request on real phones; CI preview checks (logged out only: the real CAPTCHA stops automated logins; `tests/preview/`) |
| **Production** | Cloudflare Pages main domain | `invite-live` | Real couples |

- **Regions:** `invite-live` is in **Singapore** (requirements Q6). `invite-test` was created in **Seoul** (`ap-northeast-2`) and the owner chose to keep it (2026-12-16): a test project holds only synthetic data, and moving it means deleting and recreating it. Consequence: requests from Sri Lanka to `invite-test` take longer than to `invite-live`, so speed measured on previews (Lighthouse, NFR-08) is a little **pessimistic**. Final performance sign-off is done on the reference phone against a Singapore project.
- **Cloudflare Pages project `guests-webapp`** (created 2026-12-16): every pull request branch gets a preview address `<branch-or-id>.guests-webapp.pages.dev` (using `invite-test`). `guests-webapp.pages.dev` itself is the future **production** address: its automatic deployments stay **off** until go-live. The one deployment made when the project was created sits there meanwhile and uses `invite-test` (synthetic data only). The "never touch live" guard already refuses this address for tests.
- **Login emails on the cloud projects** (sign-up confirmation, password reset) go through **custom SMTP**, because Supabase's built-in sender only allows its default emails: those are English-only and their links lead to a code our `/auth/confirm` page doesn't accept. `invite-test` uses **Resend's free test sender** (`onboarding@resend.dev`, no own domain), which delivers only to the owner's own address: enough for manual tests. `invite-live` will use the own sending domain set up for F6. Settings checklist: TC-ACCOUNT-011.
- **Google sign-in (FR-01)** uses Supabase's Google provider with the PKCE flow. The page goes to Google in the same tab (no pop-up) and comes back to `/auth/callback`, which swaps the one-time code for a login (`src/features/accounts/AuthCallbackPage.tsx`) and never shows Google's error text. Supabase only sends people back to addresses on its allowed list: `/auth/confirm` and `/auth/callback` of the app (locally in `supabase/config.jsonc`, locked in by a unit test; on the cloud projects in the dashboard, including `https://*.guests-webapp.pages.dev/auth/callback` for previews). Google is **off locally**: automated tests stop at Supabase's sign-in address. Setup per cloud project: a Google Cloud OAuth client (web) whose redirect URI is `https://<project-ref>.supabase.co/auth/v1/callback`; its Client ID and secret go into the Supabase dashboard (Authentication → Providers → Google). Notes:
  - Supabase's CAPTCHA does not apply to Google sign-in; Google runs its own checks.
  - A Google login with the same email as an existing account joins that account; an unconfirmed password sign-up for that email is removed (protects against someone registering a person's email in advance). Checked by hand: TC-ACCOUNT-018, 019.
  - Google's screen names the Supabase address (`<project-ref>.supabase.co`) unless Supabase's paid custom-domain add-on is used (risks.md K-33).
- **Tests never touch `invite-live`.** CI only has `invite-test` credentials. The test setup refuses to run if the Supabase URL isn't the test project.
- Database changes are **migration files** in `supabase/migrations/`, applied to `invite-test` first, then to `invite-live` after approval.

## 8. Secrets and keys: where they live

| Secret | Where it's stored | Visible in browser? |
| --- | --- | --- |
| Supabase URL and **publishable (anon) key** | Cloudflare Pages environment variables; local `.env` (git-ignored) | Yes, by design. It's public and only allows what RLS allows. |
| Supabase **secret (service_role) key** | Supabase Edge Function secrets only (provided automatically as `SUPABASE_SECRET_KEYS` / `SUPABASE_SERVICE_ROLE_KEY`) | **Never** |
| Resend API key | Supabase Edge Function secrets; a separate **sending-only** key as the SMTP password in Supabase Auth settings (login emails, see section 7) | **Never** |
| Turnstile site key | Cloudflare Pages env variable | Yes (public by design) |
| Turnstile secret key | Supabase Edge Function secrets and Supabase Auth settings | **Never** |
| Google OAuth client secret | Supabase Auth settings (dashboard) | **Never** |
| Test users' passwords and test project keys for CI | GitHub Actions secrets | **Never** |

You will never be asked to paste a secret into chat. When a key is needed, the task will give exact steps to put it into the right dashboard or a local `.env` file.

## 9. Proposed folder structure

```text
guests_webapp/
├─ CLAUDE.md                  # project rules for Claude
├─ docs/                      # requirements, architecture, test docs
├─ functions/                 # Cloudflare Pages Functions (link preview for /r/*)
├─ src/                       # React app; main.tsx, App.tsx, router.tsx (all pages) and the "page not found" page sit here
│  ├─ features/               # one folder per feature: accounts, events, guests, import, cards, sending, rsvp, headcount
│  ├─ components/             # shared building blocks used by several features: page frame, language switch, form field, CAPTCHA box
│  ├─ lib/                    # shared helpers: supabase client, login state and route guards, phone, i18n, validation schemas
│  ├─ locales/                # si.json, ta.json, en.json
│  └─ assets/fonts/           # Noto Sans Sinhala / Tamil, etc.
├─ supabase/
│  ├─ migrations/             # SQL files: tables, RLS, grants, policies
│  └─ functions/              # Edge Functions (one folder each)
├─ tests/
│  ├─ e2e/                    # user journeys in the browser
│  ├─ api/                    # direct calls to Data API and Edge Functions
│  ├─ access/                 # user A vs user B checks for every table
│  ├─ visual/                 # screenshot comparisons (si, ta, en)
│  ├─ pages/                  # Page Objects
│  ├─ fixtures/               # logged-in users A and B, test data helpers
│  └─ manual/                 # manual test cases per feature
└─ .github/workflows/         # CI pipelines
```

## 10. Technical risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Sinhala/Tamil shaping differs between browsers (e.g. older iPhone Safari) | Names look wrong on cards | Bundle fonts; visual tests per browser; manual check on real iPhone and Android with tricky names. |
| Generating 500 cards uses too much memory on low-end phones | Browser tab crashes | Generate and upload one card at a time; release memory; resume where it stopped; recommend desktop for very large lists. |
| `wa.me` behaviour differs by phone and WhatsApp version (e.g. WhatsApp Business installed too) | Wrong app opens or text missing | Manual real-device testing on Android and iPhone each release. |
| Email lands in spam | Guests don't see invitations | Verified domain with SPF, DKIM and DMARC; plain, personal email content; no tracking pixels. |
| A service-role bug in an Edge Function bypasses RLS | Data leak across couples | Functions query only by token; code review checklist; API tests for every function with wrong tokens and other users' ids. |
| Link preview cached or logged with the token | One couple's event title shown for another link, or tokens in logs | `Cache-Control: private, no-store`; no URL logging in the Pages Function; API test checks headers. |
| Free-tier limits (storage, function calls, emails) | Service stops during a busy week | Monitor usage; upgrade before launch; generated cards stored at web size. |
| A cloud project's login signing keys are rotated | Supabase's `verify_jwt` gate may refuse valid login passes, so "Delete my account" stops working | Supabase's docs say to switch `verify_jwt` off for functions before rotating. The function's own `getUser` check keeps protecting it, so it is safe to switch off. Check this before any key rotation on invite-test or live. |
| Edge Function changes are not live until deployed | The cloud runs an old version of a function | Deploy with `npx supabase functions deploy <name>` to invite-test (owner's OK), then the preview checks run against it; live deploy is a release step. |
| Cloudflare labels Pages "legacy" (new features go to Workers first; seen 2026-12-16) | Pages could lose features or be retired, forcing a move | Pages kept for v1 (approved stack, preview links work as planned). If Cloudflare announces an end date, move to Workers with static assets: config file, the guard's preview address pattern, and the link-preview function (AD-08) change. |

## 11. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-08 | First draft for owner review. |
| 0.2 | 2026-12-08 | Owner decisions: pdf.js approved (AD-03); keep FR-29 AC5, add link-preview Pages Function (AD-08, section 3.4); Resend and Turnstile approved; AD-02 accepted. |
| 0.3 | 2026-12-10 | Issue #2: required Supabase Auth settings listed (incl. "Confirm phone" on to prevent sign-up revealing existing accounts); local environment uses Mailpit and Turnstile test keys; CI runs a throw-away local Supabase. Folder structure: added `src/components/` (shared building blocks) and noted that the router and "page not found" page sit in `src/`. |
| 0.4 | 2026-12-10 | Issue #3 (F2 Events): `events` table built (limits, deadline rule, column-level grants; `retention_until` deferred to NFR-04 work). Logged-in screens use TanStack Query; its cache is emptied on log out so the next person on the same browser sees nothing of the previous user. Event dates and times are shown using month names and patterns from the translation files (browsers disagree on Sinhala month names), never converted between time zones. |
| 0.5 | 2026-12-16 | Issue #1 Part 1b (cloud setup): `invite-test` stays in Seoul (owner decision); `invite-live` remains Singapore. Recorded in section 7 with its effect on performance measurements. Login emails on cloud projects go through custom SMTP (Resend's test sender on `invite-test`); section 8 lists the sending-only Resend key. Cloudflare Pages project `guests-webapp` created (previews per branch; production deployments off until go-live); risk added: Pages labelled "legacy". Security headers in `public/_headers` (NFR-07). Preview row: CI runs logged-out preview checks there. |
| 0.6 | 2026-12-17 | Issue #1 Part 1b: SonarQube Cloud connected (CI job, `sonar-project.properties`); `@vitest/coverage-v8` added to section 6.2 (owner approved). |
| 0.7 | 2026-12-19 | Issue #2 F1b (delete account): `delete-account` function built; rules for logged-in functions (`verify_jwt` on + `getUser`, admin key from `SUPABASE_SECRET_KEYS` with fallback, CORS list and its local caveat, handler/index split for unit tests); other devices notice a deleted account (start-up and tab-return check); two technical risks added (signing-key rotation, deploying functions). |
| 0.8 | 2026-12-22 | Issue #2 F1c (Google login): section 7 describes Google sign-in (PKCE, same-tab trip, `/auth/callback`, allowed return addresses, off locally, setup per cloud project, account joining by email, Supabase address shown on Google's screen). |
| 0.9 | 2026-12-22 | Issue #4 F3a (guest list): `guests` and `invitations` built with the columns F3a needs (section 4.2); phone rule: Sri Lankan numbers must be mobiles (owner decision); `save_guest` database function and the rules for app-called functions, with CI gate E (section 4.3); `libphonenumber-js` now installed (section 6.2). |
| 0.10 | 2026-12-24 | Issue #4 F3b step 1 (households, greetings, bulk changes): `households` built and `guests` gains `household_id`, `greeting`, `greeting_is_override` (section 4.2, owner decisions 2026-12-24); database functions `save_household`, `invite_guests`, `uninvite_guests`, `set_guests_greeting` and the extended `save_guest`; rule for trigger functions and `security definer` during account deletion (section 4.3). |
| 0.11 | 2026-12-27 | Issue #4 F3c (duplicate warnings): no database change. The duplicate check runs in the browser against the freshly read guest list (no phone numbers in web addresses, which end up in request logs); the `(owner_id, phone_e164)` index moves from F3c to F4 (add-guests link, server-side check). |
| 0.12 | 2026-12-29 | Issue #5 F4a step 1 (paste import): database function `import_guests` (section 4.3). No table changes. The duplicate check for imports runs in the browser, like F3c; the `(owner_id, phone_e164)` index still comes with the add-guests link (F4c). |
| 0.13 | 2026-12-30 | Issue #5 F4b step 1 (file import): `import_guests` reads a household name and events per row (section 4.3); no table changes. Section 6.2: read-excel-file replaces ExcelJS (owner decision). |
| 0.14 | 2026-12-30 | Issue #5 F4b step 2 (CSV and Excel screens): section 6.2 notes that PapaParse and read-excel-file load only when a file is chosen, and why the Excel reader runs without a worker (the CSP stays unchanged). |
| 0.15 | 2026-12-30 | Issue #5 F4b step 3 (contacts): section 6.2 vCard row names the in-house parser and what it reads. The Android contact picker is a browser feature (no library). |
