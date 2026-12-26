# Treasurehouse City Church

Public church site plus a staff dashboard (church management system, Phase 1 from
`docs/church_app_features_and_management_system.pdf`). Next.js 16, Tailwind v4, Supabase.

## Run

```bash
cp .env.local.example .env.local   # fill in the three Supabase keys
npm run dev                        # http://localhost:3012
```

## Database

Access rules: every table has row-level security policies built on the five roles
(`supabase/migrations/20261226000003_access_rules.sql`). `branch_access` limits a pastor,
administrator or finance officer to certain branches, group leaders see their own group, and
members see their own records. Pastoral notes are in their own table (`member_pastoral_notes`)
that only Super Admins and Pastors can read. A profile links to its login (`profiles.user_id`)
automatically once the login's email is confirmed. Every dashboard page and action reads and writes
with the staff member's own sign-in, so these rules apply to everything they do. The service-role key
is used only where nobody is signed in: the contact form (`/api/contact`) and the public intake forms
(`/f/...`).

The dashboard uses the church database that already exists in the Supabase project (organizations,
branches, members, attendance, giving, groups, events, announcements, user_roles). Those tables have
row level security on with no policies, so they are only reachable from the server with the service
role key. Every admin page and action checks the signed-in person first (`src/lib/auth.ts`) and then
their role (`src/lib/permissions.ts`).

Signing in: staff sign in at `/admin/login` and members at `/login`, both with Supabase Auth, by
Google or by email and password, and either can reset a forgotten password by email. On the staff
page the email must match a row in `profiles` that has a staff role in
`user_roles`. To add someone, use Settings (adds the profile and role); they can then use Google
straight away. Google, the reset email and sending through Resend need setting up in Supabase first:
see `docs/AUTH_SETUP.md`.

Roles: super_admin, pastor, administrator, finance_officer, member (members have no dashboard access).

## Database changes

The live structure is in `supabase/migrations`, starting from a baseline read from production.
**Every change to the database goes through a new migration file. Don't change tables in the
Supabase dashboard**, or the repo and the database drift apart.

1. Add `supabase/migrations/<yyyymmddhhmmss>_<what_it_does>.sql`.
2. `npm run db:migrate -- --dry-run` shows what would run; `npm run db:migrate` applies it. Each
   file runs in one transaction, so a failure changes nothing, and is recorded in
   `supabase_migrations.schema_migrations` (the table the Supabase CLI uses).
3. `npm run db:types` regenerates `src/lib/database.types.ts`.

These use `SUPABASE_ACCESS_TOKEN` from `.env` and need no database password.

## Tests

- `npm test` runs the unit tests (Vitest, `tests/unit`).
- `npm run db:test` runs the database access tests (`supabase/tests`) against the live project,
  inside a transaction that always rolls back, so its test churches and logins never stay. It
  also tries any migration not applied yet, so run it before `npm run db:migrate`.
- `npm run test:e2e` runs the browser tests (Playwright, `tests/e2e`) on a desktop and a phone
  screen. First time only: `npx playwright install chromium`. It reuses a dev server already
  running on port 3012, or starts one.

## Layout

- `src/app/(site)` public pages
- `src/app/(auth)` sign-in pages: `login` (members), `admin/login` (staff), forgot and reset password
- `src/app/auth/[audience]` where Google and reset links return, for `staff` or `member`
- `src/app/app` member home (placeholder)
- `src/app/admin` dashboard: overview, members, attendance, giving, groups, events, communication, settings
- `src/lib/permissions.ts` which role sees and changes what

## Not built yet (later phases in the blueprint)

Expenses, follow-up tasks and the contact form inbox (they need new tables), member app, QR check-in,
online giving, sermon library, email/SMS/push delivery, payroll, inventory, AI features.
