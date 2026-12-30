-- =====================================================================================
-- Migration: import_guests  (issue #5, F4a paste a list + import preview)
--
-- What this does, in plain words:
--   Adds ONE database function, import_guests(), that saves a whole import in a single step,
--   all or nothing (NFR-13). The app calls it when the couple presses "Import" on the preview
--   (AC-IMP-2). If anything in the import is refused, NOTHING is saved and the preview stays
--   on screen, so the couple can fix it and try again.
--
--   What one import can do:
--     1. Add new guests (rows set to "Add" or "Keep both" in the preview).
--     2. Merge rows into guests already on the list (rows set to "Merge"). Owner decision
--        2026-12-29: Merge only ADDS. The guest on the list gets the import's events, and the
--        imported email only if they have none. Their name, phone, household and greeting are
--        never changed.
--     3. Give every new guest the same events and greeting (AC-IMP-4).
--   Rows set to "Skip" are simply not sent.
--
--   It does NOT look for duplicates. The app does that in the browser, against the guest list
--   read fresh just before (FR-12-AC4, like F3c), so no phone number is ever sent in a web
--   address (those end up in the server's request logs, security rule 7).
--
-- No table changes. No new table, so no new Row Level Security policy is needed.
--
-- Security (project security rule 1):
--   - The function runs with the CALLER's rights ("security invoker"). Every table rule still
--     applies inside it, exactly as if the app had written each row itself:
--       * Row Level Security: a merge can only touch the caller's OWN guests;
--       * column grants: only full_name, phone_e164, email and greeting can be written, and the
--         owner_id of a new guest is always filled in from the login (the column default);
--       * the "same owner" foreign keys: guests can only be invited to the caller's OWN events.
--   - "set search_path = ''": every table name is written in full (public.guests), so nobody can
--     trick the function into using a look-alike table.
--   - Visitors who are not logged in ("anon") cannot call it (revoke at the end; CI gate E).
--   - At most 1,000 rows per import, so one call can't be used to flood the database
--     (FR-13-AC3 sets 1,000 lines as the size of a paste).
--   Access-control tests: tests/access/guests.spec.ts and tests/access/invitations.spec.ts
--   ("import" sections). Rule tests: tests/api/guest-import.spec.ts.
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- import_guests(): add and merge many guests in ONE step
-- -------------------------------------------------------------------------------------
-- In:
--   p_new_guests : a JSON list of new guests, each { "full_name", "phone_e164", "email" }
--                  (phone in the standard +94... form, or null; email or null)
--   p_merges     : a JSON list of merges, each { "guest_id", "email" }: the guest on the list to
--                  merge into, and the imported email (or null)
--   p_event_ids  : the events to invite every imported guest to (new AND merged), may be empty
--   p_greeting   : the greeting for every NEW guest: 'you', 'both' or 'family' (AC-IMP-4)
-- Out: { "added": <how many new guests>, "merged": <how many merges> }
-- Errors (any of them cancels the WHOLE import):
--   22023 "too many rows" : more than 1,000 new guests and merges together
--   P0002 "guest not found": a merge names a guest that is not one of YOURS (or was deleted)
--   23503 (foreign key)  : an event is not one of YOURS
--   23514 (check)        : a detail breaks a table rule (e.g. a name over 100 characters)
--   23502 (not null)     : a new guest has no name, or the greeting is missing
create function public.import_guests(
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
  -- The events, without repeats and never null (an empty list means "no events").
  events uuid[] := array(select distinct unnest(coalesce(p_event_ids, '{}')));
  -- One merge at a time (step 3).
  merge_row record;
  -- The guest a merge found (null = not one of the caller's guests).
  found_id uuid;
begin
  -- Step 1: refuse oversized imports before writing anything.
  -- coalesce(..., '[]'): a missing list counts as an empty list.
  if jsonb_array_length(coalesce(p_new_guests, '[]'))
     + jsonb_array_length(coalesce(p_merges, '[]')) > 1000 then
    raise exception 'too many rows' using errcode = '22023';
  end if;

  -- Step 2: add the new guests, and invite each of them to the chosen events.
  -- jsonb_to_recordset() turns the JSON list into rows with ONLY the three named fields, so any
  -- other field sent (for example an "owner_id") is ignored. owner_id comes from the login.
  -- greeting_is_override stays false: the greeting came from a choice for the whole import,
  -- not from the guest's own form (the same as a bulk change, FR-11-AC1).
  with inserted as (
    insert into public.guests (full_name, phone_e164, email, greeting)
    select row_data.full_name, row_data.phone_e164, row_data.email, p_greeting
    from jsonb_to_recordset(coalesce(p_new_guests, '[]'))
      as row_data(full_name text, phone_e164 text, email text)
    returning id
  ),
  -- Every new guest × every chosen event = one invitation each. An event that is not the
  -- caller's own is refused by the invitations' "same owner" foreign key (error 23503).
  invited as (
    insert into public.invitations (event_id, guest_id)
    select event_id, inserted.id
    from inserted
    cross join unnest(events) as chosen(event_id)
    returning 1
  )
  select count(*) into added from inserted;

  -- Step 3: the merges, one guest at a time ("add only", owner decision 2026-12-29).
  for merge_row in
    select *
    from jsonb_to_recordset(coalesce(p_merges, '[]')) as m(guest_id uuid, email text)
  loop
    -- Step 3a: fill in the email ONLY when the guest has none. coalesce() keeps the existing
    -- email when there is one. Row Level Security lets this find only the caller's OWN guest.
    update public.guests
    set email = coalesce(email, merge_row.email)
    where id = merge_row.guest_id
    returning id into found_id;

    -- Not found → not the caller's guest, or deleted since the preview. Cancel everything.
    if found_id is null then
      raise exception 'guest not found' using errcode = 'P0002';
    end if;

    -- Step 3b: add the chosen events; events the guest is already invited to are skipped.
    -- Their other invitations are never removed (merge only adds).
    insert into public.invitations (event_id, guest_id)
    select event_id, found_id
    from unnest(events) as chosen(event_id)
    on conflict (event_id, guest_id) do nothing;

    merged := merged + 1;
  end loop;

  -- Step 4: tell the app what happened, for the summary "X added, Y merged" (AC-IMP-3).
  return jsonb_build_object('added', added, 'merged', merged);
end;
$$;

comment on function public.import_guests(jsonb, jsonb, uuid[], text) is
  'Add and merge many guests in one transaction (F4 import, AC-IMP-2/3/4). Merge only adds events and a missing email.';

-- Who may call it: logged-in users only. Postgres lets "public" (everyone, including "anon")
-- call a new function unless that right is taken away, so remove it first, then allow only
-- logged-in users ("authenticated").
revoke execute on function public.import_guests(jsonb, jsonb, uuid[], text) from public, anon;
grant execute on function public.import_guests(jsonb, jsonb, uuid[], text) to authenticated;
