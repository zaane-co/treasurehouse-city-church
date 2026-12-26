// Database commands that work through the Supabase Management API, so no database password or
// Docker is needed. Reads SUPABASE_ACCESS_TOKEN and NEXT_PUBLIC_SUPABASE_URL from the environment
// (npm passes .env in with --env-file). Never prints either.
//
// With DATABASE_URL set instead (CI, or a local `supabase start`), the same commands talk to that
// database directly. There the baseline is run like any other migration, since the database
// starts empty; `supabase start` normally applies every migration itself.
//
//   npm run db:migrate -- --dry-run   show what would run
//   npm run db:migrate                apply pending migrations in supabase/migrations
//   npm run db:migrate -- --only <v>  apply only that pending version (comma-separate several)
//   npm run db:types                  regenerate src/lib/database.types.ts
//   npm run db:test                   run supabase/tests/*.test.sql against the live database
//
// db:test wraps each test file, with supabase/tests/fixtures.sql in front and any migrations not
// applied yet, in one transaction that always rolls back: test data and untried migrations never
// stay.
//
// Each migration runs in one transaction with its history row in supabase_migrations, the same
// table the Supabase CLI uses, so a failure changes nothing. The baseline describes what
// production already had, so it is recorded as applied, never run.
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BASELINE = "20260701000000";
const direct = process.env.DATABASE_URL;
const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://x").hostname.split(".")[0];
if (!direct && (!token || !ref || ref === "x")) {
  console.error("Set SUPABASE_ACCESS_TOKEN and NEXT_PUBLIC_SUPABASE_URL in .env first (or DATABASE_URL).");
  process.exit(1);
}
const api = `https://api.supabase.com/v1/projects/${ref}`;
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

let client;
async function directQuery(sql) {
  if (!client) {
    const { default: pg } = await import("pg");
    client = new pg.Client({ connectionString: direct });
    await client.connect();
  }
  const result = await client.query(sql);
  // Several statements give several results: like the Management API, return the last one's rows.
  const last = Array.isArray(result) ? result[result.length - 1] : result;
  return last?.rows ?? [];
}

async function query(sql, readOnly = false) {
  if (direct) {
    try {
      return await directQuery(sql);
    } catch (e) {
      if (/^\s*begin;/i.test(sql)) await client.query("rollback").catch(() => {});
      throw e;
    }
  }
  const res = await fetch(`${api}/database/query`, {
    method: "POST",
    headers,
    body: JSON.stringify({ query: sql, read_only: readOnly }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 800)}`);
  return res.json();
}

const literal = (text) => {
  if (text.includes("$m$")) throw new Error("migration text contains $m$");
  return `$m$${text}$m$`;
};

async function appliedVersions() {
  const exists = await query("select to_regclass('supabase_migrations.schema_migrations') is not null as ok", true);
  if (!exists[0]?.ok) return new Set();
  return new Set((await query("select version from supabase_migrations.schema_migrations", true)).map((r) => r.version));
}

async function pendingMigrations() {
  const dir = "supabase/migrations";
  const applied = await appliedVersions();
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const pending = [];
  for (const file of files) {
    const version = file.split("_")[0];
    if (!applied.has(version) && (version !== BASELINE || direct)) pending.push({ file, sql: await readFile(path.join(dir, file), "utf8") });
  }
  return pending;
}

async function test() {
  const dir = "supabase/tests";
  const files = (await readdir(dir)).filter((f) => f.endsWith(".test.sql")).sort();
  const fixtures = await readFile(path.join(dir, "fixtures.sql"), "utf8");
  const pending = await pendingMigrations();
  if (pending.length) console.log(`Including migrations not applied yet: ${pending.map((p) => p.file).join(", ")}`);
  let failed = 0;
  for (const file of files) {
    const body = await readFile(path.join(dir, file), "utf8");
    for (const [name, text] of [["fixtures.sql", fixtures], [file, body]]) {
      // Outside function bodies ($tag$ ... $tag$), COMMIT, END or ROLLBACK would end the safety transaction.
      const outside = text.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "");
      if (/\b(commit|end|rollback)\s*;/i.test(outside)) throw new Error(`${name} must not commit or roll back itself`);
    }
    const sql = ["begin;", ...pending.map((p) => p.sql), fixtures, body, "rollback;"].join("\n");
    let rows;
    try {
      rows = await query(sql);
    } catch (e) {
      console.error(`ERROR   ${file}: ${e.message}`);
      failed++;
      continue;
    }
    // A file without the closing statements in fixtures.sql would otherwise "pass" untested.
    if (rows.length === 0) {
      console.error(`ERROR   ${file}: ran no checks`);
      failed++;
      continue;
    }
    for (const r of rows) {
      if (r.result !== "pass") failed++;
      console.log(`${r.result === "pass" ? "pass" : "FAIL"}    ${r.name}${r.result === "pass" ? "" : ` (got ${r.got}, want ${r.want})`}`);
    }
    console.log(`${file}: ${rows.filter((r) => r.result === "pass").length} of ${rows.length} passed`);
  }
  if (failed) process.exit(1);
}

async function migrate(dryRun) {
  const dir = "supabase/migrations";
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  let applied = new Set();
  if (!dryRun) {
    await query(`create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text);`);
    applied = new Set((await query("select version from supabase_migrations.schema_migrations", true)).map((r) => r.version));
  } else {
    const exists = await query("select to_regclass('supabase_migrations.schema_migrations') is not null as ok", true);
    if (exists[0]?.ok) applied = new Set((await query("select version from supabase_migrations.schema_migrations", true)).map((r) => r.version));
  }

  let pending = 0;
  for (const file of files) {
    const [version, ...rest] = path.basename(file, ".sql").split("_");
    const name = rest.join("_");
    if (applied.has(version)) continue;
    if (only.length && !only.includes(version)) {
      console.log(`skip    ${file} (not in --only)`);
      continue;
    }
    pending++;
    const sql = await readFile(path.join(dir, file), "utf8");
    const record = `insert into supabase_migrations.schema_migrations (version, name, statements) values (${literal(version)}, ${literal(name)}, array[${literal(sql)}]);`;
    if (version === BASELINE && !direct) {
      console.log(`record  ${file} (already in production; not run)`);
      if (!dryRun) await query(record);
      continue;
    }
    console.log(`apply   ${file}`);
    if (dryRun) continue;
    try {
      await query(`begin;\n${sql}\n${record}\ncommit;`);
    } catch (e) {
      console.error(`FAILED  ${file}: nothing from it was kept.\n${e.message}`);
      process.exit(1);
    }
  }
  console.log(pending === 0 ? "Nothing to apply." : dryRun ? "Dry run: nothing changed." : "Done.");
}

async function types() {
  if (direct) throw new Error("db:types reads production through the Management API: unset DATABASE_URL");
  const res = await fetch(`${api}/types/typescript?included_schemas=public`, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`);
  const { types: text } = await res.json();
  const header = "// Generated from the production database structure (public schema). Regenerate after each migration: npm run db:types\n";
  await writeFile("src/lib/database.types.ts", header + text);
  console.log(`src/lib/database.types.ts: ${text.split("\n").length} lines`);
}

const [command, ...args] = process.argv.slice(2);
// --only <version>[,<version>]: apply just these pending migrations, for when several sessions
// have migrations waiting and each applies its own.
const onlyAt = args.indexOf("--only");
const only = onlyAt >= 0 ? (args[onlyAt + 1] ?? "").split(",").filter(Boolean) : [];
if (command === "migrate") await migrate(args.includes("--dry-run"));
else if (command === "types") await types();
else if (command === "test") await test();
else {
  console.error("usage: node scripts/db.mjs migrate [--dry-run] | types | test");
  process.exit(1);
}
await client?.end();
