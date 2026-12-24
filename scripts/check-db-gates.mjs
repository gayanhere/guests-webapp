// check-db-gates.mjs: automatic database safety checks (test strategy, CI gate 7).
//
// Run with:  npm run db:check   (the local Supabase must be running)
//
// It looks inside the local database and FAILS (exit code 1) if:
//   Gate A: any table in the "public" schema has Row Level Security switched OFF.
//   Gate B: any table in "public" has no access-control test file tests/access/<table>.spec.ts.
//   Gate C: any table in "public" grants ANY right to "anon" (not-logged-in visitors).
//           Public pages must go through Edge Functions instead (architecture AD-04).
//   Gate D: any table in "public" is NOT linked to a login (auth.users) with "on delete
//           cascade". That link is what makes "Delete my account" remove the table's rows
//           (FR-04-AC2): without it, a new table's rows would stay behind after deletion.
//   Gate E: any FUNCTION in "public" can be called by "anon". Postgres and Supabase let
//           everyone call a new function unless the migration removes that right, and a
//           forgotten "revoke" would open a door around the table rules (added with F3a, #4).
//
// These turn security rules 1 and 2 from "please remember" into "CI won't let you forget".

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

// Step 1: find the database container's name. The Supabase CLI names it
// "supabase_db_<project_id>", where project_id is set in supabase/config.jsonc.
const config = readFileSync('supabase/config.jsonc', 'utf8');
const projectId = /"project_id"\s*:\s*"([^"]+)"/.exec(config)?.[1];
if (!projectId) {
  console.error('Could not find "project_id" in supabase/config.jsonc');
  process.exit(1);
}
const container = `supabase_db_${projectId}`;

// Helper: run one SQL query inside the database container and return the rows as arrays.
function query(sql) {
  const output = execFileSync(
    'docker',
    // -A -t = plain output without headers; -F "|" = columns separated by "|".
    [
      'exec',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-A',
      '-t',
      '-F',
      '|',
      '-c',
      sql,
    ],
    { encoding: 'utf8' },
  );
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split('|'));
}

// Step 2: list every table in the "public" schema and whether RLS is on.
// relkind 'r' = normal table, 'p' = partitioned table.
const tables = query(`
  select c.relname, c.relrowsecurity
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p')
  order by c.relname;
`).map(([name, rls]) => ({ name, rlsOn: rls === 't' }));

// Step 3: list every right given to "anon" on tables in "public".
const anonGrants = query(`
  select table_name, privilege_type
  from information_schema.role_table_grants
  where grantee = 'anon' and table_schema = 'public'
  order by table_name, privilege_type;
`);

// Step 3b: list the tables that ARE linked to a login with "on delete cascade".
// pg_constraint holds every rule on every table: contype 'f' = foreign key ("this column points
// at a row in another table"), confrelid = the table pointed at, confdeltype 'c' = cascade
// (when that row is deleted, delete this row too).
const cascadeTables = new Set(
  query(`
    select distinct c.relname
    from pg_constraint k
    join pg_class c on c.oid = k.conrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and k.contype = 'f'
      and k.confrelid = 'auth.users'::regclass
      and k.confdeltype = 'c';
  `).map(([name]) => name),
);

// Step 3c: list every function in "public" that "anon" is allowed to call.
// pg_proc holds every function; has_function_privilege() answers "may this role run it?".
const anonFunctions = query(`
  select p.proname
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and has_function_privilege('anon', p.oid, 'execute')
  order by p.proname;
`).map(([name]) => name);

const problems = [];

// Gate A: RLS must be on everywhere.
for (const table of tables) {
  if (!table.rlsOn) problems.push(`Gate A: table "${table.name}" has Row Level Security OFF.`);
}

// Gate B: every table needs its access-control test file.
for (const table of tables) {
  const testFile = `tests/access/${table.name}.spec.ts`;
  if (!existsSync(testFile)) {
    problems.push(`Gate B: table "${table.name}" has no access-control test (${testFile}).`);
  }
}

// Gate C: anon must have no rights on any table.
for (const [tableName, privilege] of anonGrants) {
  problems.push(`Gate C: "anon" (not logged in) has ${privilege} on table "${tableName}".`);
}

// Gate D: every table must be deleted together with its owner's login.
for (const table of tables) {
  if (!cascadeTables.has(table.name)) {
    problems.push(
      `Gate D: table "${table.name}" has no "references auth.users ... on delete cascade" link, ` +
        'so deleting an account would leave its rows behind (FR-04-AC2).',
    );
  }
}

// Gate E: anon must not be able to call any of our database functions.
for (const functionName of anonFunctions) {
  problems.push(
    `Gate E: "anon" (not logged in) may call function "${functionName}". ` +
      'Add "revoke execute on function ... from public, anon;" to its migration.',
  );
}

// Step 4: report.
console.log(
  `Checked ${tables.length} table(s) in "public": ${tables.map((t) => t.name).join(', ')}`,
);
if (problems.length > 0) {
  console.error('\nDatabase safety checks FAILED:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log(
  'Database safety checks passed: RLS on, access tests present, no rights for anon ' +
    '(tables and functions), every table deleted together with its login.',
);
