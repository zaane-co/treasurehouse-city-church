# Treasurehouse City Church App: Delivery Roadmap

Source: *Pentecostal Church Management App PRD v1.0* (repo root). This plan turns that PRD into
phases with numbered tasks, things to deliver, and exit criteria. It adds proposed answers for the
questions the PRD leaves open.

**Status of this document:** draft for review. Each item marked **Proposed** is a recommended default.
Confirm or change it before the phase that depends on it starts. Record the answer in the
register tables below.

---

## Progress

| Date | Done |
|---|---|
| 2026-12-26 | **0.1** baseline migration read from production, types generated (`npm run db:types`). **0.5** migrations-only rule in the README; `npm run db:migrate` applies them. **0.6** the five roles kept, narrowed by `branch_access` and group leadership. **0.8** access helpers in the `private` schema. **0.9** rules on every table except `email_deliveries`, which only the server touches; pastoral notes moved to `member_pastoral_notes`; every dashboard page and action now uses the staff member's own sign-in, and staff are found through `profiles.user_id` instead of by email. The service-role key is now used only to send email (the identity-check code, the email layer and the Resend webhook); the contact form and the public intake forms go through database functions that check every field and cap entries per hour (`submit_contact_message`, `submit_intake`). **0.10** 133 checks in `supabase/tests` (access rules, church structure, account linking) with shared fixtures, run with `npm run db:test`. **0.7** `zones` and `areas` (branch > zone > area > cell), groups limited to cell, department, ministry and team. **0.11** member sign-up at `/signup` with Turnstile checked on the server, confirmation email that works on any device, a clear message and "send again" for an unconfirmed email; no staff sign-up. **0.12** automatic account linking (P4, decided) and the Link requests page for possible duplicates. **0.15** `audit_events` is append-only for every role (trigger) and written through `log_event()`. **0.18** (code half) `sendEmail()` in `src/lib/email.ts`, `message_templates`, every send logged in `notification_jobs` and `email_deliveries`, opt-out respected, Resend webhook at `/api/resend/webhook` recording deliveries, bounces and complaints. Waits on the Resend key and domain to send for real. **0.3** member app at `/app` with its own layout; signed-out visitors go to `/login`, staff still land on `/admin`. **0.22** member app shell: bottom tabs (Home, Media, Community, Me, plus Leader for anyone who leads an active group), dark mode (same as phone, light or dark) and four text sizes, kept in cookies so the first paint is right. The look follows the church's request to take Daily Manna as the model: a menu down the left on computers with pages using the full width, bottom tabs on phones, Poppins with Playfair Display for scripture, soft rounded panels, in the church's navy and gold. **0.21** (built; the phone check in "done when" is still to do) manifest opening `/app` full screen, icons cut from the logo's gem-and-flame mark (`scripts/make-app-icons.mjs`, until the designer's set arrives), iPhone home-screen settings, a one-tap "Install app" button where the browser offers it and Share → Add to Home Screen steps on iPhone (P22). The service worker keeps only the app's build files, icons and an offline screen: member pages hold personal data, so they always come from the network and are never cached, and sign-out clears the cache. Offline copies of personal data are left to 0.23, per account. **0.23** (app half built; the two-day airplane-mode check in "done when" is still to do) changes made offline wait in IndexedDB, one database per account (`src/lib/offline-queue.ts`), are sent oldest first when the app opens, comes back to the front or reconnects, and show "waiting to send" in the top bar until the server confirms them (P25); each has its own id as an idempotency key (P11); My details is the first screen to use it. A sign-in server that can't be reached shows "We can't reach the church right now" instead of the sign-in page. Errors on member screens show a retry screen and are reported, without personal data, to the server log (`/api/client-errors`). Sign-out clears the cache and the queue, and warns first if changes haven't been sent. Session cookies are HttpOnly (secure in production), and the proxy no longer sends anyone to sign-in when it can't reach Supabase (`tests/unit/proxy-session.test.ts`). **0.16** jobs: `jobs` and `job_schedules`, a pg_cron tick every minute calling the `jobs-worker` Edge Function with a shared secret kept in Vault, idempotent through a dedupe key, retried with backoff; schedules use the Lagos clock (heartbeat 00:00, housekeeping 03:00). Server code queues work with `enqueue_job`. The "done when" check (a job at 00:00 Lagos) is confirmed with `node --env-file=.env scripts/jobs.mjs status`. **0.13** in code: the `devices` table, sign-out per device and "Sign out everywhere", refresh-token rotation on with no inactivity timeout; the "done when" (sessions lasting over 90 days) waits on time. **0.14** done: authenticator sign-up, emailed-code fallback, the 15-minute window, and finance tables return nothing without the check. **0.17** back end live (push subscriptions, preferences per category, broadcasts with checks on who may send to whom, Web Push sent from the jobs worker, the inbox) and the app side built: push and tap handling in the service worker, Me > Notifications (turn on for this phone, a switch per category), the inbox with "Mark all as read", a bell with the unread count, and sign-out removes the phone's subscription; "Also notify members" on dashboard announcements. Waits on a real-phone check. **0.19** uploads live (`/api/uploads` through the app's server, which signs each request to R2, so keys never reach the phone; type checked from the file's first bytes; 50 an hour; private files open through one-minute links at `/api/files/<id>`) and photos shrunk on the phone before upload (`src/lib/image-compress.ts`, `src/lib/upload-client.ts`), which also drops where a photo was taken. Photos for profiles, posts and events work now; private documents wait on a second, private bucket (`R2_PRIVATE_BUCKET_NAME`), since the current one is public. **0.20** usage events: `/api/events` (works with `sendBeacon`) records a fixed list of events with no personal data as the signed-in person; Super Admins read `kpi_daily()` (by Lagos day) and `kpi_snapshot()` (push opt-in and install rates); kept 13 months. *Keeping the database under Supabase's 500 MB (decided 2026-12-26): every night housekeeping adds each Lagos day up into `analytics_daily`, and events over 60 days old go to the private R2 bucket as one gzipped file per day (`analytics.archive` job, 03:30), after which they are removed from the database; until `R2_PRIVATE_BUCKET_NAME` is set and `node --env-file=.env scripts/jobs.mjs r2` is run, nothing moves and the 13-month limit still applies. Install events stay, for the install rate. Housekeeping also removes read notifications after 90 days, all notifications after 180, and broadcast push results after 30. `kpi_daily()` now also counts devotional readers a day, and `kpi_snapshot()` gives readers today and this week, people on a streak and their average streak.* The Usage page (`/admin/usage`, Super Admins only, under Admin in the menu) shows them: readers today and this week, readers a day, how many opened devotionals were read to the end, people on a streak, people a day, notification opt-in, install rate and unexpected sign-outs (aim: none), with bar charts of readers and people per day over 7, 30 or 90 days and the same figures as a table. Counts only, never names. **0.4** checks on every pull request in `.github/workflows/checks.yml`: lint, type check, unit tests, then a fresh local Supabase built from the migrations and seed, running every access test. Not run yet: it runs on the first pull request, and blocking merges needs the branch rule in GitHub settings. **0.2** `supabase/seed.sql`, a sample church for local work and CI only (2 branches, 3 zones, 6 areas, 12 cells, 6 departments, 300 members, 600 gifts), checked against the live structure in a transaction that was rolled back; no staging project (decided 2026-12-26), so `supabase start` is the one-command rebuild. **0.24** My details: members edit their own name, phone, birthday, address and email preference through `update_my_member_details()`; staff see "Updated by the member" on the member page. Also: separate staff (`/admin/login`) and member (`/login`) sign-in; NGN and USD giving with a preferred currency; public intake forms with a review queue (`/admin/forms`, `/f/<slug>`). |

Still open in Phase 0: the first run of the pull-request checks (0.4) and the GitHub rule that blocks merging on a failure;
waiting on time or setup: the first midnight run of 0.16, sessions past 90 days (0.13), the private upload bucket (0.19);
and the phone checks for 0.21 (install on a real iPhone and Android phone), 0.23 (two days in airplane mode),
0.17 (a notification arrives on a locked phone) and 0.19 (a 4 MB photo uploads at under 300 KB).

Decided 2026-12-26: sign-up doesn't ask for date of birth (P6); My details collects it, and Phase 1B asks for it
before someone first posts in the community. Error reports go to the server log only, with no outside service for now.
Phase 1A starts only once Phase 0's exit checks pass, with one exception the church approved on 2026-12-26: the daily devotional goes ahead now (1.3 and the calendar in 1.4 on the dashboard; the member side, the Home card and the 1.6 reader, by the UI session).

## How to read this

- **Decisions (D-numbers):** choices that change how things get built. Settle them before the phase listed.
- **Pitfalls (P-numbers):** gaps, risks or open questions in the PRD, each with a proposed answer.
- **Tasks (`0.1`, `1.7`, …):** the units of work. Each one has a "Done when" test.
- **Exit criteria:** a phase is finished only when every criterion passes. Don't start the next
  phase's dependent work before then.

---

## Starting point

Already built (Next.js 16, Tailwind v4, Supabase):

- Public site: home, about, sermons, events, give, contact.
- Staff dashboard: members, attendance, manual giving, groups, events, announcements, settings.
- Staff sign-in: email and password, Google, password reset through Resend (see `docs/AUTH_SETUP.md`).

What this means for the plan:

1. **The database structure isn't in the repo.** The church tables exist only in Supabase; the repo
   has one migration (`contact_messages`).
2. **Every query uses the service-role key.** Row-level security (RLS) is on but has no policies.
   A member app and scoped leaders (a cell leader sees only their cell) both need real policies.
3. **Roles aren't tied to a place.** There are five (`super_admin, pastor, administrator,
   finance_officer, member`), each applying church-wide. **These five stay as they are (D8).** What
   narrows them is data the database already has: `branch_access` and leader assignments.

Phase 0 fixes these three before any PRD feature is built.

---

## Decision register

| ID | Decision | Proposed | Needed by | Status |
|---|---|---|---|---|
| D1 | Mobile app: native or web app | **An installable web app (PWA), built in this same Next.js project.** Members open it in their phone's browser and add it to their home screen. There are no app stores. Sessions use HttpOnly cookies, which PRD §3.1 allows for web. Web app limits and how we handle them: P22–P25. | Phase 0 | **Decided** (web app) |
| D2 | Member sign-in | **Email and password, or Google**, the same as staff. **No phone sign-in.** | Phase 0 | **Decided** (no phone sign-in) |
| D3 | Where access rules are enforced | **Postgres RLS is the one gatekeeper for every screen**, both the staff dashboard and the member app. The service-role key stays only in payment notifications, scheduled jobs and email sending. | Phase 0 | **Decided** (2026-12-26) |
| D4 | Messaging provider | **Push notifications and the in-app inbox carry everything routine**: devotionals, reminders, announcements, rosters. **Email, through Resend, is only for password resets and welcome messages** (decided 2026-12-26). There is no devotional email. **No SMS or WhatsApp.** Guests who give no email get no automatic welcome; the follow-up pipeline (1.20) still assigns someone to call them. Confirmed the same day: two account-security emails stay, the sign-up confirmation (P4) and the emailed identity-check code (P17), and an app invite sent by staff from a member's record counts as a welcome. Invites sent in bulk are spread out to stay under Resend's daily limit (100 a day on the free plan, shared with every other email). | Phase 1B | **Decided** (email for resets and welcomes only) |
| D5 | Payment gateway | **Paystack** for dedicated virtual accounts, card and transfer checkout, and recurring giving. Monnify is the alternative. Check fees and whether the church qualifies for virtual accounts before signing. | Phase 2 (start sign-up in Phase 1) | Open (decide later) |
| D6 | Bible translations | **KJV, stored in our own database and saved on the phone for offline reading** (public domain), plus **WEB** (public domain, modern English). Add NKJV, NIV and AMP only once each licence is signed. | Phase 1A | **Decided** (KJV and WEB) |
| D7 | Church timezone | **Africa/Lagos**, kept as an organisation setting. Every scheduled job uses it; all timestamps are stored in UTC. | Phase 0 | **Decided** (Africa/Lagos) |
| D8 | Roles | **Keep the five existing roles** (`church_role`: `super_admin, pastor, administrator, finance_officer, member`). No new roles and nothing renamed or moved. Narrower access comes from assignments: `branch_access` (which branches a pastor, administrator or finance officer covers), group leaders (`groups.leader_member_id`, `group_memberships.membership_role = 'leader'`) for cells and departments, and `branch_leader_assignments.leader_role` for branch duties such as follow-up head. See P1. | Phase 0 | **Decided** (keep the five roles) |
| D9 | Hosting plan | **Supabase Pro**: point-in-time backups are needed once the finance ledger exists, and Pro adds session controls. Vercel for hosting. | Phase 0 | Open |
| D10 | Code layout | **One Next.js app.** Public site at `/`, staff dashboard at `/admin`, member app at **`/app`** (its own route group and layout, and the home-screen start page). Shared logic such as the verse parser and video link reader lives in `src/lib`. | Phase 0 | **Decided** (`/app`) |

---

## Start now: slow approvals

These involve third-party approvals that can take weeks. Start them now so they don't hold up later phases.

| Item | Why | Needed by |
|---|---|---|
| App icon set (192 px, 512 px, and a "maskable" version) and a splash colour, in the church's branding | Home-screen install | Phase 0 |
| Resend: verify the church's sending domain (DNS records) | Every email: password resets, welcomes and account security (D4) | Phase 0 |
| Payment gateway business verification and virtual-account approval | Giving | Phase 2 |
| Bible licence enquiries (Biblica for NIV, HarperCollins for NKJV, Lockman for AMP), or API.Bible | Translation toggle | Phase 1A (KJV covers launch) |
| Devotional writing plan: a pastor or the media team writes and a pastor approves (decided 2026-12-26). Still to do: name the writers, and write the first 60 days ahead | Publishing every day from launch | Phase 1A |
| Thermal label printer model for Kids' Church: it must print from a browser's normal print dialog | Pickup tags | Phase 3 |

---

## Pitfall register (proposed answers)

| ID | Pitfall | Proposed answer | Confirm with | Phase |
|---|---|---|---|---|
| P1 | The PRD's workflows mention people its roles table doesn't (department heads, cell leaders, follow-up head and workers, moderators) | **Duties, not roles.** The five roles stay (D8). A *cell leader* or *department head* is the leader of a group whose category is `cell` or `department`. A *follow-up head* or *follow-up worker* is a `branch_leader_assignments` row with that `leader_role`. *Moderating* is done by pastors and administrators within their branches. A *worker* is a member of a department group. Any of these people can also be plain members. | Senior Pastor | 0 |
| P2 | Giving accounts per *category* show what money is for but not *who* sent it, yet members must see their own giving history | **Mix of both.** (a) Category accounts stay the publicly announced numbers, for anyone including visitors. (b) Each member signed in to the app gets a **personal giving account** (one virtual account per member), and gifts to it are matched exactly. (c) Gifts made through the app are matched exactly. (d) For gifts to a category account, try to match the sender name and account to the member's saved "my bank details"; if no match, record the gift as anonymous. For personal-account gifts, the category comes from the keyword parser, defaulting to "General Offering", with unclear cases going to the review queue. | Finance Lead, Senior Pastor | 2 |
| P3 | Cash counted at service isn't a bank record, so the "cannot be edited" rule can't apply to it the same way | A separate kind of record: **manual receipts**. Two counters record each count. Entries can be edited for 24 hours, every change is logged with old and new values, then the entry locks. A later step matches the bank deposit line to the counted total. Dashboards show bank and cash separately. | Finance Lead | 2 |
| P4 | How a new app account connects to an existing member record | **Decided by the church (2026-12-26): no matching by hand; members sign up and get access to every member module straight away.** On each visit to the member app, `claim_member_record()` takes the login's confirmed email and matches it against `members.email`, ignoring capitals. **Exactly one unclaimed match:** linked. **Several matches:** linked to the one whose first and last name equal the sign-up name (ignoring capitals and spaces); if none or several do, a new record is made and staff get a non-blocking *possible duplicate* to review (Link requests), where they can move the login to the right record. Never linked to an arbitrary one, which could show someone another person's giving. **No match:** a new member record is made (status visitor, the church's first branch) and linked. **Unconfirmed email:** never linked. The church is the matches' church, else `organizations.signup_default`. Records are linked through the sign-in account ID (`profiles.user_id`), never by email alone. Members keep their own details up to date from the app, and staff see when they did. | — | 0, **Decided** |
| P5 | "Pastoral-only" prayer requests: who exactly sees them? | Visible to pastors covering the member's branch (`pastor` with `branch_access` to it). Super Admins see them only when one is escalated. The cell's leader sees one only if the member ticks "share with my cell leader". Every view is logged. | Senior Pastor | 1B |
| P6 | Children and teenagers (the #Youth forum tag, Kids' Church) | **Decided (2026-12-26): date of birth is not asked at sign-up.** It is collected in My details, and asked for before someone first posts in the community. **Under 13:** read-only in the community. **13–17:** can post only under Youth, and every post is approved before it appears. There is no private messaging anywhere, and none is planned. Parents enter Kids' Church records, with consent recorded (timestamp, wording version). Data protection (Nigeria's NDPA): privacy notice, consent for prayer and children's data, a named data protection contact, and retention rules (P20). | Senior Pastor, legal adviser | 1B, 3 |
| P7 | Writing about 365 devotionals a year | Written one day at a time in the dashboard; **no spreadsheet import** (dropped by the church, 2026-12-26). An editorial calendar shows gaps. Alerts go out when fewer than 14 approved days are queued. If a day has no approved devotional, one is taken from a **reusable library** of approved, undated devotionals (decided 2026-12-26); if the library is empty too, the app shows the archive (it doesn't break). | Media lead | 1A |
| P8 | "12:00 AM" and "7:00 AM" don't say which timezone | D7: one organisation timezone, applied when each job runs. | — | 0 |
| P9 | NKJV, NIV and AMP are copyrighted | D6: launch with KJV and WEB, stored in our own database. The translation toggle shows only licensed versions. | Senior Pastor | 1A |
| P10 | Changing the real database without its structure in the repo | Back up first. Pull the structure into migrations. From then on, **no structure changes in the Supabase dashboard**; changes go only through migrations, tested on staging. | Dev lead | 0 |
| P11 | Offline submissions arriving twice or in the wrong order | The app generates each record's ID and an idempotency key, so the server accepts each submission only once. Private notes and highlights: the latest edit wins. Cell reports: one per cell per week; a second submission becomes a logged edit. | — | 0, 1B, 2 |
| P12 | The same first-timer registered more than once | Check for duplicates by standardised phone number. A returning visitor raises the visit count and adds to their timeline instead of creating a new guest. | — | 1B |
| P13 | Someone screenshots the check-in QR code and shares it | **Decided (2026-12-26): one code per service, made by the attendance admin in the admin attendance module (shown in a popup, printable to PDF), valid only on that service's day** (an hour before the start until three hours after, Lagos time), instead of a code that changes every 30 seconds. Each member checks in once per service, and staff see every check-in, so a shared photo of the code shows up. An optional location check can follow if abuse appears. | — | 2 |
| P14 | Missed or repeated payment notifications | Verify each notification's signature. Store each provider reference only once. A **nightly check against the provider's records** catches missed notifications. Alert when the totals disagree. | — | 2 |
| P15 | "No role, not even Super Admin, can edit bank records," yet the database owner technically can | Database triggers reject UPDATE and DELETE on ledger amounts for every role. Each row also stores a **hash of the previous row**, so any direct tampering shows up. A nightly job checks the chain and alerts the trustees if it breaks. | Trustees | 2 |
| P16 | "Needs Care" flagging people who simply weren't expected that week | Count only services or cells the member is expected at. Leave out members marked travelling or away. The flag needs enough check-in uptake to be meaningful; until then it uses cell reports only. | Branch pastors | 2–3 |
| P17 | Identity check before sensitive actions on the web | Supabase MFA (authenticator app), with an emailed code as the fallback. Passkeys (Face ID or fingerprint through the browser) can be added later if Supabase supports them as a second factor by then. A check lasts 15 minutes. Finance and role-change policies require it in the database itself (`auth.jwt()->>'aal' = 'aal2'`). | — | 0 |
| P18 | Remote sign-out for lost devices | A `devices` table (one row per device a person is signed in on). Super Admin "revoke" ends that person's sessions on the server and removes their notification tokens. The app's next token refresh fails and it signs out cleanly. | — | 1A |
| P19 | ~~Waiting on WhatsApp template approval~~ | No longer applies: D4 is email only. | — | — |
| P20 | How long data is kept | Guests who never join: personal details anonymised after 24 months. Prayer requests: deleted 12 months after closing. Kids' check-in logs: 24 months. Ledger: kept permanently (needed for audits). Access audit logs: 7 years. | Trustees | 1B–3 |
| P21 | Measuring the success metrics | Usage tracking starts in Phase 0. Tracked: devotional opened and finished, streak days, notification opt-in, home-screen installs, unintended sign-outs, first-timer contact time, cell report on time, ledger items sorted automatically. | — | 0 |
| P22 | On iPhone, a web app gets notifications only after it's added to the home screen (iOS 16.4 or later). Safari may also clear a website's saved data if the site isn't used for a while. | **The app helps members install it.** Android: a one-tap "Install app" button. iPhone: a short illustrated guide ("Share → Add to Home Screen"), shown until installed. The notification banner (1.2) asks for install first on iPhone. Track install rate as a KPI. Offline data is only a copy: the server holds the real data, so clearing it loses nothing that has been sent. | — | 0, 1A |
| P23 | A web page can't open the phone's notification settings after a member said no (PRD §3.2, "denied-state recovery") | The banner detects the "blocked" state and shows **step-by-step instructions for the member's browser**. iPhone: Settings → Notifications → the app. Android Chrome: the lock icon → Permissions → Notifications. Once permission is granted, it hides itself automatically. | — | 1A |
| P24 | A browser can't schedule a reminder on the phone by itself | **The server sends each reminder** as a push notification at the time the member chose (job runner, 0.16). Members without push permission get the reminder inside the app instead. | — | 1A |
| P25 | iPhone browsers don't send queued offline items in the background | The queue is sent **when the app is opened or the connection returns**. Each item shows "waiting to send" until confirmed, so nothing looks saved when it isn't. | — | 0 |

---

## Phase 0: Foundation

**Goal:** a safe, versioned and testable base, where every role sees exactly its own scope on web and
phone browsers. Members see nothing new in this phase.

**Needs:** D1, D2, D3, D7, D8, D9 and D10 confirmed.

### 0A. Repo and environments
| ID | Task | Done when |
|---|---|---|
| 0.1 | Back up production. Pull the existing structure into `supabase/migrations` as a baseline. Generate TypeScript types. | `supabase start` from scratch rebuilds the production structure, and the current dashboard runs against it |
| 0.2 | Create a staging Supabase project and Vercel preview environment. Write a seed script for a sample church: 2 branches, 3 zones, 6 departments, 12 cells, 300 members. | Staging can be rebuilt from migrations and the seed with one command |
| 0.3 | Code layout (D10): an `/app` route group for members with its own layout, next to `(site)` and `/admin` | A signed-in member lands on `/app`; staff still land on `/admin` |
| 0.4 | CI checks on every pull request: lint, type check, migrations applied, RLS test suite | A pull request with a failing access test can't be merged |
| 0.5 | Write the rule: structure changes go through migrations only (P10) | Rule in the README |

### 0B. Identity and access
| ID | Task | Done when |
|---|---|---|
| 0.6 | **Scope on the five roles (D8, P1):** `branch_access` decides which branches a pastor, administrator or finance officer covers (Super Admins cover all; no rows means the whole church, as today). Leader duties come from groups and `branch_leader_assignments`. No new roles, nothing moved. | Existing staff keep exactly the same access |
| 0.7 | Church structure on existing tables: cells and departments are `groups` (category `cell` or `department`, a leader, members). Add `zones` and `areas`, with `groups.zone_id` and `groups.area_id`. Every table carries `organization_id` and `branch_id`. | The seed fills them; foreign keys and indexes are in place |
| 0.8 | Access helper functions in SQL: `current_profile_id()`, `current_role()` (highest of the five), `covers_branch(branch_id)`, `leads_group(group_id)`, `can_see_member(member_id)`, `is_step_up()` | Unit-tested in SQL |
| 0.9 | RLS policies on every existing and new table. Move the admin dashboard from the service-role key to the signed-in user's own database connection. | `grep service_role` finds only jobs, payment notifications and email sending |
| 0.10 | **Role-by-role access tests:** a test user for each of the five roles (one church-wide, one limited to a branch), plus a group leader and a follow-up worker who are members; each table and action checked against the expected result | All pass in CI. This test matrix is the reference for what each role may do |
| 0.11 | Member sign-in (D2): email and password, or Google. Reuses the staff setup through Resend (`docs/AUTH_SETUP.md`). Turnstile on sign-up. Records are linked by `profiles.user_id`, not by email lookup. The Google callback stops signing out people with no staff role; instead, only the dashboard is closed to them. | A member signs in by each method, in the phone browser and from the home-screen app; a member can't open `/admin`; staff sign-in is unchanged |
| 0.12 | Account linking (P4, decided 2026-12-26): automatic on the first visit to `/app`. *The Link requests page and its queue were removed on 2026-12-26 (no longer used): possible duplicates are noted in the audit log (`member.self_signup`) instead.* | Tested in SQL: one match links; no match makes a visitor record and links it; several matches link on the exact name or make a new record, noted in the audit log; an unconfirmed email never links |
| 0.13 | Session settings: rotating refresh tokens on, no inactivity timeout, `devices` table (P18). Production already has rotation on, no time box and no inactivity timeout (checked 2026-12-26) | Sessions last more than 90 days on staging |
| 0.14 | Identity check before sensitive actions (P17): sign-up to an authenticator app, the emailed-code fallback, the 15-minute window, database policies that need `aal2` | Opening a finance table without the check returns nothing |

### 0C. Platform services
| ID | Task | Done when |
|---|---|---|
| 0.15 | `audit_log`: entries can be added but never changed or deleted (enforced by a trigger), written through `log_event(actor, action, target, meta)` | UPDATE and DELETE are rejected for every role |
| 0.16 | Job runner: `pg_cron` places jobs in a `jobs` table; a worker (Supabase Edge Function) processes them. Jobs can safely run twice, retry with a delay, and run in the church's timezone (D7). | A test job runs at 00:00 Africa/Lagos and only once |
| 0.17 | Notifications: `push_subscriptions` (one per browser or device), `notification_preferences` (Devotional, Live Service, Announcements, Department/Cell), `broadcasts` with checks on who may send to whom. Delivery by **Web Push** (VAPID keys, sent from the server). Expired subscriptions are removed. An in-app inbox is the backup. | A cell leader can't send to the whole church; opted-out categories aren't delivered |
| 0.18 | Email layer (D4): one function that sends through Resend, a `message_templates` table, every send logged in the existing `email_deliveries` table, bounces and complaints recorded from Resend's webhook, and members' email opt-out (`members.email_opt_in`) respected | One function call sends a templated email, each send is logged, and an opted-out member gets nothing |
| 0.19 | File storage: public and private R2 buckets, signed uploads, images compressed in the browser before upload | A 4 MB photo uploads at under 300 KB |
| 0.20 | Usage tracking (P21): an `analytics_events` table, a small set of events, starter KPI queries | Events from the dashboard and the member app arrive |

### 0D. Member app shell (installable web app)
| ID | Task | Done when |
|---|---|---|
| 0.21 | **Install basics:** `app/manifest.ts` (name, icons, `display: standalone`, start page `/app`), the icon set, and a service worker that saves the app's screens for offline use. Install help (P22): a one-tap button on Android, a guide on iPhone. | Installs to the home screen on an iPhone and a low-cost Android phone, and opens full screen with no browser bar |
| 0.22 | **Member app shell:** bottom tabs (Home, Media, Community, Me, plus a Leader tab shown by role), dark mode, a font-size setting | Usable one-handed at the largest font size |
| 0.23 | **Offline and sessions:** offline storage in IndexedDB. An offline queue that sends saved items when the app opens or the connection returns (P11, P25). Sessions in HttpOnly cookies, refreshed by the server. **A failed request while offline never sends anyone to the login page.** Error reporting. | Two days in airplane mode, then back online: still signed in, and queued items are sent |
| 0.24 | **My details** (added 2026-12-26 at the church's request): members keep their own name, phone, birthday, address and email preference up to date from Me. Email, status, branch and church dates stay staff-only. The change shows in the dashboard straight away. | A member changes their phone in the app and staff see it, marked "Updated by the member", on the member page |

**Exit criteria for Phase 0**

- [ ] Every role's test user, in both the staff dashboard and the member app, sees exactly the expected data (the 0.10 suite passes). *The database suite passes (465 checks); the screens are checked in the Playwright run.*
- [x] Nothing in the app code uses the service-role key except jobs, payment notifications and email sending. *Done 2026-12-26: only email sending uses it.*
- [ ] A staging rebuild from migrations and seed works in one command. *No staging (decided 2026-12-26): `supabase start` rebuilds locally, and the pull-request checks do it from nothing each time. Ticked once those checks have run green.*
- [ ] The existing dashboard works as before on the new roles. *For the Playwright run.*

---

## Phase 1A: The daily habit (first launch members see)

**Goal:** members open the app every day for the devotional and sermons, and nobody is ever
signed out against their will.

**Needs:** Phase 0 exit criteria. D6 settled. The first 60 days of devotionals written (P7).

| ID | Task | Done when |
|---|---|---|
| 1.1 | Session persistence checks. Scripted scenarios: access token expired while offline, killing the app mid-refresh, a revoked device (P18). *Done 2026-12-26. Against the live sign-in server (`node --env-file=.env scripts/session-check.mjs`, 11 checks, with a throwaway login it removes): a refresh whose answer never reached the phone still works when the app opens again later, on the same session; three refreshes at once all succeed; a revoked phone is refused while the person's other phone stays signed in. Through the real Supabase client in the proxy (`tests/unit/session-scenarios.test.ts`): a phone back after three days offline refreshes quietly, and a sign-in server that can't be reached or fails never signs anyone out. A revoked phone is sent to sign in, and the sign-in page then removes what it kept for offline use and stops its notifications; each push subscription now notes its session and is removed on the server when that session ends.* | No forced sign-out in any scenario |
| 1.2 | **Notification soft-ask banner** on Home and Devotional. On an iPhone where the app isn't installed yet, the banner first asks the member to add it to the home screen (P22). Pressing "Turn On" shows the browser's permission prompt. If the member blocked notifications before, it shows step-by-step instructions for their browser (P23). The banner hides automatically once allowed. Toggles for each category in Me > Notifications. *Built 2026-12-26 (UI session): a banner on Home and on each devotional. It asks first; "Turn on" brings up the browser's prompt; "Not now" hides it for 7 days. An iPhone that hasn't installed the app gets the add-to-home-screen steps first, and a browser that blocked notifications gets its own unblock steps. Permission changes, install prompts and installs are tracked.* | No system prompt on first launch, and opt-in is tracked |
| 1.3 | **Devotional content model and admin:** topic, memory verse, Bible reading, exhortation, prayer point or declaration, further reading, optional audio (stored in R2). Steps: Draft → Pastoral Approval → Scheduled → published at 00:00 Lagos time. Publishing is **by date, with no job** (decided 2026-12-26): the read rule lets members see an approved devotional once its date arrives, so nothing can fail at midnight. *Built 2026-12-26 and its table is live, Recorded audio: not used, since the church chose text-to-speech instead (2026-12-26). The upload kind `devotional_audio` (MP3, M4A, AAC or WebM, up to 4 MB; only the roles that write devotionals) stays in place, unused. Media team writers get the Administrator role (decided 2026-12-26).* | Nobody publishes without a pastor's or Super Admin's approval; publishing happens on time |
| 1.4 | ~~Bulk import from a spreadsheet~~ and batch approval: dropped by the church (2026-12-26). **Editorial calendar** with a gap alert below 14 days (P7). *The calendar and its on-page alert are built (2026-12-26).* **Reusable library** (P7): approved, undated devotionals; one is used on its own when a day has no approved devotional. *Built and live 2026-12-26: an hourly database task (`devotional-library`) fills today, and pastors can add a published devotional to it.* | An empty day is filled from the library with nobody acting, and nothing from it repeats within 12 months |
| 1.5 | **Bible passages:** a shared reference parser (`Jn 3:16-18`, `1 Cor. 13`, ranges, lists). KJV and WEB stored in our database, with the books in this week's readings saved for offline use. A pop-up passage panel with a translation toggle showing licensed versions only (D6). *Built 2026-12-26: the parser (`src/lib/bible/ref.ts`) is tested on 374 references; the KJV (31,102 verses) and WEB (31,098) are in the database (`bible_verses`, loaded by `scripts/bible.mjs` from eBible.org), read through `bible_passage` and, a whole book at a time for offline use, `bible_book`. **Passage panel built 2026-12-26 (UI session):** tap the key verse's reference or the Bible reading in a devotional to read it in a sheet (from the right on a computer), with a KJV/WEB switch the phone remembers, and Copy. **Offline books built 2026-12-26 (devotional session):** the books of the last seven days' key verses and readings are kept on the phone in both versions (only the reader's own with Data Saver on), 5 to 80 KB each, downloaded once and removed when no saved devotional reads from them or on sign-out; those passages then open at once with no connection (`src/lib/saved-books.ts`, `/api/bible/[translation]/[book]`). Checked on a production build with the server stopped; not yet on a real phone. The WEB says "Yahweh" where the KJV has "the LORD".* | The parser passes 200 test references |
| 1.6 | **Reader:** the PRD layout, an audio player at the top, the font setting, dark mode, **released days saved for offline use**, keyword and topic search of the archive. *Online reader built 2026-12-26 by the UI session: the Home card, the list of past days, and each day's page with Listen (the browser's own speech) and Share. **No early downloads** (decided 2026-12-26, instead of the PRD's next 7 days): each devotional is released on its day, and phones keep only days already released. **Offline copy and search built 2026-12-26:** the phone keeps the last 14 released days and refreshes them while the app is in use; with no connection, any app screen opens the saved devotionals, and a reading finished there is sent later. Signing out removes them. Search covers the whole archive by topic, word or Bible reference. **No recorded audio** (decided 2026-12-26): the devotional is read aloud by text-to-speech in the device's own voice, the most natural one it offers. **No outside voice service** (decided 2026-12-26): the Azure voice built that day was taken out before it was used.* | Today's devotional and recent days open offline once the phone has been online that day; no future day can be read |
| 1.7 | **Study tools:** highlights, bookmarks and private notes linked to a date. Saved on the device first, then synced (latest edit wins). *Server side built 2026-12-26: `study_items` (private to their owner; pastors and Super Admins can't read them) and one sync call, `sync_study_items`, where the latest edit wins and deletions reach other phones; 5,000 items per person.* *UI built 2026-12-26 (UI session): select words in a devotional to highlight them in one of five colours or add a note; bookmark the day; write a note for the day under the reading; Me > My notes lists everything by day. Everything is kept on the phone first (IndexedDB, one store per account) and synced on opening, after each change, when the connection returns and on leaving the page. Signing out sends what's waiting, then clears the phone's copy.* | Notes survive closing the app, and come back on a new phone or after the browser is cleared, once the member signs in |
| 1.8 | **Share cards:** church-branded memory verse or quote images, sized 9:16 for WhatsApp Status and Instagram Stories, made in the browser. Shared through the phone's own share menu (Web Share API), with a download as the fallback. *Built 2026-12-26 (UI session): "Share as a picture" in each devotional draws the key verse as a 1080×1920 navy-and-gold card on the phone (nothing is uploaded). It is shown first, then shared through the phone's share menu, or saved as a picture where sharing pictures isn't supported. Still to check on a real iPhone and Android.* | Share from the app in one tap on iPhone and Android |
| 1.9 | **Reminders and streaks:** morning reminders **sent by the server as push notifications** at the time each member chooses (P24), with the in-app inbox as the backup and never by email (D4). Streaks are counted on the server from "finished reading" events, in the church timezone. *Reminders are built 2026-12-26 and their server side is live: 6:00 am unless the member picks another half hour from 4:00 am to 10:00 pm, one a day, only when today's devotional is approved, and not to anyone who turned Devotional off or has already opened it. The time picker is in Me > Notifications, opening a devotional is recorded, and the inbox copy links to that day. Streaks are built and their database side is live 2026-12-26: a day counts when the member finishes any devotional that day (Lagos time; until 3:00 am the day before's still counts for the day before). Days with no devotional, or one approved after its day, never break a streak. Reaching the end after a fair reading time counts by itself, or the member taps "Mark as read"; offline readings are sent later and keep their day (up to 30 days). The count shows on Home, only to the member, who can hide it in Me > Display. Still to do: a test on a real phone, and showing the average streak on the KPI page (the figure is in `kpi_snapshot()` since 2026-12-26).* | A streak survives a reading done offline that syncs later |
| 1.10 | **Sermon library:** paste any link or embed code; the system reads the video ID for YouTube (watch, youtu.be, shorts, embed, live). **YouTube only** (decided 2026-12-26: no Vimeo and no audio-only uploads). A step-by-step guide sits beside the input. Privacy-enhanced YouTube embeds (youtube-nocookie); the app keeps only the video ID and builds the player itself, never the pasted embed code. An **Open on YouTube** button. Series, speaker and tags. Resume where the member stopped. The public `/sermons` page uses the same data. *Screens built 2026-12-26 (UI session): Dashboard > Sermons (list with drafts, add and edit with the paste box, a live preview and the step-by-step guide, delete); the app's Media tab (latest sermon, carry on watching, series and search) and each sermon's page with resume and Open on YouTube; the website's /sermons and /sermons/<id>, and the home page's latest message. The player shows YouTube's picture until play is pressed, so nothing loads from YouTube before then; the place is saved every 10 seconds, on pause and when the member leaves.* | 30 test URLs are read correctly; playback resumes within 5 seconds of where it stopped |
| 1.11 | **Home screen:** today's devotional, the latest sermon, announcements pinned by role and scope. *Announcements built 2026-12-26: they show across the top of the greeting card, one at a time, pinned ones first and then the last 14 days' (church's choice of place, 2026-12-26). "Got it" puts one away for that login on that phone; after the last, the card is back to normal. All of them stay in "From the church" below.* | Each scope sees only its own pinned items |
| 1.12 | **Admin: roles, branch access and devices.** Assign one of the five roles and the branches it covers; view devices and revoke them. Both need the identity check and are logged. *Built 2026-12-26: `set_staff_role`, `remove_staff_role`, `set_branch_access` and `revoke_device` each check the caller is a Super Admin of the church, need the identity check, never act on yourself, and write their own audit entry in the same step. Settings has a "Branches and devices" panel for each staff member.* | Every role change appears in `audit_log` |
| 1.13 | Beta with about 50 members (a mix of iPhone and Android) for two weeks, then open to the whole church: announced from the pulpit, with a QR code to the install page | Exit criteria below met |

**Exit criteria for Phase 1A**

- [ ] Zero unintended sign-outs in the beta, measured by the analytics event.
- [ ] Every day of the beta published at 00:00 without anyone acting.
- [ ] Daily devotional users, streaks, notification opt-in rate and home-screen install rate visible on a KPI page.
- [ ] Usable on a low-cost Android phone (2 GB RAM) on 3G: devotional opens in under 2 seconds once cached.

---

## Phase 1B: Community and essential admin

**Goal:** a safe, moderated community, and no more paper slips for first-timers.

**Needs:** Phase 1A live. The church's sending domain verified in Resend.
P5, P6 and P12 confirmed.

| ID | Task | Done when |
|---|---|---|
| 1.14 | **Forum core:** posts (text, images, links), threaded comments, reactions (Amen, Like), tags defined by admins, filtering by tag *Server side built and live 2026-12-26 (`20261226102600_forum.sql`, 94 checks): posts with up to 4 pictures and an https link, one level of replies, Amen and Like, tags kept by staff (General, Prayer, Word and Youth to start), a feed that loads 20 at a time with pinned posts on top, filtering by tag; each post and comment carries its id from the phone, so a resend makes no copy. Screens: UI session.* *Screens built 2026-12-26 (UI session): Community in the app is the forum (topics along the top, pinned posts first, 20 at a time with Older posts); a post's page with Amen and Like, comments with one level of replies, Report on posts and comments, and Delete for your own; New post with a topic, up to 4 pictures (shrunk on the phone) and a link; a date of birth is asked for through My details before the first post.* | Images compressed (0.19); list loads lazily |
| 1.15 | **Moderation:** report a post, a moderation queue, pin, lock, remove, mute a member. Approval before posting for under-18s (P6). Every action logged. *Server side built and live 2026-12-26: reports on posts and comments, one queue (waiting posts and comments, reports grouped per item, mutes), approve, pin, lock, remove with a reason the author sees, restore, mute for a time or until lifted; each in the audit log. A post belongs to its author's branch, which decides who moderates it. Age (P6): a date of birth is asked for before the first post; under 13 read only; 13 to 17 post and comment only under Youth, each approved first. Staff can't be muted. Not yet: notifications for replies and approvals.* *Screens built 2026-12-26 (UI session): Dashboard > Forum (Super Admins, pastors, administrators) lists what waits for approval, reports grouped per post or comment with their reasons and notes (remove with a reason, or dismiss), and mutes (1, 7 or 30 days or until lifted); Forum topics adds, renames, orders and hides topics. Moderators also approve, pin, close, remove and restore from a post's own page in the app.* | Pastors and administrators moderate only within the branches they cover |
| 1.16 | **Campaigns:** title, banner, start and end dates, a dedicated tag, posting mode (leaders only, or open). Pinned at the top of the forum with "Day X of N". Moved to a searchable **Past Campaigns** archive automatically by a job. *Server side built and live 2026-12-26 (`20261226102700_campaigns.sql`, 39 checks): Super Admins, pastors and administrators add, change and delete campaigns (`save_campaign`, `delete_campaign`, logged); each gets its own tag, used only while it is on; "leaders" mode lets only staff and group leaders start posts, while anyone may comment. `current_campaigns()` gives what is on and what starts within a week, with day X of N and the banner; housekeeping archives a campaign the night after its last day and turns its tag off; `past_campaigns()` searches the archive by title or description, and old posts stay readable. Moving the end date on brings one back. Screens: UI session.* | A campaign archives itself the day after it ends |
| 1.17 | **Prayer Wall and Testimonies** (brought forward from Phase 2): private (pastoral-only, P5) or public requests. Testimonies go through the moderation queue. *Server side built and live 2026-12-26 (`20261226102800_prayer_and_testimonies.sql`, 45 checks, including who may and may not read a private request). Public requests and testimonies are forum posts under each church's Prayer and Testimonies tags, so the forum's age rules, reports, queue and Amen apply; every member's testimony waits for approval (comments don't). Private requests (`prayer_requests`) are read only by their author in the table; pastors covering the member's branch, Super Admins once a pastor escalates one, and the cell leader only when the member shares it, read them through `pastoral_prayer_requests()`, which logs each view. Administrators and finance officers never see them. Members mark a request answered (with what happened), close it, stop sharing it or delete it. Screens: UI session.* | Private requests can't be seen by anyone outside the P5 rules (access test added) |
| 1.18 | **First-timer capture:** a public QR self-registration page with Turnstile spam protection, and a 15-second usher form that works offline. Name, phone, email (optional), area, prayer request, first-timer or new convert. Duplicate check (P12). | 20 forms filled offline all sync with no duplicates |
| 1.19 | **Automatic assignment and welcome:** a welcome email goes out if the guest gave an email (D4: no SMS or WhatsApp). Guests are assigned to the leader of the nearest cell by area, or else round-robin to the branch's follow-up workers (`branch_leader_assignments`). The 48-hour deadline starts. | Welcome email sent in under 1 minute; assignment rules tested |
| 1.20 | **Follow-up pipeline:** a board (Captured → Called → Visited → Joined Cell → Foundation School → Integrated). If a guest isn't marked Called within 48 hours, an alert goes to the branch's follow-up head (`branch_leader_assignments.leader_role = 'follow_up_head'`). Reassignment. | The escalation job fires at 48 hours on staging |
| 1.21 | **Spiritual milestones:** decision for Christ, water baptism, Holy Spirit baptism, Foundation School progress, worker ordination, on each member's timeline. *Built 2026-12-26 (devotional session). **Decided 2026-12-26:** Foundation School is two dates, started and finished; Super Admins, Pastors and Administrators record and see milestones in the branches they cover (finance officers and cell leaders can't); members see their own in the app (Me, My spiritual journey) and can't change them. Each has a date or "Date not known". They live in `member_milestones` (`20261226300600`), which takes over `members.decision_date` (dropped by `20261226300700` once the new code is live); approving a new-convert form records the decision there.* | Shown on the member's profile in the admin dashboard |
| 1.22 | **Basic document vault:** private R2 storage, expiring download links, a minimum role per document, versions, categories (constitution, workers' manual, bulletin, SOP, minutes). Each download logged. | A member can't fetch a workers' manual even with its direct link |

**Exit criteria for Phase 1B**

- [ ] KPI: share of first-timers contacted within 48 hours is reported weekly.
- [ ] The paper first-timer slip is retired at one service with no lost entries.
- [ ] Moderation queue response time is under 24 hours during a pilot campaign.

---

## Phase 2: Operations and finance

**Goal:** no more manual collation of cell, attendance and roster data, and bank income
recorded automatically in a ledger that can't be altered.

**Needs:** Phase 1B live. D5 signed, with gateway verification complete. P2, P3, P13–P16 confirmed.
Build in this order, because each step uses the one before.

### 2A. Cell and House Fellowship engine
| ID | Task | Done when |
|---|---|---|
| 2.1 | Cell rosters (from 0.7); leader tools in the member app's Leader tab | A cell's leader sees only their own cell |
| 2.2 | **60-second weekly report:** tap to mark attendance from the roster, number of first-timers, cell offering, pastoral concerns. Works offline; one report per cell per week (P11). | Report submitted in under 60 seconds in a timed test |
| 2.3 | **Live dashboards:** zone, branch and senior-pastor summaries built from database views | Totals match the raw reports exactly |
| 2.4 | **Reminders for overdue reports:** a job sends reminders after the deadline (deadline is a church setting) | Reminder sent once per missed deadline |

### 2B. Attendance
| ID | Task | Done when |
|---|---|---|
| 2.5 | **QR check-in** (P13, decided 2026-12-26): the attendance admin makes **one code for each service** in the admin attendance module, where it **opens in a popup** (to show on a screen) and **prints to PDF** (to post at the entrance); members scan it with the app, which checks them in from their own profile. The code works only on that service's day (from an hour before it starts until three hours after, Lagos time), and each member checks in once per service. Builds on the existing `attendance_sessions` and `attendance_records` | A code from another service, or from another day, is refused; a second scan by the same member changes nothing |
| 2.6 | **Usher headcount mode:** a single screen of counters for men, women, youth, children, first-timers and cars | Works offline and syncs once |

### 2C. Duty rosters
| ID | Task | Done when |
|---|---|---|
| 2.7 | Department leaders schedule workers across services and events | No worker booked twice for the same time slot |
| 2.8 | Workers Accept or Request Swap. The department's leader is told immediately of declines. A reminder goes out 24 hours before the service. | Notifications arrive by push, with the in-app inbox as the fallback (D4: no email) |

### 2D. Events
| ID | Task | Done when |
|---|---|---|
| 2.9 | Custom registration fields (bus pickup, accommodation, T-shirt size), capacity limits, a waitlist | Registration closes when capacity is reached |
| 2.10 | QR event passes that work offline, and a scanner for staff | Pass works on a phone with no signal |
| 2.11 | Paid RSVPs through the gateway checkout (after 2.12) | A paid event takes payment on staging |

### 2E. Giving and the finance ledger
| ID | Task | Done when |
|---|---|---|
| 2.12 | Gateway integration (D5): checkout for one-time and recurring gifts in the categories Tithe, Offering, Welfare, Building, Missions and Special Seeds. Digital receipts. | Test gifts produce receipts |
| 2.13 | **Virtual accounts:** one per category for the public numbers, one per member for personal giving (P2) | Account numbers are shown in the app and on the Give page |
| 2.14 | **Payment notification intake:** signature check, each reference stored once, the amount, sender, time and remark written into `ledger_entries`. **Nightly check** against the provider's records (P14). | Missed notifications recovered by the nightly check |
| 2.15 | **Lock the ledger** (P15): triggers block changes to amounts and deletions for every role, a hash chain links the rows, nightly chain checks run, and only categories and notes can be added | Edit attempts as each role, including Super Admin, are rejected and logged |
| 2.16 | **Keyword parser** (keywords set by finance) and a **review queue for unsorted transfers**, sorted in one click by a finance officer | Share sorted automatically shows on the KPI page |
| 2.17 | **Manual receipts for cash** (P3): two counters, a 24-hour edit window, then locked | An edit after 24 hours is rejected |
| 2.18 | **Who sees what in finance** (PRD §5.1), mapped to the five roles: Senior Pastor and trustees are `super_admin`, the finance lead is `finance_officer`, a branch pastor is `pastor`, and department and cell leaders are group leaders. Enforced in RLS. Finance menus hidden from roles that can't use them. Each cell sees only its own offerings. | The access tests cover every cell of the §5.1 table |
| 2.19 | **Finance guardrails:** the identity check before opening Finance (P17); an access log of each view, categorisation and export, readable by super admins and trustees only; **donor masking** ("Donor #1042") | The log records user, time and action for every view |
| 2.20 | Member giving history and receipts; finance exports for finance officers | A member sees only their own gifts |
| 2.21 | Move the existing manual `giving_records` into the new model (as historical manual receipts) | Totals before and after the move match |

**Exit criteria for Phase 2**

- [ ] On-time cell report rate is tracked. Manual Excel collation is retired in one branch.
- [ ] Finance checks the ledger against the bank statement for one full month with no differences.
- [ ] A review of finance visibility by role, signed off by the Senior Pastor and Finance Lead.

---

## Phase 3: Scale and advanced features

**Goal:** many branches, child safety, and retention insight.

| ID | Task | Done when |
|---|---|---|
| 3.1 | **Kids' Church check-in and pickup:** link parents and children, consent recorded (P6). Each check-in gets a unique pickup code, with an optional thermal label. A child is released only when the code matches, and each release is logged. | A wrong or reused code is rejected; logs are kept 24 months (P20) |
| 3.2 | Label printing from the browser: a label-sized print page sent to the printer chosen in "Start now", from a check-in tablet | A label prints in under 3 seconds |
| 3.3 | **Multi-branch dashboards** for the Senior Pastor and trustees | Branch totals add up exactly to the church-wide total |
| 3.4 | **Retention analytics:** cohort return rates, the first-timer → integrated member funnel, devotional retention | Reviewed monthly by leadership |
| 3.5 | **More automation rules** (PRD §2.5): "Needs Care" after 3 missed meetings (P16), 7:00 AM birthday and anniversary greetings plus an alert to the cell's leader, roster reminders. Later, an admin screen for building rules. | Each rule fires exactly once per trigger on staging |
| 3.6 | Data retention jobs (P20) | Anonymisation runs, and each run is logged |

**Exit criteria for Phase 3**

- [ ] A second branch is added with no code changes.
- [ ] Kids' Church paper tags retired.

---

## Applies to every phase

**Definition of done for any task**
- Database policies and access tests are written for each new table.
- Every sensitive action calls `log_event`.
- Offline behaviour is defined (works offline, sent later, or shows clearly that it needs a connection).
- Usage events are added where a KPI depends on them.
- Works with dark mode and the largest font setting.
- Tested on a low-cost Android phone.

**Release flow:** pull request → CI (lint, types, migrations, access tests) → staging → production.
There's no app store review: members get each update the next time they open the app. The service
worker must therefore show a "new version, tap to refresh" message, so nobody stays on old screens.

**Security baseline (PRD §7):** encrypted connections (TLS) everywhere, encrypted storage in Supabase
and R2, secrets kept out of the client, the service-role key on the server only (D3), and an access
review at the end of each phase.

## How PRD success metrics map to phases

| KPI | Tracked from | Source |
|---|---|---|
| Daily devotional users, streak length | 1A | `analytics_events`, streak table |
| Notification opt-in, zero unintended sign-outs | 1A | Analytics events (0.20) |
| First-timers contacted within 48 hours | 1B | Follow-up pipeline timestamps |
| On-time cell reports, less manual reporting | 2A | `cell_reports` compared with deadlines |
| Bank income sorted automatically | 2E | Ledger: share sorted automatically vs by hand |
