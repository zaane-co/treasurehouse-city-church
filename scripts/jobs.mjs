// The job runner's set-up and checks (roadmap 0.16), through the Supabase Management API.
// Reads SUPABASE_ACCESS_TOKEN and NEXT_PUBLIC_SUPABASE_URL from the environment; prints neither,
// and never prints the worker's secret.
//
//   node --env-file=.env scripts/jobs.mjs setup    deploy the worker, make a new shared secret and
//                                                  connect pg_cron to it (run again to rotate it)
//   node --env-file=.env scripts/jobs.mjs ping     queue a test job now and wake the worker
//   node --env-file=.env scripts/jobs.mjs status   the last 15 jobs
//
// Run `npm run db:migrate` first: the jobs tables and the pg_cron tick come from migration
// 20261226100600_job_runner.sql.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const token = process.env.SUPABASE_ACCESS_TOKEN;
const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://x").hostname.split(".")[0];
if (!token || !ref || ref === "x") {
  console.error("Set SUPABASE_ACCESS_TOKEN and NEXT_PUBLIC_SUPABASE_URL in .env first.");
  process.exit(1);
}
const api = `https://api.supabase.com/v1/projects/${ref}`;
const auth = { Authorization: `Bearer ${token}` };
const SLUG = "jobs-worker";
const workerUrl = `https://${ref}.supabase.co/functions/v1/${SLUG}`;

async function call(url, init, what) {
  const res = await fetch(url, init);
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${what}: HTTP ${res.status} ${body.slice(0, 300)}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const sql = (query, readOnly = false) =>
  call(
    `${api}/database/query`,
    { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ query, read_only: readOnly }) },
    "database",
  );

async function deploy() {
  const dir = path.join("supabase", "functions", SLUG);
  const form = new FormData();
  form.append("metadata", JSON.stringify({ name: SLUG, entrypoint_path: "index.ts", verify_jwt: false }));
  for (const name of (await readdir(dir)).filter((f) => f.endsWith(".ts"))) {
    form.append("file", new Blob([await readFile(path.join(dir, name))], { type: "application/typescript" }), name);
  }
  const fn = await call(`${api}/functions/deploy?slug=${SLUG}`, { method: "POST", headers: auth, body: form }, "deploy");
  console.log(`deployed  ${SLUG} (version ${fn?.version ?? "?"}, JWT check off: the shared secret guards it)`);
}

async function setup() {
  await deploy();
  // The secret is made inside the database, so it never appears in a statement or a log line.
  const rows = await sql(`
    do $$
    declare
      v text := encode(extensions.gen_random_bytes(32), 'hex');
      sid uuid;
    begin
      select id into sid from vault.secrets where name = 'jobs_worker_secret';
      if sid is null then perform vault.create_secret(v, 'jobs_worker_secret', 'Shared secret for the jobs-worker Edge Function');
      else perform vault.update_secret(sid, v); end if;
      select id into sid from vault.secrets where name = 'jobs_worker_url';
      if sid is null then perform vault.create_secret('${workerUrl}', 'jobs_worker_url', 'Where pg_cron sends job ticks');
      else perform vault.update_secret(sid, '${workerUrl}'); end if;
    end $$;
    select decrypted_secret as v from vault.decrypted_secrets where name = 'jobs_worker_secret';`);
  const secret = rows?.[0]?.v;
  if (!secret) throw new Error("the secret was not stored");
  await call(
    `${api}/secrets`,
    { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify([{ name: "JOBS_SECRET", value: secret }]) },
    "function secret",
  );
  console.log("connected pg_cron -> jobs-worker with a new secret (stored in Vault and the function's secrets)");
  const cron = await sql(`select schedule, active from cron.job where jobname = 'jobs-tick'`, true);
  console.log(cron?.length ? `tick      every minute (${cron[0].schedule}), active: ${cron[0].active}` : "tick      MISSING: run npm run db:migrate");
}

async function ping() {
  await sql(`insert into public.jobs (kind, payload) values ('test.ping', '{"from":"scripts/jobs.mjs ping"}'); select private.jobs_tick();`);
  console.log("queued a test job and woke the worker. Check in a few seconds: node --env-file=.env scripts/jobs.mjs status");
}

async function status() {
  const rows = await sql(
    `select kind, status, attempts, to_char(run_at at time zone 'Africa/Lagos', 'YYYY-MM-DD HH24:MI') as run_at_lagos,
            coalesce(left(last_error, 80), '') as last_error
       from public.jobs order by created_at desc limit 15`,
    true,
  );
  if (!rows.length) return console.log("no jobs yet");
  for (const r of rows) console.log(`${r.run_at_lagos}  ${r.kind.padEnd(14)} ${r.status.padEnd(9)} tries ${r.attempts}  ${r.last_error}`);
  const net = await sql(
    `select status_code, count(*)::int as n from net._http_response where created > now() - interval '1 hour' group by 1 order by 1`,
    true,
  ).catch(() => []);
  if (net.length) console.log(`worker calls in the last hour: ${net.map((r) => `${r.status_code ?? "error"} x${r.n}`).join(", ")}`);
}

const command = process.argv[2];
try {
  if (command === "setup") await setup();
  else if (command === "ping") await ping();
  else if (command === "status") await status();
  else {
    console.error("usage: node --env-file=.env scripts/jobs.mjs setup | ping | status");
    process.exit(1);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
