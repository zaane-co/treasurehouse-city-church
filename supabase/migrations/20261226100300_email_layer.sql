-- The email layer (roadmap task 0.18, decision D4: email only, through Resend).
--
-- One server function (src/lib/email.ts) sends every email from a template in message_templates.
-- Each send is a notification_jobs row (channel email) with its email_deliveries row, and
-- Resend's webhook (/api/resend/webhook) records delivered, bounced and complained there.
--
-- Template categories:
--   security       always sent; the rendered text is never stored (sign-in codes)
--   transactional  always sent (invites, receipts)
--   updates        not sent to members who turned email off (members.email_opt_in = false)

create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_.]+$'),
  category text not null default 'updates' check (category in ('security', 'transactional', 'updates')),
  subject text not null,
  html text not null,
  body_text text not null,
  description text,
  updated_by_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A church's own version replaces the default (organization_id null) with the same key.
  unique nulls not distinct (organization_id, key)
);

create index message_templates_updated_by_idx on public.message_templates (updated_by_profile_id);

create trigger message_templates_set_updated_at before update on public.message_templates
  for each row execute function public.set_updated_at();

alter table public.message_templates enable row level security;
-- Staff who send messages see the defaults and their church's own; Super Admins and
-- Administrators edit their church's. Security templates (sign-in codes) stay as shipped.
create policy message_templates_read on public.message_templates for select to authenticated
  using ((organization_id is null and private.has_role_anywhere('{super_admin,pastor,administrator}'))
      or private.has_role(organization_id, '{super_admin,pastor,administrator}'));
create policy message_templates_write on public.message_templates for all to authenticated
  using (organization_id is not null and category <> 'security'
         and private.has_role(organization_id, '{super_admin,administrator}'))
  with check (organization_id is not null and category <> 'security'
              and private.has_role(organization_id, '{super_admin,administrator}'));

grant select, insert, update, delete on public.message_templates to authenticated;
grant all on public.message_templates to service_role;

-- Delivery states the webhook moves an email through.
alter table public.email_deliveries
  add constraint email_deliveries_status_check
  check (status in ('sent', 'delivered', 'delayed', 'bounced', 'complained', 'failed'));
create index if not exists email_deliveries_job_idx on public.email_deliveries (notification_job_id);
create index if not exists email_deliveries_recipient_idx on public.email_deliveries (lower(recipient_email));
create index if not exists notification_jobs_org_created_idx on public.notification_jobs (organization_id, created_at desc);

-- Default templates. {{name}} placeholders are filled when sending; values are HTML-escaped in
-- the html version.
insert into public.message_templates (organization_id, key, category, subject, description, html, body_text) values
(null, 'step_up.code', 'security', 'Your Treasurehouse verification code',
 'The emailed code for the identity check before finance and role changes.',
 '<p>Your verification code is</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px;">{{code}}</p><p>It works once and expires in 10 minutes. If you did not ask for it, someone may know your password: change it now.</p>',
 'Your verification code is {{code}}. It works once and expires in 10 minutes. If you did not ask for it, change your password now.'),
(null, 'member.invite', 'transactional', 'Join Treasurehouse City Church in the app',
 'Sent by staff from a member''s record: signing in with this email links them to it.',
 '<p>Hello {{first_name}},</p><p>You''re invited to the Treasurehouse City Church app: daily devotionals, sermons, prayer and your own giving and attendance.</p><p><a href="{{link}}">Create your account</a> with this email address ({{email}}) and it will be linked to your church record.</p>',
 'Hello {{first_name}}, you''re invited to the Treasurehouse City Church app. Create your account with this email address ({{email}}): {{link}}'),
(null, 'test.hello', 'updates', 'Hello from Treasurehouse City Church',
 'A test message, to check sending works.',
 '<p>Hello {{first_name}}, this is a test message from the church app.</p>',
 'Hello {{first_name}}, this is a test message from the church app.');
