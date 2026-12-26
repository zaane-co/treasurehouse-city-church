// Supabase Edge Function: the jobs worker (roadmap 0.16). pg_cron calls it through pg_net when
// jobs are due (private.jobs_tick), with the shared secret in x-jobs-secret. It is deployed with
// JWT checks off, so the secret is the only way in. Deploy: node --env-file=.env scripts/jobs.mjs setup
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1";
import { runDueJobs, sameSecret, type Archive, type Db } from "./worker.ts";

// The private R2 bucket, for old usage events. Set its secrets with: scripts/jobs.mjs r2
function privateBucket(): Archive | undefined {
  const account = Deno.env.get("R2_ACCOUNT_ID");
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
  const bucket = Deno.env.get("R2_PRIVATE_BUCKET_NAME");
  if (!account || !accessKeyId || !secretAccessKey || !bucket) return undefined;
  const r2 = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  return async (key, body) => {
    const path = key.split("/").map(encodeURIComponent).join("/");
    const res = await r2.fetch(`https://${account}.r2.cloudflarestorage.com/${bucket}/${path}`, {
      method: "PUT",
      body,
      headers: { "Content-Type": "application/gzip", "Cache-Control": "private, no-store" },
    });
    if (!res.ok) throw new Error(`R2 put failed: ${res.status}`);
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!sameSecret(req.headers.get("x-jobs-secret"), Deno.env.get("JOBS_SECRET"))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  }) as unknown as Db;
  try {
    const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
    const vapid = publicKey && privateKey
      ? { publicKey, privateKey, subject: Deno.env.get("VAPID_SUBJECT") ?? Deno.env.get("SUPABASE_URL")! }
      : undefined;
    return Response.json(await runDueJobs(db, { vapid, archive: privateBucket() }));
  } catch (e) {
    console.error("jobs-worker", e);
    return Response.json({ error: "worker failed" }, { status: 500 });
  }
});
