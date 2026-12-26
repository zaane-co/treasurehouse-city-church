// Supabase Edge Function: the jobs worker (roadmap 0.16). pg_cron calls it through pg_net when
// jobs are due (private.jobs_tick), with the shared secret in x-jobs-secret. It is deployed with
// JWT checks off, so the secret is the only way in. Deploy: node --env-file=.env scripts/jobs.mjs setup
import { createClient } from "npm:@supabase/supabase-js@2";
import { AwsClient } from "npm:aws4fetch@1.0.20";
import { runDueJobs, sameSecret, type Db, type Storage, type Voice } from "./worker.ts";

// Both stay undefined until `node --env-file=.env scripts/jobs.mjs voice` has sent the settings.
function voiceSettings(): Voice | undefined {
  const key = Deno.env.get("AZURE_SPEECH_KEY");
  const region = Deno.env.get("AZURE_SPEECH_REGION");
  return key && region ? { key, region, name: Deno.env.get("AZURE_SPEECH_VOICE") || "en-NG-AbeoNeural" } : undefined;
}

/** The public Cloudflare R2 bucket, as src/lib/r2.ts writes to it. */
function publicStorage(): Storage | undefined {
  const account = Deno.env.get("R2_ACCOUNT_ID");
  const accessKeyId = Deno.env.get("R2_ACCESS_KEY_ID");
  const secretAccessKey = Deno.env.get("R2_SECRET_ACCESS_KEY");
  const bucket = Deno.env.get("R2_BUCKET_NAME");
  const publicUrl = Deno.env.get("R2_PUBLIC_URL")?.replace(/\/+$/, "");
  if (!account || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) return undefined;
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" });
  const send = async (key: string, init: RequestInit) => {
    const res = await client.fetch(`https://${account}.r2.cloudflarestorage.com/${bucket}/${key}`, init);
    await res.body?.cancel();
    if (!res.ok && !(init.method === "DELETE" && res.status === 404)) throw new Error(`storage answered ${res.status}`);
  };
  return {
    publicUrl,
    put: (key, body, type) =>
      send(key, {
        method: "PUT",
        body,
        headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" },
      }),
    remove: (key) => send(key, { method: "DELETE" }),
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
    return Response.json(await runDueJobs(db, { vapid, voice: voiceSettings(), storage: publicStorage() }));
  } catch (e) {
    console.error("jobs-worker", e);
    return Response.json({ error: "worker failed" }, { status: 500 });
  }
});
