// The job runner's set-up and checks (roadmap 0.16), through the Supabase Management API.
// Reads SUPABASE_ACCESS_TOKEN and NEXT_PUBLIC_SUPABASE_URL from the environment; prints neither,
// and never prints the worker's secret.
//
//   node --env-file=.env scripts/jobs.mjs setup    deploy the worker, make a new shared secret and
//                                                  connect pg_cron to it (run again to rotate it)
//   node --env-file=.env scripts/jobs.mjs deploy   deploy the worker again, keeping its secret
//   node --env-file=.env scripts/jobs.mjs vapid [--subject https://...] [--rotate]
//                                                  make the Web Push (VAPID) keys, once (0.17)
//   node --env-file=.env scripts/jobs.mjs voice [--sample]
//                                                  give the worker the Azure voice and R2 storage
//                                                  settings, and have recent and coming devotionals
//                                                  read (1.6). --sample only makes MP3s to compare
//   node --env-file=.env scripts/jobs.mjs ping     queue a test job now and wake the worker
//   node --env-file=.env scripts/jobs.mjs status   the last 15 jobs
//
// Run `npm run db:migrate` first: the jobs tables and the pg_cron tick come from migration
// 20261226100600_job_runner.sql.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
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
  await setSecrets([{ name: "JOBS_SECRET", value: secret }]);
  console.log("connected pg_cron -> jobs-worker with a new secret (stored in Vault and the function's secrets)");
  const cron = await sql(`select schedule, active from cron.job where jobname = 'jobs-tick'`, true);
  console.log(cron?.length ? `tick      every minute (${cron[0].schedule}), active: ${cron[0].active}` : "tick      MISSING: run npm run db:migrate");
}

const setSecrets = (secrets) =>
  call(
    `${api}/secrets`,
    { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(secrets) },
    "function secret",
  );

// Web Push keys. The private key goes only into the worker's secrets; the public key, which
// browsers need to subscribe, into Vault, where public.push_public_key() hands it out. Making new
// keys cuts off every phone that already subscribed, so it needs --rotate.
async function vapid() {
  const rotate = process.argv.includes("--rotate");
  const at = process.argv.indexOf("--subject");
  const subject = at > 0 ? process.argv[at + 1] : `https://${ref}.supabase.co`;
  if (!/^(https:\/\/|mailto:)/.test(subject ?? "")) throw new Error("--subject must start with https:// or mailto:");
  const existing = await sql(`select count(*)::int as n from vault.secrets where name = 'vapid_public_key'`, true);
  if (existing?.[0]?.n && !rotate) {
    console.log("VAPID keys exist already. Pass --rotate to replace them (every subscribed phone must subscribe again).");
    return;
  }
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const publicKey = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("base64url");
  const privateKey = (await crypto.subtle.exportKey("jwk", keys.privateKey)).d;
  await setSecrets([
    { name: "VAPID_PUBLIC_KEY", value: publicKey },
    { name: "VAPID_PRIVATE_KEY", value: privateKey },
    { name: "VAPID_SUBJECT", value: subject },
  ]);
  if (!/^[A-Za-z0-9_-]+$/.test(publicKey)) throw new Error("unexpected key format");
  await sql(`
    do $$
    declare sid uuid;
    begin
      select id into sid from vault.secrets where name = 'vapid_public_key';
      if sid is null then perform vault.create_secret('${publicKey}', 'vapid_public_key', 'Web Push public key (public by design)');
      else perform vault.update_secret(sid, '${publicKey}'); end if;
    end $$;`);
  if (rotate) await sql(`delete from public.push_subscriptions`);
  console.log(`VAPID keys ${rotate ? "replaced; old subscriptions removed" : "made"}. Subject: ${subject}`);
  console.log(`public key (safe to share): ${publicKey}`);
}

// The voice that reads devotionals: AZURE_SPEECH_KEY and AZURE_SPEECH_REGION from the Speech resource
// in the Azure portal, and AZURE_SPEECH_VOICE (en-NG-AbeoNeural, the church's choice, unless set). Run it again after
// changing the voice: devotionals from the last two weeks on are then read again by the new one.
async function voice() {
  const needed = ["AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION"];
  const storage = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_URL"];
  const sample = process.argv.includes("--sample");
  const missing = [...needed, ...(sample ? [] : storage)].filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Set these in .env first: ${missing.join(", ")}`);
  if (sample) return voiceSamples();

  const names = [...needed, ...storage, ...(process.env.AZURE_SPEECH_VOICE ? ["AZURE_SPEECH_VOICE"] : [])];
  await setSecrets(names.map((name) => ({ name, value: process.env[name] })));
  console.log(`sent to the worker: ${names.join(", ")}`);
  const rows = await sql(`
    select count(private.queue_devotional_voice(id))::int as n from (
      select id from public.devotionals
       where status = 'approved' and devotional_date >= private.church_today() - 14
       order by devotional_date < private.church_today(), devotional_date) d`);
  console.log(`${rows?.[0]?.n ?? 0} devotionals waiting to be read, one a minute from two minutes from now`);
}

async function voiceSamples() {
  const dir = path.join(tmpdir(), "thcc-voices");
  await mkdir(dir, { recursive: true });
  for (const name of ["en-NG-AbeoNeural", "en-NG-EzinneNeural", "en-GB-SoniaNeural", "en-GB-RyanNeural"]) {
    const res = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
        "User-Agent": "jobs-worker",
      },
      body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${name.slice(0, 5)}"><voice name="${name}"><p>It is of the Lord's mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.</p><p>Lamentations chapter 3, verses 22 to 23.</p><p>Whatever yesterday held, this morning came with fresh mercy. Before you answer a message or plan the day, stop and thank God for it.</p></voice></speak>`,
    });
    if (!res.ok) {
      console.log(`${name.padEnd(20)} Azure answered ${res.status}`);
      continue;
    }
    const file = path.join(dir, `${name}.mp3`);
    await writeFile(file, Buffer.from(await res.arrayBuffer()));
    console.log(`${name.padEnd(20)} ${file}`);
  }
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
  else if (command === "deploy") await deploy();
  else if (command === "vapid") await vapid();
  else if (command === "voice") await voice();
  else if (command === "ping") await ping();
  else if (command === "status") await status();
  else {
    console.error("usage: node --env-file=.env scripts/jobs.mjs setup | deploy | vapid | voice | ping | status");
    process.exit(1);
  }
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
