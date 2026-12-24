-- =====================================================================================
-- Migration: create_guests  (issue #4, F3a guest list)
--
-- What this does, in plain words:
--   1. Creates the "guests" table: one row per guest entry (a person, or a family invited
--      together, e.g. "Mr & Mrs Perera"). Each guest belongs to exactly one user (owner_id).
--   2. Creates the "invitations" table: one row per "guest X is invited to event Y". This IS the
--      wedding / homecoming tag of FR-10 (architecture section 4.2). Later features add the
--      sending status (F6) and the RSVP limits (F7) to these rows.
--   3. Creates save_guest(), a database function that saves a guest AND their event tags in one
--      go, so a dropped connection can never leave a guest half-saved (NFR-13).
--   When the user's login is deleted, all their guests and invitations go with it (FR-04).
--   When a guest is deleted, their invitations go with them (FR-08-AC6).
--   When an event is deleted, its invitations go with it, but the GUESTS stay in the list,
--   just without that event's tag (FR-07-AC2).
--
-- Security (project security rule 1), all in this same migration:
--   - Row Level Security ON for both tables; policies: owner_id = auth.uid() only.
--   - All automatic access removed, then only the exact rights needed GRANTed, column by column
--     (nobody can set or change owner_id or id).
--   - "Composite foreign keys" (owner_id, event_id) and (owner_id, guest_id): an invitation can
--     only point at an event AND a guest of the SAME owner, so user A can never tag their guest
--     with user B's event, or B's guest with A's event (architecture section 4.4).
--   - save_guest() runs with the CALLER's rights ("security invoker"), so every rule above still
--     applies inside it; visitors who are not logged in can't call it at all.
--   Access-control tests: tests/access/guests.spec.ts and tests/access/invitations.spec.ts.
--
-- The database repeats the form's rules (name required and at most 100 characters, phone in the
-- standard form, email shape), so calling the API directly can't save bad data
-- (architecture AD-10). Tests: tests/api/guests.spec.ts.
--
-- Not added yet (later parts, each with its own migration):
--   household and greeting columns (F3b), the phone index for duplicate checks (F3c),
--   the RSVP link code "rsvp_token" (F7; owner decision 2026-12-22).
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- 1. The guests table
-- -------------------------------------------------------------------------------------
create table public.guests (
  -- A random id for the guest (not a counting number, so ids can't be guessed in order).
  id uuid primary key default gen_random_uuid(),

  -- Who owns the guest: the logged-in user who added them. Filled in by the database from the
  -- login, never sent by the app. "on delete cascade": deleting the login deletes the guest.
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  -- The guest's name, in Sinhala, Tamil or English, stored exactly as typed (FR-08-AC2).
  -- Required (FR-08-AC1): it may not be empty or only spaces. At most 100 characters (FR-08-AC7).
  full_name text not null check (
    char_length(full_name) between 1 and 100
    and btrim(full_name) <> ''
  ),

  -- Optional phone number, ALWAYS in the standard "E.164" form made by the app (FR-08-AC3),
  -- e.g. +94771234567. The two rules mean:
  --   1. a "+", then 7 to 15 digits, the first one not 0 (the E.164 shape: no spaces, no 07X);
  --   2. a Sri Lankan number (+94) must be a MOBILE: +947 and 8 more digits
  --      (owner decision 2026-12-22: landlines can't receive WhatsApp).
  -- So "0771234567" or "077 123 4567" sent straight to the API are refused: only the app's
  -- standard form can be saved, which keeps duplicate checks (FR-12) reliable.
  phone_e164 text check (
    phone_e164 ~ '^\+[1-9][0-9]{6,14}$'
    and (phone_e164 !~ '^\+94' or phone_e164 ~ '^\+947[0-9]{8}$')
  ),

  -- Optional email address (FR-08-AC5). At most 254 characters, and shaped like
  -- name@example.com: no spaces, exactly one "@", and a dot in the part after it.
  -- (The app's own check is stricter; this is the safety net for direct API calls.)
  email text check (
    char_length(email) <= 254
    and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  ),

  -- When the row was created and last changed (filled in automatically).
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- The unique (owner_id, id) pair that invitations (and later tables) point to (section 4.4).
  constraint guests_owner_id_id_key unique (owner_id, id)
);

comment on table public.guests is
  'A couple''s guest entries (person or family). Owner = owner_id (= auth.uid()).';


-- -------------------------------------------------------------------------------------
-- 2. The invitations table ("guest X is invited to event Y" = the event tag of FR-10)
-- -------------------------------------------------------------------------------------
create table public.invitations (
  -- A random id for the invitation.
  id uuid primary key default gen_random_uuid(),

  -- Who owns the invitation: the logged-in user (filled in by the database from the login).
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  -- Which event, and which guest.
  event_id uuid not null,
  guest_id uuid not null,

  -- When the row was created and last changed (filled in automatically).
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- The event must belong to the SAME owner as the invitation (section 4.4). The database checks
  -- that the pair (owner_id, event_id) exists in events; for someone else's event it doesn't,
  -- so the row is refused. "on delete cascade": deleting the event deletes its invitations,
  -- while the guests themselves stay (FR-07-AC2).
  constraint invitations_event_same_owner
    foreign key (owner_id, event_id) references public.events (owner_id, id) on delete cascade,

  -- The guest must belong to the SAME owner too. Deleting the guest deletes their invitations.
  constraint invitations_guest_same_owner
    foreign key (owner_id, guest_id) references public.guests (owner_id, id) on delete cascade,

  -- A guest is invited to each event at most once.
  constraint invitations_event_id_guest_id_key unique (event_id, guest_id)
);

-- Lets the database quickly find a guest's invitations (to show their tags, and to delete them
-- together with the guest). Finding an event's invitations already uses the unique pair above.
create index invitations_owner_id_guest_id_idx on public.invitations (owner_id, guest_id);

comment on table public.invitations is
  'Guest invited to an event (the event tag, FR-10). Owner = owner_id (= auth.uid()).';


-- -------------------------------------------------------------------------------------
-- 3. Row Level Security: the database checks EVERY request against the policies below
-- -------------------------------------------------------------------------------------
alter table public.guests enable row level security;
alter table public.invitations enable row level security;


-- -------------------------------------------------------------------------------------
-- 4. API rights (grants): start from nothing, then allow only what is needed
-- -------------------------------------------------------------------------------------
-- Remove every right from visitors who are not logged in ("anon") and from logged-in users.
revoke all on table public.guests from anon, authenticated;
revoke all on table public.invitations from anon, authenticated;

-- guests: logged-in users may READ, ADD, CHANGE and DELETE (the policies below limit all four
-- to their own rows). Adding and changing is allowed for these three columns ONLY. Not in the
-- list: id (made by the database), owner_id (always the logged-in user), created_at / updated_at
-- (set by the database). Sending any of them is refused.
grant select on table public.guests to authenticated;
grant insert (full_name, phone_e164, email) on table public.guests to authenticated;
grant update (full_name, phone_e164, email) on table public.guests to authenticated;
grant delete on table public.guests to authenticated;

-- invitations: logged-in users may READ, ADD (choosing only the event and the guest) and DELETE.
-- No CHANGE right at all: to move a guest to another event, the app deletes one invitation and
-- adds another. (F6 and F7 will add the columns that may be changed, with their own grants.)
grant select on table public.invitations to authenticated;
grant insert (event_id, guest_id) on table public.invitations to authenticated;
grant delete on table public.invitations to authenticated;

-- Deliberately NOT granted: anything at all to "anon". Guests will reach their own details only
-- through Edge Functions that check their RSVP link (architecture AD-04).


-- -------------------------------------------------------------------------------------
-- 5. Policies: which ROWS each user may touch
-- -------------------------------------------------------------------------------------
-- "(select auth.uid())" = the id of the logged-in user (written as a sub-select so Postgres
-- works it out once per query, which is faster).

-- guests, read: only your own guests. Other users' guests are simply invisible.
create policy "guests_select_own"
  on public.guests
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

-- guests, add: the new row must belong to you (owner_id is filled from your login anyway;
-- this policy is the second lock on the same door).
create policy "guests_insert_own"
  on public.guests
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

-- guests, change: only your own guests ("using"), and the row must still be yours afterwards
-- ("with check").
create policy "guests_update_own"
  on public.guests
  for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- guests, delete: only your own guests.
create policy "guests_delete_own"
  on public.guests
  for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- invitations, read: only your own invitations.
create policy "invitations_select_own"
  on public.invitations
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

-- invitations, add: the new row must belong to you. (That its event and guest are yours too is
-- checked by the two "same owner" foreign keys above.)
create policy "invitations_insert_own"
  on public.invitations
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

-- invitations, delete: only your own invitations.
create policy "invitations_delete_own"
  on public.invitations
  for delete
  to authenticated
  using (owner_id = (select auth.uid()));


-- -------------------------------------------------------------------------------------
-- 6. Keep "updated_at" correct automatically
-- -------------------------------------------------------------------------------------
-- Re-uses the small set_updated_at() function created in the profiles migration.
create trigger guests_set_updated_at
  before update on public.guests
  for each row
  execute function public.set_updated_at();

create trigger invitations_set_updated_at
  before update on public.invitations
  for each row
  execute function public.set_updated_at();


-- -------------------------------------------------------------------------------------
-- 7. save_guest(): save a guest and their event tags in ONE step
-- -------------------------------------------------------------------------------------
-- Why a function: saving a guest means changing two tables (the guest, then the invitations).
-- Done as two separate calls, a dropped connection between them would leave the guest saved
-- with the wrong events. A function runs as one "transaction": everything is saved, or nothing.
--
-- In:
--   p_guest_id   : the guest to change, or null to add a new guest
--   p_full_name, p_phone_e164, p_email : the guest's details (already checked by the app;
--                  the table's rules above check them again)
--   p_event_ids  : the events the guest should be invited to after saving (all of them:
--                  events not in the list lose this guest, new ones gain them)
-- Out: the guest's id.
-- Errors:
--   P0002 "guest not found": p_guest_id is not one of YOUR guests (wrong id, deleted, or
--          another user's guest: RLS hides it, so the three cases look the same)
--   23503 (foreign key): an event id is not one of YOUR events
--   23514 (check): a detail breaks a table rule (e.g. a name over 100 characters)
--
-- "security invoker": the function runs with the rights of the logged-in CALLER, so the
-- grants and RLS policies above apply to every statement inside it, exactly as if the app had
-- sent each statement itself. It can't do anything the caller couldn't do directly.
-- "set search_path = ''": every table name below is written in full (public.guests), so nobody
-- can trick the function into using a look-alike table.
create function public.save_guest(
  p_guest_id uuid,
  p_full_name text,
  p_phone_e164 text,
  p_email text,
  p_event_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- The id of the saved guest.
  saved_id uuid;
begin
  if p_guest_id is null then
    -- Step 1a: a new guest. owner_id is filled in from the login by the column default.
    insert into public.guests (full_name, phone_e164, email)
    values (p_full_name, p_phone_e164, p_email)
    returning id into saved_id;
  else
    -- Step 1b: an existing guest. RLS only lets this touch the caller's own guest.
    update public.guests
    set full_name = p_full_name,
        phone_e164 = p_phone_e164,
        email = p_email
    where id = p_guest_id
    returning id into saved_id;

    -- Nothing changed → not the caller's guest (or it no longer exists). Stop here; nothing
    -- below runs and nothing is saved.
    if saved_id is null then
      raise exception 'guest not found' using errcode = 'P0002';
    end if;
  end if;

  -- Step 2: remove the guest from events that are no longer ticked.
  -- "<> all (list)" = "not in the list"; an empty or missing list removes every tag.
  delete from public.invitations
  where guest_id = saved_id
    and event_id <> all (coalesce(p_event_ids, '{}'));

  -- Step 3: add the guest to newly ticked events. Events the guest is already invited to are
  -- skipped ("on conflict do nothing"). An event id that is not the caller's own event is
  -- refused by the "same owner" foreign key, which cancels the WHOLE save (step 1 included).
  insert into public.invitations (event_id, guest_id)
  select distinct ticked.event_id, saved_id
  from unnest(coalesce(p_event_ids, '{}')) as ticked(event_id)
  on conflict (event_id, guest_id) do nothing;

  return saved_id;
end;
$$;

comment on function public.save_guest(uuid, text, text, text, uuid[]) is
  'Add or change one guest and set the events they are invited to, all in one transaction.';

-- Who may call it: logged-in users only. Postgres lets everyone ("public") call new functions,
-- and Supabase also gives "anon" that right automatically, so both are removed first.
revoke execute on function public.save_guest(uuid, text, text, text, uuid[]) from public, anon;
grant execute on function public.save_guest(uuid, text, text, text, uuid[]) to authenticated;
