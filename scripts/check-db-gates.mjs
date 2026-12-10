// check-db-gates.mjs: automatic database safety checks (test strategy, CI gate 7).
//
// Run with:  npm run db:check   (the local Supabase must be running)
//
// It looks inside the local database and FAILS (exit code 1) if:
//   Gate A: any table in the "public" schema has Row Level Security switched OFF.
//   Gate B: any table in "public" has no access-control test file tests/access/<table>.spec.ts.
//   Gate C: any table in "public" grants ANY right to "anon" (not-logged-in visitors).
//           Public pages must go through Edge Functions instead (architecture AD-04).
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

// Step 4: report.
console.log(
  `Checked ${tables.length} table(s) in "public": ${tables.map((t) => t.name).join(', ')}`,
);
if (problems.length > 0) {
  console.error('\nDatabase safety checks FAILED:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log('Database safety checks passed: RLS on, access tests present, no rights for anon.');
