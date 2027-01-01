-- =====================================================================================
-- Migration: import_guests with households and events per row  (issue #5, F4b files)
--
-- What this does, in plain words:
--   A CSV or Excel file can have a "household" column and an "event" column (FR-14-AC1). This
--   migration teaches the import function (added in 20261229120000_import_guests.sql) to use
--   them. Each NEW guest in an import may now also carry:
--     - household_name: the household they belong to. Owner decision 2026-12-30: rows with the
--       same household name (ignoring capitals and extra spaces) go into ONE household. If the
--       couple already has a household with that name, the new guests JOIN it (its main
--       contact stays). Otherwise a new household is made, and the FIRST such row in the file
--       becomes its main contact (FR-09-AC4: a household always has one).
--     - event_ids: this row's own events (from the file's event column), invited to on top of
--       the events chosen for the whole import (AC-IMP-4).
--   A MERGE may now also carry event_ids: merging adds the row's events too. A merge still
--   never changes the household (owner decision 2026-12-29: merge only adds events and a
--   missing email), so a household name sent with a merge is ignored.
--   Both fields are optional: a paste import (F4a) sends neither and works exactly as before.
--
--   Greetings: a guest added into a household is greeted "whole family", like any guest who
--   joins a household (existing trigger guest_greeting_follows_household, FR-11-AC5). Guests
--   without a household get the greeting chosen for the import (AC-IMP-4).
--
-- No table changes, no new table, so no new Row Level Security policy is needed. The function
-- keeps the same name and inputs, so the rights given in the first migration (logged-in users
-- only) stay; they are repeated at the end to be sure.
--
-- Security (project security rule 1), the same as before:
--   - "security invoker": the function runs with the CALLER's rights, so every table rule
--     applies inside it:
--       * Row Level Security: looking for a household by name only finds the caller's OWN
--         households (another user's "Perera family" is invisible, so it is never joined);
--       * the "same owner" foreign keys: guests can only be put into the caller's OWN
--         households and invited to the caller's OWN events (error 23503 otherwise);
--       * column grants: only the columns the app may write anyway are written.
--   - "set search_path = ''": every table name is written in full.
--   - At most 1,000 rows per import (unchanged).
--   Access-control tests: tests/access/guests.spec.ts, tests/access/households.spec.ts and
--   tests/access/invitations.spec.ts ("import" sections). Rule tests:
--   tests/api/guest-import.spec.ts.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- import_guests(): add and merge many guests in ONE step (new version)
-- -------------------------------------------------------------------------------------
-- In:
--   p_new_guests : a JSON list of new guests, each
--                  { "full_name", "phone_e164", "email", "household_name", "event_ids" }
--                  (phone in the standard +94... form or null; email or null; household name or
--                  null; event_ids a list of event ids or null). Any other field is ignored.
--   p_merges     : a JSON list of merges, each { "guest_id", "email", "event_ids" }
--   p_event_ids  : the events to invite EVERY imported guest to (new and merged), may be empty
--   p_greeting   : the greeting for every new guest: 'you', 'both' or 'family' (AC-IMP-4)
-- Out: { "added": <how many new guests>, "merged": <how many merges> }
-- Errors (any of them cancels the WHOLE import):
--   22023 "too many rows" : more than 1,000 new guests and merges together
--   P0002 "guest not found": a merge names a guest that is not one of YOURS (or was deleted)
--   23503 (foreign key)  : an event is not one of YOURS
--   23514 (check)        : a detail breaks a table rule (e.g. a name or household name over
--                          100 characters)
--   23502 (not null)     : a new guest has no name, or the greeting is missing
create or replace function public.import_guests(
  p_new_guests jsonb,
  p_merges jsonb,
  p_event_ids uuid[],
  p_greeting text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  -- How many new guests were added, and how many merges were made.
  added integer := 0;
  merged integer := 0;
  -- The events for everyone, without repeats and never null (empty list = no events).
  events uuid[] := array(select distinct unnest(coalesce(p_event_ids, '{}')));
  -- The households used so far in this import: { "<name in compare form>": "<household id>" }.
  -- So all rows with the same household name end up in the same household.
  households_by_name jsonb := '{}';
  -- One row of the import at a time (steps 2 and 3).
  new_row record;
  merge_row record;
  -- The household name of the current row in "compare form" (see step 2a), or null.
  name_key text;
  -- The household the current row goes into (null = none, or one still to be created).
  household uuid;
  -- The id of the guest just added (step 2b) or found by a merge (step 3a).
  guest uuid;
begin
  -- Step 1: refuse oversized imports before writing anything.
  -- coalesce(..., '[]'): a missing list counts as an empty list.
  if jsonb_array_length(coalesce(p_new_guests, '[]'))
     + jsonb_array_length(coalesce(p_merges, '[]')) > 1000 then
    raise exception 'too many rows' using errcode = '22023';
  end if;

  -- Step 2: add the new guests, one at a time and IN FILE ORDER, so the first row of a new
  -- household is the one that becomes its main contact. jsonb_array_elements() "with
  -- ordinality" numbers the rows 1, 2, 3...; jsonb_to_record() then reads ONLY the five named
  -- fields of each row, so any other field sent (for example an "owner_id") is ignored.
  -- owner_id always comes from the login.
  for new_row in
    select row_data.*
    from jsonb_array_elements(coalesce(p_new_guests, '[]')) with ordinality
      as item(value, row_number)
    cross join lateral jsonb_to_record(item.value)
      as row_data(
        full_name text,
        phone_e164 text,
        email text,
        household_name text,
        event_ids uuid[]
      )
    order by item.row_number
  loop
    -- Step 2a: the household name in "compare form": spaces at the ends removed, runs of
    -- spaces made single, small letters. So "Perera Family" and " perera  family" are the
    -- same household. A missing or blank name means "no household".
    name_key := nullif(lower(regexp_replace(btrim(new_row.household_name), '\s+', ' ', 'g')), '');
    household := null;

    if name_key is not null then
      -- Already used earlier in this import?
      household := (households_by_name ->> name_key)::uuid;

      -- If not: does the couple already have a household with that name? Row Level Security
      -- shows only the caller's OWN households. If there are several with the same name, the
      -- oldest is used, so the choice is always the same.
      if household is null then
        select h.id into household
        from public.households as h
        where lower(regexp_replace(btrim(h.name), '\s+', ' ', 'g')) = name_key
        order by h.created_at, h.id
        limit 1;

        if household is not null then
          households_by_name := households_by_name || jsonb_build_object(name_key, household);
        end if;
      end if;
    end if;

    -- Step 2b: add the guest, straight into the household when it already exists. The greeting
    -- trigger turns the greeting into 'family' for a guest added into a household (FR-11-AC5);
    -- greeting_is_override stays false (the greeting was chosen for the whole import).
    insert into public.guests (full_name, phone_e164, email, greeting, household_id)
    values (new_row.full_name, new_row.phone_e164, new_row.email, p_greeting, household)
    returning id into guest;

    -- Step 2c: a household name not seen before: create the household now, with this guest
    -- as its main contact, and move the guest into it. (The guest has to exist first, because
    -- a household always points at its main contact. The "main contact is a member" rule is
    -- checked in step 4.) The name is saved as typed, without the spaces at the ends; a name
    -- over 100 characters is refused by the table rule (23514) and cancels the import.
    if name_key is not null and household is null then
      insert into public.households (name, main_contact_guest_id)
      values (btrim(new_row.household_name), guest)
      returning id into household;

      update public.guests set household_id = household where id = guest;

      households_by_name := households_by_name || jsonb_build_object(name_key, household);
    end if;

    -- Step 2d: invite the guest to the events for everyone plus this row's own events, each
    -- once. An event that is not the caller's own is refused by the invitations' "same owner"
    -- foreign key (error 23503), which cancels the whole import.
    insert into public.invitations (event_id, guest_id)
    select distinct chosen.event_id, guest
    from unnest(events || coalesce(new_row.event_ids, '{}')) as chosen(event_id);

    added := added + 1;
  end loop;

  -- Step 3: the merges, one guest at a time ("add only", owner decision 2026-12-29). A
  -- household name sent with a merge is not read at all: a merge never changes the household.
  for merge_row in
    select *
    from jsonb_to_recordset(coalesce(p_merges, '[]'))
      as m(guest_id uuid, email text, event_ids uuid[])
  loop
    -- Step 3a: fill in the email ONLY when the guest has none. coalesce() keeps the existing
    -- email when there is one. Row Level Security lets this find only the caller's OWN guest.
    update public.guests
    set email = coalesce(email, merge_row.email)
    where id = merge_row.guest_id
    returning id into guest;

    -- Not found → not the caller's guest, or deleted since the preview. Cancel everything.
    if guest is null then
      raise exception 'guest not found' using errcode = 'P0002';
    end if;

    -- Step 3b: add the events for everyone plus this row's own events; events the guest is
    -- already invited to are skipped. Their other invitations are never removed.
    insert into public.invitations (event_id, guest_id)
    select distinct chosen.event_id, guest
    from unnest(events || coalesce(merge_row.event_ids, '{}')) as chosen(event_id)
    on conflict (event_id, guest_id) do nothing;

    merged := merged + 1;
  end loop;

  -- Step 4: check the "main contact is a member" rule NOW (normally checked at the very end of
  -- the transaction), so a broken rule is reported by this function and nothing is saved; then
  -- switch it back to "check at the end" for anything else in the same transaction. (The same
  -- as save_household() in 20261224120000_households_and_greetings.sql.)
  set constraints public.households_main_contact_is_member immediate;
  set constraints public.households_main_contact_is_member deferred;

  -- Step 5: tell the app what happened, for the summary "X added, Y merged" (AC-IMP-3).
  return jsonb_build_object('added', added, 'merged', merged);
end;
$$;

comment on function public.import_guests(jsonb, jsonb, uuid[], text) is
  'Add and merge many guests in one transaction (F4 import, AC-IMP-2/3/4). New rows may carry a household name (joined or created) and their own events. Merge only adds events and a missing email.';

-- Who may call it: logged-in users only (unchanged; repeated so this file says it too).
-- "public" means everyone, including visitors ("anon"), so that right is taken away first.
revoke execute on function public.import_guests(jsonb, jsonb, uuid[], text) from public, anon;
grant execute on function public.import_guests(jsonb, jsonb, uuid[], text) to authenticated;
