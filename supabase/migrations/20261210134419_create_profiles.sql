-- =====================================================================================
-- Migration: create_profiles  (issue #2, F1 Accounts)
--
-- What this does, in plain words:
--   Creates the "profiles" table: one row per user, holding their preferred language
--   (and later a display name). The row is created AUTOMATICALLY by the database when
--   someone signs up, and deleted automatically when their login is deleted.
--
-- Security (project security rule 1), all in this same migration:
--   1. Row Level Security is turned ON.
--   2. All automatic access is removed, then only the exact rights needed are GRANTed.
--   3. Policies: a user can only ever see and change THEIR OWN row (id = auth.uid()).
--   Access-control test: tests/access/profiles.spec.ts (user A vs user B).
--
-- Note: in this table the user's id IS the row id (one profile per user), so "id" plays
-- the role that "owner_id" plays in the other tables (see docs/architecture.md 4.2).
-- =====================================================================================


-- -------------------------------------------------------------------------------------
-- 1. The table
-- -------------------------------------------------------------------------------------
create table public.profiles (
  -- The user's id, the same id as their login in auth.users.
  -- "on delete cascade": when the login is deleted, this row is deleted too (FR-04).
  id uuid primary key references auth.users (id) on delete cascade,

  -- Optional name shown in the app. Max 100 characters (same limit as guest names).
  display_name text check (char_length(display_name) <= 100),

  -- The language the user chose: only 'si', 'ta' or 'en' are allowed (NFR-10).
  preferred_language text not null default 'en'
    check (preferred_language in ('si', 'ta', 'en')),

  -- When the row was created and last changed (filled in automatically).
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'One row per user: preferred language and display name. Owner = id (= auth.uid()).';


-- -------------------------------------------------------------------------------------
-- 2. Row Level Security: the database checks EVERY request against the policies below
-- -------------------------------------------------------------------------------------
alter table public.profiles enable row level security;


-- -------------------------------------------------------------------------------------
-- 3. API rights (grants): start from nothing, then allow only what is needed
-- -------------------------------------------------------------------------------------
-- Remove every right from visitors who are not logged in ("anon") and from logged-in users.
revoke all on table public.profiles from anon, authenticated;

-- Logged-in users may READ profiles (the policy below limits this to their own row).
grant select on table public.profiles to authenticated;

-- Logged-in users may CHANGE only these two columns (never id or the dates).
grant update (display_name, preferred_language) on table public.profiles to authenticated;

-- Deliberately NOT granted:
--   insert: rows are created only by the sign-up trigger below, never directly by users.
--   delete: rows are removed only when the login is deleted (cascade), never directly.
--   anon:   not-logged-in visitors get no access at all.


-- -------------------------------------------------------------------------------------
-- 4. Policies: which ROWS each user may touch
-- -------------------------------------------------------------------------------------
-- Read: only your own profile. "(select auth.uid())" = the id of the logged-in user
-- (written as a sub-select so Postgres works it out once per query, which is faster).
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()));

-- Update: only your own profile, and the row must still be yours afterwards.
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));


-- -------------------------------------------------------------------------------------
-- 5. Keep "updated_at" correct automatically
-- -------------------------------------------------------------------------------------
-- A small reusable function: sets updated_at to "now" whenever a row changes.
-- "set search_path = ''" stops anyone tricking the function into using look-alike objects.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Nobody may call this function directly through the API (it is only for triggers).
revoke execute on function public.set_updated_at() from public, anon, authenticated;

-- Run it before every update of a profile row.
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();


-- -------------------------------------------------------------------------------------
-- 6. Create the profile automatically when someone signs up
-- -------------------------------------------------------------------------------------
-- "security definer" = this function runs with the rights of its owner (not the visitor),
-- because it must write into public.profiles, which users can't insert into themselves.
-- It only ever inserts ONE row with the NEW user's own id, so it can't be misused.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- The language the app sent at sign-up (stored in the login's metadata).
  requested_language text := new.raw_user_meta_data ->> 'language';
begin
  insert into public.profiles (id, preferred_language)
  values (
    new.id,
    -- Only accept a supported language; anything else (or nothing) becomes English.
    case when requested_language in ('si', 'ta', 'en') then requested_language else 'en' end
  );
  return new;
end;
$$;

-- Nobody may call this function directly through the API (it is only for the trigger).
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- Run it after every new login is created.
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();
