-- =====================================================================================
-- Migration: create_events  (issue #3, F2 Events)
--
-- What this does, in plain words:
--   Creates the "events" table: one row per function a couple is organising (the wedding,
--   the homecoming). Each event belongs to exactly one user (owner_id). When the user's login
--   is deleted, their events are deleted automatically (FR-04).
--
-- Security (project security rule 1), all in this same migration:
--   1. Row Level Security is turned ON.
--   2. All automatic access is removed, then only the exact rights needed are GRANTed,
--      column by column, so nobody can set or change owner_id, id or the dates themselves.
--   3. Policies: a user can only ever see, add, change and delete THEIR OWN events
--      (owner_id = auth.uid()).
--   4. A unique (owner_id, id) pair, so later tables (invitations, card templates...) can use
--      a "composite foreign key" and can never point at another user's event
--      (docs/architecture.md section 4.4).
--   Access-control test: tests/access/events.spec.ts (user A vs user B, and anon).
--
-- The database repeats the form's rules (required fields, lengths, https-only map link,
-- deadline not after the event), so calling the API directly can't save bad data
-- (architecture AD-10). Tests: tests/api/events.spec.ts.
--
-- Not added yet: "retention_until" (automatic deletion 180 days after the event). It comes
-- with the retention work for NFR-04.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- 1. The table
-- -------------------------------------------------------------------------------------
create table public.events (
  -- A random id for the event (not a counting number, so ids can't be guessed in order).
  id uuid primary key default gen_random_uuid(),

  -- Who owns the event: the logged-in user who created it.
  -- "default auth.uid()": filled in by the database from the login, never sent by the app.
  -- "on delete cascade": when the login is deleted, the event is deleted too (FR-04).
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  -- Wedding or homecoming: the only two event types in v1 (FR-05-AC1).
  type text not null check (type in ('wedding', 'homecoming')),

  -- Event title, e.g. "Nimali & Kasun's Wedding". Required (FR-05-AC2): it may not be empty or
  -- only spaces ("btrim" removes spaces at both ends before counting). Max 120 characters.
  title text not null check (char_length(btrim(title)) between 1 and 120),

  -- Optional couple names, e.g. "Nimali & Kasun". Used later on RSVP pages and link previews.
  couple_names text check (char_length(couple_names) <= 120),

  -- The day of the event (required). A plain date, with no time zone: it is a Sri Lankan date.
  event_date date not null,

  -- Optional start time, e.g. 16:30. Plain "wall-clock" time in Sri Lanka (Asia/Colombo).
  -- It is shown exactly as typed, never converted, so relatives abroad see the Sri Lankan time.
  start_time time,

  -- Venue name (required, max 150 characters) and optional address (max 300 characters).
  venue_name text not null check (char_length(btrim(venue_name)) between 1 and 150),
  venue_address text check (char_length(venue_address) <= 300),

  -- Optional map link. Only "https://" links are allowed (FR-05-AC3), so a link like
  -- "javascript:..." or a plain "http://" link can never be saved. The pattern means:
  --   https://  then a host name (no spaces, no "@", "/", "?" or "#")
  --   then optionally a path or query, with no spaces anywhere.
  -- "@" is refused in the host part so a link can't hide its real website behind a fake name
  -- (e.g. https://maps.google.com@bad.example really goes to bad.example).
  map_url text check (
    char_length(map_url) <= 500
    and map_url ~ '^https://[^[:space:]/?#@]+([/?#][^[:space:]]*)?$'
  ),

  -- Optional last day for replies. It may not be after the event itself.
  rsvp_deadline date,

  -- The language of the invitation wording for this event: Sinhala, Tamil or English (FR-21-AC3).
  language text not null default 'en' check (language in ('si', 'ta', 'en')),

  -- When the row was created and last changed (filled in automatically).
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- The RSVP deadline must be on or before the event date (when a deadline is set).
  constraint events_rsvp_deadline_not_after_event
    check (rsvp_deadline is null or rsvp_deadline <= event_date),

  -- The unique (owner_id, id) pair that later tables point to (architecture 4.4).
  -- It also gives the database a quick way to find "all events of this owner".
  constraint events_owner_id_id_key unique (owner_id, id)
);

comment on table public.events is
  'A couple''s events (wedding / homecoming). Owner = owner_id (= auth.uid()).';


-- -------------------------------------------------------------------------------------
-- 2. Row Level Security: the database checks EVERY request against the policies below
-- -------------------------------------------------------------------------------------
alter table public.events enable row level security;


-- -------------------------------------------------------------------------------------
-- 3. API rights (grants): start from nothing, then allow only what is needed
-- -------------------------------------------------------------------------------------
-- Remove every right from visitors who are not logged in ("anon") and from logged-in users.
revoke all on table public.events from anon, authenticated;

-- Logged-in users may READ events (the policy below limits this to their own rows).
grant select on table public.events to authenticated;

-- Logged-in users may ADD events, but may only fill in these columns.
-- Not in the list: id (random, made by the database), owner_id (always the logged-in user),
-- created_at / updated_at (set by the database). Sending any of them is refused.
grant insert (
  type, title, couple_names, event_date, start_time,
  venue_name, venue_address, map_url, rsvp_deadline, language
) on table public.events to authenticated;

-- Logged-in users may CHANGE the same columns, and nothing else. In particular owner_id can't
-- be changed, so an event can never be "moved" to another user.
grant update (
  type, title, couple_names, event_date, start_time,
  venue_name, venue_address, map_url, rsvp_deadline, language
) on table public.events to authenticated;

-- Logged-in users may DELETE events (the policy below limits this to their own rows).
grant delete on table public.events to authenticated;

-- Deliberately NOT granted: anything at all to "anon". Guests will see event details only
-- through Edge Functions that check their RSVP token (architecture AD-04).


-- -------------------------------------------------------------------------------------
-- 4. Policies: which ROWS each user may touch
-- -------------------------------------------------------------------------------------
-- "(select auth.uid())" = the id of the logged-in user (written as a sub-select so Postgres
-- works it out once per query, which is faster).

-- Read: only your own events. Other users' events are simply invisible.
create policy "events_select_own"
  on public.events
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

-- Add: the new row must belong to you. (owner_id is filled from your login anyway; this policy
-- is the second lock on the same door.)
create policy "events_insert_own"
  on public.events
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

-- Change: only your own events ("using"), and the row must still be yours afterwards
-- ("with check").
create policy "events_update_own"
  on public.events
  for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Delete: only your own events.
create policy "events_delete_own"
  on public.events
  for delete
  to authenticated
  using (owner_id = (select auth.uid()));


-- -------------------------------------------------------------------------------------
-- 5. Keep "updated_at" correct automatically
-- -------------------------------------------------------------------------------------
-- Re-uses the small set_updated_at() function created in the profiles migration.
create trigger events_set_updated_at
  before update on public.events
  for each row
  execute function public.set_updated_at();
