// Supabase Edge Function: the jobs worker (roadmap 0.16). pg_cron calls it through pg_net when
// jobs are due (private.jobs_tick), with the shared secret in x-jobs-secret. It is deployed with
// JWT checks off, so the secret is the only way in. Deploy: node --env-file=.env scripts/jobs.mjs setup
import { createClient } from "npm:@supabase/supabase-js@2";
import { runDueJobs, sameSecret, type Db } from "./worker.ts";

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
    return Response.json(await runDueJobs(db, { vapid }));
  } catch (e) {
    console.error("jobs-worker", e);
    return Response.json({ error: "worker failed" }, { status: 500 });
  }
});
