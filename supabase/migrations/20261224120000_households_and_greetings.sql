-- =====================================================================================
-- Migration: households_and_greetings  (issue #4, F3b households, greetings and bulk changes)
--
-- What this does, in plain words:
--   1. Creates the "households" table: a family group with a name (e.g. "Perera family") and
--      ONE main contact, who will later be the only member to get the card and RSVP link
--      (FR-09-AC2, built in F6).
--   2. Adds three columns to "guests":
--        household_id          : the household the guest belongs to (at most one, FR-09-AC5)
--        greeting              : how the guest is addressed: 'you', 'both' (both of you) or
--                                'family' (whole family) (FR-11)
--        greeting_is_override  : true when the couple chose this guest's greeting on the guest's
--                                OWN form; the list shows a small marker for it (FR-11-AC3)
--   3. Makes the database keep these rules by itself:
--        - the main contact is always a member of their household; moving them out, or deleting
--          them while other members remain, is refused until a new main contact is chosen
--          (FR-09-AC4; owner decision 2026-12-24);
--        - a household whose last member leaves or is deleted disappears too;
--        - joining a household switches the greeting to 'family', leaving switches it back to
--          'you', unless the guest has their own greeting (FR-11-AC5; owner decision 2026-12-24).
--   4. Adds database functions that change many guests in ONE step, all or nothing (NFR-13):
--        invite_guests / uninvite_guests : give or remove one event's tag (FR-10-AC2)
--        set_guests_greeting             : set the greeting of many guests (FR-11-AC1)
--        save_household                  : create or change a household and its members
--      and extends save_guest() with the household and greeting.
--
-- Security (project security rule 1), all in this same migration:
--   - Row Level Security ON for households; policies: owner_id = auth.uid() only.
--   - All automatic access removed, then only the exact rights needed GRANTed, column by column
--     (nobody can set or change owner_id or id).
--   - "Composite foreign keys" (owner_id, ...): a guest can only join a household of the SAME
--     owner, and a household's main contact can only be a guest of the same owner
--     (architecture section 4.4).
--   - Every new function the app calls runs with the CALLER's rights ("security invoker"), so all
--     of the above still applies inside it; visitors who are not logged in can't call any of them.
--     The one exception is the small "delete an empty household" trigger (section 7c): it runs
--     with the owner's rights so that deleting an ACCOUNT still works, and it can only ever delete
--     the one empty household a guest just left. Nobody can call it through the API.
--   Access-control tests: tests/access/households.spec.ts, plus guests.spec.ts and
--   invitations.spec.ts for the bulk functions. Rule tests: tests/api/households.spec.ts and
--   tests/api/guest-bulk.spec.ts. Account deletion with a household: tests/api/delete-account.spec.ts.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- 1. The households table
-- -------------------------------------------------------------------------------------
create table public.households (
  -- A random id for the household (not a counting number, so ids can't be guessed in order).
  id uuid primary key default gen_random_uuid(),

  -- Who owns the household: the logged-in user. Filled in by the database from the login,
  -- never sent by the app. "on delete cascade": deleting the login deletes the household.
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  -- The household's name, in Sinhala, Tamil or English, stored exactly as typed.
  -- Required: not empty or only spaces. At most 100 characters, like a guest's name.
  name text not null check (
    char_length(name) between 1 and 100
    and btrim(name) <> ''
  ),

  -- The main contact: one of the household's own members (FR-09-AC1). Required: a household
  -- always has one. The rule "must be a member" is the foreign key added in section 3.
  main_contact_guest_id uuid not null,

  -- When the row was created and last changed (filled in automatically).
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- The unique (owner_id, id) pair that guests point to (section 4.4).
  constraint households_owner_id_id_key unique (owner_id, id)
);

comment on table public.households is
  'Family groups of a couple''s guests, with one main contact. Owner = owner_id (= auth.uid()).';


-- -------------------------------------------------------------------------------------
-- 2. The new guest columns
-- -------------------------------------------------------------------------------------
alter table public.guests
  -- The household the guest belongs to, or null for none. ONE column, so a guest can belong
  -- to at most one household (FR-09-AC5).
  add column household_id uuid,

  -- How the guest is addressed (FR-11). Existing and new guests start as 'you' (FR-11-AC5);
  -- the trigger in section 7 switches it to 'family' when they join a household.
  add column greeting text not null default 'you'
    check (greeting in ('you', 'both', 'family')),

  -- true = the couple chose this greeting on the guest's own form (FR-11-AC2, AC3).
  -- false = the greeting came from the default or from a bulk change.
  add column greeting_is_override boolean not null default false,

  -- The household must belong to the SAME owner as the guest (section 4.4): for someone else's
  -- household the pair (owner_id, household_id) doesn't exist, so the change is refused.
  -- "on delete set null (household_id)": deleting a household keeps its guests, it only empties
  -- their household_id (owner_id is left alone).
  add constraint guests_household_same_owner
    foreign key (owner_id, household_id)
    references public.households (owner_id, id)
    on delete set null (household_id),

  -- The (owner_id, id, household_id) trio that a household's main contact points to (section 3).
  -- id alone is already unique, so this only exists to make that link possible.
  add constraint guests_owner_id_id_household_id_key unique (owner_id, id, household_id);

-- Lets the database quickly find a household's members (to show them together, and to empty
-- their household_id when the household is deleted).
create index guests_owner_id_household_id_idx on public.guests (owner_id, household_id);


-- -------------------------------------------------------------------------------------
-- 3. "The main contact is a member of this household" (FR-09-AC4)
-- -------------------------------------------------------------------------------------
-- The household points at the guest row (same owner, the main contact's id, AND this household's
-- id as the guest's household_id). So the link only holds while the main contact really is a
-- member. If the main contact moves to another household, leaves, or is deleted while the
-- household still exists, the link breaks and the change is refused (error 23503).
--
-- "deferrable initially deferred": the check is made at the END of the save, not after every
-- single statement. That allows a household to be created (the household first, then its
-- members join) and the main contact to be swapped, in one step, by save_household() below.
alter table public.households
  add constraint households_main_contact_is_member
    foreign key (owner_id, main_contact_guest_id, id)
    references public.guests (owner_id, id, household_id)
    deferrable initially deferred;

-- Lets the database quickly check "is this guest someone's main contact?" when a guest is
-- deleted or moved.
create index households_owner_id_main_contact_idx
  on public.households (owner_id, main_contact_guest_id);


-- -------------------------------------------------------------------------------------
-- 4. Row Level Security for households
-- -------------------------------------------------------------------------------------
alter table public.households enable row level security;


-- -------------------------------------------------------------------------------------
-- 5. API rights (grants): start from nothing, then allow only what is needed
-- -------------------------------------------------------------------------------------
-- Remove every right from visitors who are not logged in ("anon") and from logged-in users.
revoke all on table public.households from anon, authenticated;

-- households: logged-in users may READ, ADD, CHANGE and DELETE (the policies below limit all
-- four to their own rows), choosing only the name and the main contact. Not in the list:
-- id, owner_id, created_at, updated_at (all set by the database).
grant select on table public.households to authenticated;
grant insert (name, main_contact_guest_id) on table public.households to authenticated;
grant update (name, main_contact_guest_id) on table public.households to authenticated;
grant delete on table public.households to authenticated;

-- guests: the three new columns may also be filled in and changed (on top of full_name,
-- phone_e164 and email from the F3a migration). owner_id and id stay locked.
grant insert (household_id, greeting, greeting_is_override) on table public.guests to authenticated;
grant update (household_id, greeting, greeting_is_override) on table public.guests to authenticated;

-- Deliberately NOT granted: anything at all to "anon".


-- -------------------------------------------------------------------------------------
-- 6. Policies: which household ROWS each user may touch
-- -------------------------------------------------------------------------------------
-- "(select auth.uid())" = the id of the logged-in user (worked out once per query).

-- read: only your own households. Other users' households are simply invisible.
create policy "households_select_own"
  on public.households
  for select
  to authenticated
  using (owner_id = (select auth.uid()));

-- add: the new row must belong to you (owner_id is filled from your login anyway; this policy
-- is the second lock on the same door).
create policy "households_insert_own"
  on public.households
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

-- change: only your own households, and the row must still be yours afterwards.
create policy "households_update_own"
  on public.households
  for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- delete: only your own households. Their guests stay (section 2: "on delete set null").
create policy "households_delete_own"
  on public.households
  for delete
  to authenticated
  using (owner_id = (select auth.uid()));


-- -------------------------------------------------------------------------------------
-- 7. Automatic rules (triggers)
-- -------------------------------------------------------------------------------------

-- 7a. Keep households.updated_at correct (the small function from the profiles migration).
create trigger households_set_updated_at
  before update on public.households
  for each row
  execute function public.set_updated_at();

-- 7b. The greeting follows the household (FR-11-AC5; owner decision 2026-12-24).
-- Runs just BEFORE a guest is added, or their household_id is changed, and adjusts the row:
--   - a guest with their OWN greeting (greeting_is_override) is never touched;
--   - a new guest added straight into a household starts as 'family';
--   - a guest who joins a household (or moves to another one) gets 'family';
--   - a guest who leaves their household (or whose household is deleted) gets 'you'.
-- Bulk greetings (set_guests_greeting below) don't change household_id, so they are not undone.
create function public.guest_greeting_follows_household()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Step 1: the couple chose this guest's greeting themselves: keep it.
  if new.greeting_is_override then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Step 2: a new guest. Only a guest added INTO a household changes (from the default).
    if new.household_id is not null then
      new.greeting := 'family';
    end if;
  elsif new.household_id is distinct from old.household_id then
    -- Step 3: an existing guest whose household really changed (not just re-sent unchanged).
    new.greeting := case when new.household_id is null then 'you' else 'family' end;
  end if;

  return new;
end;
$$;

-- Nobody may call this function directly through the API (it is only for the trigger).
revoke execute on function public.guest_greeting_follows_household() from public, anon, authenticated;

create trigger guests_greeting_follows_household
  before insert or update of household_id on public.guests
  for each row
  execute function public.guest_greeting_follows_household();

-- 7c. A household without members disappears.
-- Runs just AFTER a guest is deleted or leaves a household (old.household_id = the household
-- they were in). If nobody is left in that household, it is deleted.
-- Why: a household must always have a main contact who is a member (section 3), so an empty
-- household can't exist. This also covers "delete the only member" (owner decision 2026-12-24):
-- the household goes with them. With other members left, nothing is deleted here, and section 3
-- refuses the change if the guest was the main contact.
--
-- "security definer" = runs with the rights of the function's owner, not the caller. Needed
-- because when an ACCOUNT is deleted (FR-04), Supabase's login service removes the user's guests,
-- and that service has no rights on our tables: without this, deleting an account that has a
-- household would fail. It is safe because it can only ever delete ONE household: the one the
-- guest just left (old.household_id), and only when it has no members. That household always
-- belongs to the same owner as the guest (the "same owner" foreign key in section 2), and the
-- guest change itself was already allowed by the RLS rules.
-- "set search_path = ''": every table name is written in full, so nobody can trick the function
-- into using a look-alike table.
create function public.delete_empty_household()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.households h
  where h.id = old.household_id
    and not exists (
      select 1 from public.guests g where g.household_id = old.household_id
    );
  -- An AFTER trigger's answer is ignored; null is the usual "nothing to change".
  return null;
end;
$$;

-- Nobody may call this function directly through the API (it is only for the trigger).
revoke execute on function public.delete_empty_household() from public, anon, authenticated;

create trigger guests_delete_empty_household
  after delete or update of household_id on public.guests
  for each row
  when (old.household_id is not null)
  execute function public.delete_empty_household();


-- -------------------------------------------------------------------------------------
-- 8. save_guest(): now also saves the household and the greeting
-- -------------------------------------------------------------------------------------
-- The F3a version had five inputs. It is replaced (not kept alongside), so the app can't
-- accidentally call the old one and lose a guest's household.
drop function public.save_guest(uuid, text, text, text, uuid[]);

-- In:
--   p_guest_id   : the guest to change, or null to add a new guest
--   p_full_name, p_phone_e164, p_email : the guest's details (checked again by the table rules)
--   p_event_ids  : ALL the events the guest should be invited to after saving
--   p_household_id : the household to belong to, or null for none
--   p_greeting   : 'you', 'both' or 'family'
--   p_greeting_is_override : true when the couple chose this greeting on the guest's own form
-- Out: the guest's id.
-- Errors:
--   P0002 "guest not found": p_guest_id is not one of YOUR guests
--   23503 (foreign key): an event or household is not one of YOURS, or the guest is the main
--          contact of a household with other members and the change would take them out of it
--   23514 (check): a detail breaks a table rule (e.g. a name over 100 characters)
-- "security invoker" and "set search_path = ''": see the F3a migration (same reasons).
create function public.save_guest(
  p_guest_id uuid,
  p_full_name text,
  p_phone_e164 text,
  p_email text,
  p_event_ids uuid[],
  p_household_id uuid,
  p_greeting text,
  p_greeting_is_override boolean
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
    -- The greeting trigger (7b) turns 'you' into 'family' when a household is given.
    insert into public.guests (
      full_name, phone_e164, email, household_id, greeting, greeting_is_override
    )
    values (
      p_full_name, p_phone_e164, p_email, p_household_id, p_greeting, p_greeting_is_override
    )
    returning id into saved_id;
  else
    -- Step 1b: an existing guest. RLS only lets this touch the caller's own guest.
    update public.guests
    set full_name = p_full_name,
        phone_e164 = p_phone_e164,
        email = p_email,
        household_id = p_household_id,
        greeting = p_greeting,
        greeting_is_override = p_greeting_is_override
    where id = p_guest_id
    returning id into saved_id;

    -- Nothing changed → not the caller's guest (or it no longer exists). Stop here.
    if saved_id is null then
      raise exception 'guest not found' using errcode = 'P0002';
    end if;
  end if;

  -- Step 2: remove the guest from events that are no longer ticked.
  delete from public.invitations
  where guest_id = saved_id
    and event_id <> all (coalesce(p_event_ids, '{}'));

  -- Step 3: add the guest to newly ticked events (already-invited ones are skipped). An event
  -- that is not the caller's own is refused by the "same owner" foreign key, which cancels the
  -- WHOLE save.
  insert into public.invitations (event_id, guest_id)
  select distinct ticked.event_id, saved_id
  from unnest(coalesce(p_event_ids, '{}')) as ticked(event_id)
  on conflict (event_id, guest_id) do nothing;

  return saved_id;
end;
$$;

comment on function public.save_guest(uuid, text, text, text, uuid[], uuid, text, boolean) is
  'Add or change one guest, their household, greeting and events, all in one transaction.';

-- Who may call it: logged-in users only ("public" and "anon" get the right automatically).
revoke execute on function public.save_guest(uuid, text, text, text, uuid[], uuid, text, boolean)
  from public, anon;
grant execute on function public.save_guest(uuid, text, text, text, uuid[], uuid, text, boolean)
  to authenticated;


-- -------------------------------------------------------------------------------------
-- 9. Bulk changes: one event's tag for many guests (FR-10-AC2)
-- -------------------------------------------------------------------------------------
-- invite_guests(): invite many guests to one event in ONE step.
-- In:  p_guest_ids (the ticked guests), p_event_id (the event).
-- Out: how many guests were NEWLY invited (guests already invited are skipped).
-- Only the caller's OWN guests are invited: other ids (another user's, or deleted meanwhile)
-- are invisible under RLS, so they are skipped. An event that is not the caller's own is refused
-- by the invitations' "same owner" foreign key (error 23503), and then nothing is saved.
create function public.invite_guests(p_guest_ids uuid[], p_event_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- How many invitations were added.
  added integer;
begin
  insert into public.invitations (event_id, guest_id)
  select p_event_id, g.id
  from public.guests g
  where g.id = any (coalesce(p_guest_ids, '{}'))
  on conflict (event_id, guest_id) do nothing;

  get diagnostics added = row_count;
  return added;
end;
$$;

comment on function public.invite_guests(uuid[], uuid) is
  'Invite many guests to one event in one step (FR-10-AC2). Returns how many were newly invited.';

-- uninvite_guests(): remove many guests from one event in ONE step.
-- Out: how many invitations were removed. RLS limits it to the caller's own invitations.
-- (Later, F7: removing an invitation also removes its RSVP reply; risk K-18 asks for a warning.)
create function public.uninvite_guests(p_guest_ids uuid[], p_event_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- How many invitations were removed.
  removed integer;
begin
  delete from public.invitations
  where event_id = p_event_id
    and guest_id = any (coalesce(p_guest_ids, '{}'));

  get diagnostics removed = row_count;
  return removed;
end;
$$;

comment on function public.uninvite_guests(uuid[], uuid) is
  'Remove many guests from one event in one step (FR-10-AC2). Returns how many were removed.';

revoke execute on function public.invite_guests(uuid[], uuid) from public, anon;
revoke execute on function public.uninvite_guests(uuid[], uuid) from public, anon;
grant execute on function public.invite_guests(uuid[], uuid) to authenticated;
grant execute on function public.uninvite_guests(uuid[], uuid) to authenticated;


-- -------------------------------------------------------------------------------------
-- 10. Bulk change: the greeting of many guests (FR-11-AC1)
-- -------------------------------------------------------------------------------------
-- set_guests_greeting(): give many guests the same greeting in ONE step.
-- In:  p_guest_ids (the ticked guests), p_greeting ('you', 'both' or 'family').
-- Out: how many guests were changed.
-- Owner decision 2026-12-24: ticked guests with their OWN greeting are changed too (the app
-- warns first), and lose their marker (greeting_is_override = false). Guests who are NOT ticked
-- are never touched, so their own greetings stay (FR-11-AC2).
-- A wrong greeting value is refused by the column's check (error 23514), and nothing changes.
create function public.set_guests_greeting(p_guest_ids uuid[], p_greeting text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- How many guests were changed.
  changed integer;
begin
  update public.guests
  set greeting = p_greeting,
      greeting_is_override = false
  where id = any (coalesce(p_guest_ids, '{}'));

  get diagnostics changed = row_count;
  return changed;
end;
$$;

comment on function public.set_guests_greeting(uuid[], text) is
  'Set the greeting of many guests in one step (FR-11-AC1). Returns how many were changed.';

revoke execute on function public.set_guests_greeting(uuid[], text) from public, anon;
grant execute on function public.set_guests_greeting(uuid[], text) to authenticated;


-- -------------------------------------------------------------------------------------
-- 11. save_household(): create or change a household and its members in ONE step (FR-09)
-- -------------------------------------------------------------------------------------
-- In:
--   p_household_id    : the household to change, or null to create one
--   p_name            : its name
--   p_member_ids      : ALL its members after saving (guests not in the list leave it; guests
--                       in another household move here, FR-09-AC5)
--   p_main_contact_id : the main contact, who must be in p_member_ids (FR-09-AC4)
-- Out: the household's id.
-- Errors:
--   22023 "main contact must be a member": p_main_contact_id is missing or not in the list
--   P0002 "household not found": p_household_id is not one of YOUR households
--   23503 (foreign key, at the end of the save): the main contact is not one of YOUR guests, or
--          a member is moved out of ANOTHER household where they are the main contact and other
--          members remain (choose a new main contact there first)
--   23514 (check): the name breaks the table rule (empty, or over 100 characters)
-- Other users' guests in p_member_ids are invisible under RLS, so they are simply not added.
create function public.save_household(
  p_household_id uuid,
  p_name text,
  p_member_ids uuid[],
  p_main_contact_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- The id of the saved household.
  saved_id uuid;
  -- The member list, never null (an empty list instead).
  members uuid[] := coalesce(p_member_ids, '{}');
begin
  -- Step 1: the main contact must be one of the members (FR-09-AC4). Checked first, so a
  -- household can never be saved without a main contact.
  if p_main_contact_id is null or not (p_main_contact_id = any (members)) then
    raise exception 'main contact must be a member' using errcode = '22023';
  end if;

  if p_household_id is null then
    -- Step 2a: a new household. owner_id comes from the login. The main contact joins in
    -- step 3; the "is a member" rule (section 3) is checked in step 5.
    insert into public.households (name, main_contact_guest_id)
    values (p_name, p_main_contact_id)
    returning id into saved_id;
  else
    -- Step 2b: an existing household. RLS only lets this touch the caller's own household.
    update public.households
    set name = p_name,
        main_contact_guest_id = p_main_contact_id
    where id = p_household_id
    returning id into saved_id;

    if saved_id is null then
      raise exception 'household not found' using errcode = 'P0002';
    end if;
  end if;

  -- Step 3: the listed guests join (from no household, or moving from another one). The
  -- greeting trigger (7b) gives them 'family'; the empty-household trigger (7c) deletes any
  -- household they leave empty behind.
  -- Joining comes BEFORE leaving on purpose: the main contact is then already a member, so
  -- this household is never empty for a moment (7c would delete it mid-save).
  update public.guests
  set household_id = saved_id
  where id = any (members)
    and household_id is distinct from saved_id;

  -- Step 4: members who are no longer in the list leave the household. The greeting trigger
  -- switches their greeting back to 'you' (unless it is their own).
  update public.guests
  set household_id = null
  where household_id = saved_id
    and id <> all (members);

  -- Step 5: check the "main contact is a member" rule NOW rather than at the very end, so a
  -- broken rule is reported by this function (error 23503) and nothing is saved. Then switch
  -- the rule back to "check at the end", so anything else in the same transaction still gets
  -- the normal behaviour (e.g. the empty-household trigger 7c gets to run before the check).
  set constraints public.households_main_contact_is_member immediate;
  set constraints public.households_main_contact_is_member deferred;

  return saved_id;
end;
$$;

comment on function public.save_household(uuid, text, uuid[], uuid) is
  'Create or change a household, its members and main contact, all in one transaction (FR-09).';

revoke execute on function public.save_household(uuid, text, uuid[], uuid) from public, anon;
grant execute on function public.save_household(uuid, text, uuid[], uuid) to authenticated;
