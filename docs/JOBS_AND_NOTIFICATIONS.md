# Jobs and notifications

How background work and member notifications run (roadmap 0.16 and 0.17).

## How it fits together

1. **pg_cron** runs `private.jobs_tick()` every minute in the database.
2. The tick turns due **schedules** (`job_schedules`, each a local time in a timezone, Africa/Lagos by default) into rows in **`jobs`**. Each day can make only one job per schedule.
3. If any job is due, the tick calls the **`jobs-worker` Edge Function** through pg_net. The worker's address and shared secret are kept in Vault.
4. The worker claims due jobs (with a lease, so two workers never take the same one), runs each one by its `kind` and reports back. A failed job is tried again after 30 s, 1, 2, 4 … minutes (up to an hour), five times by default.

Job kinds today:

| Kind | What it does | When |
|---|---|---|
| `test.ping` | Proves the runner works | Daily at 00:00 Lagos (`heartbeat` schedule) |
| `housekeeping` | Removes old identity-check codes, finished jobs and dead push devices | Daily at 03:00 Lagos |
| `broadcast.send` | Sends one broadcast: inbox copies, then Web Push to each device | When a broadcast is saved, for its send time |
| `devotional.remind` | Pushes today's devotional to up to 100 devices | Queued every half hour by the `devotional-reminders` database task, for people whose reminder time has come |
| `devotional.voice` | Has one devotional read aloud by an Azure voice and stores the MP3 | Two minutes after a dated devotional is approved, or its words change while approved |

Server code queues a one-off job with `rpc("enqueue_job", { p_kind, p_payload, p_run_at, p_dedupe_key })` through the admin client. A dedupe key makes asking twice harmless.

## Notifications

- **Who may send to whom** is enforced by the database (`broadcasts_insert` in `20261226100700_notifications.sql`):
  - Whole church: Super Admins, and Pastors or Administrators not limited to particular branches.
  - One branch: staff who cover it.
  - One group: staff over it, or the group's own leader (Department/Cell messages only).
- **Categories**: Devotional, Live service, Announcements, Department and cell. A member who turns a category off gets neither a push nor an inbox copy.
- **Delivery**: Web Push, signed with the VAPID keys and encrypted for each device (RFC 8291). Every recipient also gets an in-app inbox copy (`notifications`), the backup when push is off.
- **Email is not used** for devotionals, reminders, announcements or rosters (D4). Email is for sign-in, the identity-check code and welcome or invite messages.
- **Devotional reminders** (`20261226300200_devotional_reminders.sql`): sent at each member's own time, 6:00 am Lagos unless they choose another, once a day and only when today's devotional is approved. People who turned Devotional off or already opened today's are left out. One approved late still reminds people whose time was in the last 2 hours. The inbox keeps only the newest one.
- **Dead devices**: a device the push service reports as gone (404/410) is removed at once. Housekeeping removes devices that fail 10 times or haven't worked in 180 days. Signing someone out everywhere removes their devices too.

## The devotional voice

- `20261226300400_devotional_voice.sql` queues the job. The worker sends the title, memory verse, message and prayer to Azure Speech, stores the MP3 in the public R2 bucket, and links it to the devotional (`audio_url`). Members and the pastor hear the same file.
- **Until there is a file**, or when it can't be loaded, the member app reads with the device's own voice.
- **Changing the words** of an approved devotional takes the old file away and makes a new one. Taking it down and approving it again unchanged reuses the file. Library items are read only once they are used for a day.
- **Settings**: `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` from the Speech resource in the Azure portal, and `AZURE_SPEECH_VOICE` only to change the voice from `en-NG-AbeoNeural` (Abeo, chosen 2026-12-26). Put them in `.env`, then run `scripts/jobs.mjs voice`, which passes them and the R2 settings to the worker. Without them the job is skipped.
- **Free allowance**: 500,000 characters a month on Azure's F0 tier. A 4,000-character devotional every day uses about 125,000.
- Job says `Azure Speech answered 401`: the key or region is wrong. `429`: too many requests or the allowance is used up; it is tried again.

## Commands

All read `SUPABASE_ACCESS_TOKEN` and `NEXT_PUBLIC_SUPABASE_URL` from `.env` and never print secrets.

```sh
npm run db:migrate                                   # tables, rules and the pg_cron tick
node --env-file=.env scripts/jobs.mjs setup          # deploy the worker and connect it (run again to rotate its secret)
node --env-file=.env scripts/jobs.mjs deploy         # deploy worker code changes, keeping the secret
node --env-file=.env scripts/jobs.mjs vapid          # make the Web Push keys, once (--rotate replaces them)
node --env-file=.env scripts/jobs.mjs voice          # give the worker the Azure and R2 settings, and have recent devotionals read
node --env-file=.env scripts/jobs.mjs voice --sample # make MP3s of four voices to compare, on this computer only
node --env-file=.env scripts/jobs.mjs ping           # queue a test job now
node --env-file=.env scripts/jobs.mjs status         # the last 15 jobs, in Lagos time
```

`vapid --rotate` cuts off every subscribed phone, which must then subscribe again. Use it only if the private key is exposed.

The worker's code is in `supabase/functions/jobs-worker/`: `worker.ts` holds the logic (tested in `tests/unit/jobs-worker.test.ts` and `web-push.test.ts`), and `index.ts` is the Edge Function wrapper. Local databases and CI never call out: without the Vault entries, ticks queue jobs and stop there.
